//! Tests for the contract. The fixture is a buyer, supplier, receiver and arbiter, a test token,
//! and an order for 100 bags of cement at 100 USDC each (10,000 USDC in total).

use crate::events::{
    ClaimLapsed, DeliveryClaimed, OrderAccepted, OrderCancelled, PaymentWaiting, Released,
    RulingLapsed,
};
use crate::{math, Error, Landed, LandedClient, LineSpec, ReceiptState, Status, Terms};
use proptest::prelude::*;
use soroban_sdk::{
    testutils::{Address as _, EnvTestConfig, Events as _, IssuerFlags, Ledger as _},
    token, Address, BytesN, Env, Event, String, Vec,
};

/// 1 USDC in the token's smallest units (7 decimals).
const USDC: i128 = 10_000_000;
/// 100 USDC per bag.
const PRICE: i128 = 100 * USDC;
/// 100 bags, in milli-units.
const ORDERED: i128 = 100_000;
/// What the full order costs.
const TOTAL: i128 = 10_000 * USDC;
/// What the buyer starts with.
const START: i128 = 1_000_000 * USDC;
const T0: u64 = 1_000_000;
const DEADLINE: u64 = T0 + 10_000;
const WINDOW: u64 = 100;
const RULING: u64 = 300;
/// The first moment the buyer can take back the rest: the supplier has one dispute window after
/// the deadline to claim a delivery that was never counted.
const RECLAIM: u64 = DEADLINE + WINDOW + 1;

/// Run a call that must fail with a contract error and give back that error.
macro_rules! err {
    ($call:expr) => {
        $call
            .err()
            .expect("the call should have failed")
            .expect("it should be a contract error")
    };
}

struct F {
    env: Env,
    id: Address,
    token: Address,
    buyer: Address,
    supplier: Address,
    receiver: Address,
    arbiter: Address,
}

impl F {
    fn new() -> F {
        // The SDK would write a snapshot file per test run; nothing here reads them.
        let env = Env::new_with_config(EnvTestConfig {
            capture_snapshot_at_drop: false,
        });
        env.mock_all_auths();
        env.ledger().set_timestamp(T0);
        let id = env.register(Landed, ());
        let admin = Address::generate(&env);
        let asset = env.register_stellar_asset_contract_v2(admin);
        // As with real USDC, the issuer can stop an address from receiving the token.
        asset.issuer().set_flag(IssuerFlags::RevocableFlag);
        let token = asset.address();
        let buyer = Address::generate(&env);
        token::StellarAssetClient::new(&env, &token).mint(&buyer, &START);
        F {
            id,
            token,
            buyer,
            supplier: Address::generate(&env),
            receiver: Address::generate(&env),
            arbiter: Address::generate(&env),
            env,
        }
    }

    fn client(&self) -> LandedClient<'_> {
        LandedClient::new(&self.env, &self.id)
    }

    fn bal(&self, who: &Address) -> i128 {
        token::Client::new(&self.env, &self.token).balance(who)
    }

    fn at(&self, t: u64) {
        self.env.ledger().set_timestamp(t);
    }

    fn now(&self) -> u64 {
        self.env.ledger().timestamp()
    }

    fn line(&self, label: &str, qty: i128, price: i128) -> LineSpec {
        LineSpec {
            label: String::from_str(&self.env, label),
            qty_ordered: qty,
            unit_price: price,
        }
    }

    fn terms(&self, deadline: u64, dispute_window: u64) -> Terms {
        Terms {
            deadline,
            accept_by: deadline,
            dispute_window,
            ruling_window: RULING,
            advance_bps: 0,
        }
    }

    fn create_terms(&self, lines: Vec<LineSpec>, terms: Terms) -> u64 {
        self.client().create_order(
            &self.buyer,
            &self.supplier,
            &self.receiver,
            &self.arbiter,
            &self.token,
            &lines,
            &terms,
        )
    }

    fn try_terms(&self, terms: Terms) -> Error {
        err!(self.client().try_create_order(
            &self.buyer,
            &self.supplier,
            &self.receiver,
            &self.arbiter,
            &self.token,
            &self.bags(),
            &terms,
        ))
    }

    /// An accepted order for the 100 bags with this advance.
    fn accepted_with_advance(&self, advance_bps: u32) -> u64 {
        let terms = Terms {
            advance_bps,
            ..self.terms(DEADLINE, WINDOW)
        };
        let id = self.create_terms(self.bags(), terms);
        self.client().accept(&id);
        id
    }

    fn bags(&self) -> Vec<LineSpec> {
        Vec::from_array(&self.env, [self.line("Cement, 50 kg bag", ORDERED, PRICE)])
    }

    fn create_with(&self, lines: Vec<LineSpec>) -> u64 {
        self.client().create_order(
            &self.buyer,
            &self.supplier,
            &self.receiver,
            &self.arbiter,
            &self.token,
            &lines,
            &self.terms(DEADLINE, WINDOW),
        )
    }

    /// A funded order for the 100 bags.
    fn create(&self) -> u64 {
        self.create_with(self.bags())
    }

    /// An order the supplier has accepted.
    fn accepted(&self) -> u64 {
        let id = self.create();
        self.client().accept(&id);
        id
    }

    /// Record a receipt for the bags line.
    fn receipt(&self, id: u64, qty: i128) -> u32 {
        self.client().record_receipt(&id, &0, &qty, &None)
    }

    /// Wait out the dispute window of a receipt recorded just now, then settle it.
    fn settle_now(&self, id: u64, number: u32) {
        self.at(self.now() + WINDOW);
        self.settle(id, number);
    }

    /// Settle a receipt, then have the supplier's money sent to them.
    fn settle(&self, id: u64, number: u32) {
        self.client().settle_receipt(&id, &number);
        self.client().withdraw(&id);
    }

    /// Have the arbiter rule, then have the supplier's money sent to them.
    fn rule(&self, id: u64, number: u32, qty: i128) {
        self.client().rule(&id, &number, &qty);
        self.client().withdraw(&id);
    }

    /// The supplier claims a delivery on the bags line.
    fn claim(&self, id: u64, qty: i128) -> u32 {
        self.client().claim_delivery(&id, &0, &qty, &None)
    }

    /// Allow or stop `who` from receiving the token.
    fn can_receive(&self, who: &Address, allowed: bool) {
        token::StellarAssetClient::new(&self.env, &self.token).set_authorized(who, &allowed);
    }

    /// True if `who` was asked to authorise the last call.
    fn authed(&self, who: &Address) -> bool {
        self.env.auths().iter().any(|(a, _)| a == who)
    }
}

// --- creating an order ---------------------------------------------------------------------

#[test]
fn creating_an_order_locks_its_full_value() {
    let f = F::new();
    let id = f.create();
    assert_eq!(id, 1);
    assert_eq!(f.bal(&f.buyer), START - TOTAL);
    assert_eq!(f.bal(&f.id), TOTAL);
    let o = f.client().get_order(&id);
    assert_eq!(o.status, Status::Funded);
    assert_eq!(o.funded, TOTAL);
    assert_eq!((o.paid, o.refunded), (0, 0));
    assert_eq!((o.receipt_count, o.open_receipts), (0, 0));
    assert_eq!(o.deadline, DEADLINE);
    assert_eq!(o.dispute_window, WINDOW);
    assert_eq!(o.lines.len(), 1);
    let line = o.lines.get(0).unwrap();
    assert_eq!((line.qty_ordered, line.unit_price), (ORDERED, PRICE));
    assert_eq!((line.qty_settled, line.earned), (0, 0));
}

#[test]
fn order_ids_count_up_from_one() {
    let f = F::new();
    assert_eq!(f.client().order_count(), 0);
    assert_eq!(f.create(), 1);
    assert_eq!(f.create(), 2);
    assert_eq!(f.client().order_count(), 2);
    assert_eq!(f.bal(&f.id), 2 * TOTAL);
}

#[test]
fn creating_an_order_needs_the_buyer_and_only_the_buyer() {
    let f = F::new();
    f.create();
    assert!(f.authed(&f.buyer));
    assert!(!f.authed(&f.supplier));
    assert!(!f.authed(&f.receiver));
    assert!(!f.authed(&f.arbiter));
}

#[test]
fn the_roles_must_not_overlap_where_it_matters() {
    let f = F::new();
    let (b, s, r, a) = (&f.buyer, &f.supplier, &f.receiver, &f.arbiter);
    let try_roles = |buyer: &Address, supplier: &Address, receiver: &Address, arbiter: &Address| {
        err!(f.client().try_create_order(
            buyer,
            supplier,
            receiver,
            arbiter,
            &f.token,
            &f.bags(),
            &f.terms(DEADLINE, WINDOW)
        ))
    };
    assert_eq!(try_roles(s, s, r, a), Error::BadRoles); // buyer is supplier
    assert_eq!(try_roles(b, s, s, a), Error::BadRoles); // receiver is supplier
    assert_eq!(try_roles(b, s, r, b), Error::BadRoles); // arbiter is buyer
    assert_eq!(try_roles(b, s, r, s), Error::BadRoles); // arbiter is supplier
    assert_eq!(try_roles(b, s, r, r), Error::BadRoles); // arbiter is receiver
    assert_eq!(f.bal(&f.id), 0); // nothing was locked by any of them
}

#[test]
fn the_buyer_may_count_their_own_goods() {
    let f = F::new();
    let id = f.client().create_order(
        &f.buyer,
        &f.supplier,
        &f.buyer, // receiver is the buyer
        &f.arbiter,
        &f.token,
        &f.bags(),
        &f.terms(DEADLINE, WINDOW),
    );
    assert_eq!(f.client().get_order(&id).receiver, f.buyer);
}

#[test]
fn bad_lines_are_refused() {
    let f = F::new();
    let c = f.client();
    let try_lines = |lines: Vec<LineSpec>| {
        err!(c.try_create_order(
            &f.buyer,
            &f.supplier,
            &f.receiver,
            &f.arbiter,
            &f.token,
            &lines,
            &f.terms(DEADLINE, WINDOW)
        ))
    };
    // no lines
    assert_eq!(try_lines(Vec::new(&f.env)), Error::BadLines);
    // 21 lines
    let mut many = Vec::new(&f.env);
    for _ in 0..21 {
        many.push_back(f.line("x", 1_000, USDC));
    }
    assert_eq!(try_lines(many), Error::BadLines);
    // exactly 20 lines is fine
    let mut twenty = Vec::new(&f.env);
    for _ in 0..20 {
        twenty.push_back(f.line("x", 1_000, USDC));
    }
    assert_eq!(
        c.create_order(
            &f.buyer,
            &f.supplier,
            &f.receiver,
            &f.arbiter,
            &f.token,
            &twenty,
            &f.terms(DEADLINE, WINDOW)
        ),
        1
    );

    let one = |l: LineSpec| Vec::from_array(&f.env, [l]);
    assert_eq!(try_lines(one(f.line("x", 0, USDC))), Error::BadLines); // zero quantity
    assert_eq!(try_lines(one(f.line("x", -5, USDC))), Error::BadLines); // negative quantity
    assert_eq!(
        try_lines(one(f.line("x", math::MAX_QTY + 1, USDC))),
        Error::BadLines
    ); // too large
    assert_eq!(try_lines(one(f.line("x", 1_000, 0))), Error::BadLines); // zero price
    assert_eq!(try_lines(one(f.line("x", 1_000, -1))), Error::BadLines); // negative price
    assert_eq!(
        try_lines(one(f.line("x", 1_000, math::MAX_PRICE + 1))),
        Error::BadLines
    );
    assert_eq!(try_lines(one(f.line("", 1_000, USDC))), Error::BadLines); // empty label
    let long = "a".repeat(65);
    assert_eq!(try_lines(one(f.line(&long, 1_000, USDC))), Error::BadLines);
    let longest = "a".repeat(64);
    assert!(c
        .try_create_order(
            &f.buyer,
            &f.supplier,
            &f.receiver,
            &f.arbiter,
            &f.token,
            &one(f.line(&longest, 1_000, USDC)),
            &f.terms(DEADLINE, WINDOW)
        )
        .is_ok());
    // worth less than one base unit: 0.001 of a unit at 1 base unit per unit
    assert_eq!(try_lines(one(f.line("dust", 1, 1))), Error::BadLines);
}

#[test]
fn bad_deadlines_are_refused() {
    let f = F::new();
    let c = f.client();
    let try_deadline = |deadline: u64| {
        err!(c.try_create_order(
            &f.buyer,
            &f.supplier,
            &f.receiver,
            &f.arbiter,
            &f.token,
            &f.bags(),
            &f.terms(deadline, WINDOW)
        ))
    };
    assert_eq!(try_deadline(T0 - 1), Error::BadDeadline);
    assert_eq!(try_deadline(T0), Error::BadDeadline); // must be strictly in the future
    let year = 365 * 24 * 60 * 60;
    assert_eq!(try_deadline(T0 + year + 1), Error::BadDeadline);
    assert_eq!(try_deadline(u64::MAX), Error::BadDeadline);
    // the edges that are allowed
    assert!(c
        .try_create_order(
            &f.buyer,
            &f.supplier,
            &f.receiver,
            &f.arbiter,
            &f.token,
            &f.bags(),
            &f.terms(T0 + 1, WINDOW)
        )
        .is_ok());
    assert!(c
        .try_create_order(
            &f.buyer,
            &f.supplier,
            &f.receiver,
            &f.arbiter,
            &f.token,
            &f.bags(),
            &f.terms(T0 + year, WINDOW)
        )
        .is_ok());
}

#[test]
fn bad_dispute_windows_are_refused() {
    let f = F::new();
    let c = f.client();
    let try_window = |window: u64| {
        err!(c.try_create_order(
            &f.buyer,
            &f.supplier,
            &f.receiver,
            &f.arbiter,
            &f.token,
            &f.bags(),
            &f.terms(DEADLINE, window)
        ))
    };
    assert_eq!(try_window(0), Error::BadDisputeWindow);
    let month = 30 * 24 * 60 * 60;
    assert_eq!(try_window(month + 1), Error::BadDisputeWindow);
    assert!(c
        .try_create_order(
            &f.buyer,
            &f.supplier,
            &f.receiver,
            &f.arbiter,
            &f.token,
            &f.bags(),
            &f.terms(DEADLINE, 1)
        )
        .is_ok());
    assert!(c
        .try_create_order(
            &f.buyer,
            &f.supplier,
            &f.receiver,
            &f.arbiter,
            &f.token,
            &f.bags(),
            &f.terms(DEADLINE, month)
        )
        .is_ok());
}

// --- accepting and cancelling --------------------------------------------------------------

#[test]
fn the_supplier_accepts_and_only_the_supplier_signs() {
    let f = F::new();
    let id = f.create();
    f.client().accept(&id);
    assert!(f.authed(&f.supplier));
    assert!(!f.authed(&f.buyer));
    assert!(!f.authed(&f.receiver));
    assert!(!f.authed(&f.arbiter));
    assert_eq!(f.client().get_order(&id).status, Status::Accepted);
    assert_eq!(err!(f.client().try_accept(&id)), Error::WrongStatus); // not twice
}

#[test]
fn accepting_is_allowed_up_to_the_accept_by_time_and_not_after() {
    let f = F::new();
    let terms = Terms {
        accept_by: T0 + 500,
        ..f.terms(DEADLINE, WINDOW)
    };
    let on_time = f.create_terms(f.bags(), terms.clone());
    let late = f.create_terms(f.bags(), terms);
    f.at(T0 + 500);
    assert!(f.client().try_accept(&on_time).is_ok());
    f.at(T0 + 501);
    assert_eq!(err!(f.client().try_accept(&late)), Error::AcceptByPassed);
    // the buyer can still take the money back
    f.client().cancel(&late);
    assert_eq!(f.client().get_order(&late).refunded, TOTAL);
}

#[test]
fn a_bad_accept_by_time_is_refused() {
    let f = F::new();
    let with = |accept_by: u64| Terms {
        accept_by,
        ..f.terms(DEADLINE, WINDOW)
    };
    assert_eq!(f.try_terms(with(T0)), Error::BadAcceptBy);
    assert_eq!(f.try_terms(with(DEADLINE + 1)), Error::BadAcceptBy);
    assert_eq!(f.bal(&f.id), 0);
    f.create_terms(f.bags(), with(T0 + 1));
    f.create_terms(f.bags(), with(DEADLINE));
}

#[test]
fn cancelling_before_acceptance_returns_everything() {
    let f = F::new();
    let id = f.create();
    f.client().cancel(&id);
    assert!(f.authed(&f.buyer));
    assert!(!f.authed(&f.supplier));
    assert_eq!(f.bal(&f.buyer), START);
    assert_eq!(f.bal(&f.id), 0);
    let o = f.client().get_order(&id);
    assert_eq!(o.status, Status::Cancelled);
    assert_eq!(o.refunded, TOTAL);
    // a cancelled order is dead
    assert_eq!(err!(f.client().try_cancel(&id)), Error::WrongStatus);
    assert_eq!(err!(f.client().try_accept(&id)), Error::WrongStatus);
    assert_eq!(err!(f.client().try_reclaim(&id)), Error::WrongStatus);
}

#[test]
fn cancelling_after_acceptance_is_refused() {
    let f = F::new();
    let id = f.accepted();
    assert_eq!(err!(f.client().try_cancel(&id)), Error::WrongStatus);
    assert_eq!(f.bal(&f.id), TOTAL);
}

#[test]
fn unknown_orders_and_receipts_are_reported() {
    let f = F::new();
    let id = f.accepted();
    assert_eq!(err!(f.client().try_get_order(&99)), Error::NoSuchOrder);
    assert_eq!(err!(f.client().try_accept(&99)), Error::NoSuchOrder);
    assert_eq!(err!(f.client().try_cancel(&99)), Error::NoSuchOrder);
    assert_eq!(err!(f.client().try_reclaim(&99)), Error::NoSuchOrder);
    assert_eq!(
        err!(f.client().try_get_receipt(&id, &0)),
        Error::NoSuchReceipt
    );
    assert_eq!(
        err!(f.client().try_dispute(&id, &0, &f.supplier)),
        Error::NoSuchReceipt
    );
    assert_eq!(
        err!(f.client().try_settle_receipt(&id, &0)),
        Error::NoSuchReceipt
    );
    assert_eq!(err!(f.client().try_rule(&id, &0, &1)), Error::NoSuchReceipt);
}

// --- the advance ---------------------------------------------------------------------------

#[test]
fn accepting_pays_the_agreed_advance() {
    let f = F::new();
    let terms = Terms {
        advance_bps: 3_000,
        ..f.terms(DEADLINE, WINDOW)
    };
    let id = f.create_terms(f.bags(), terms);
    let o = f.client().get_order(&id);
    assert_eq!((o.advance, o.paid), (3_000 * USDC, 0));
    assert_eq!(f.bal(&f.supplier), 0); // nothing moves before the supplier accepts

    f.client().accept(&id);
    let events = f.env.events().all().filter_by_contract(&f.id);
    let released = Released {
        order_id: id,
        amount: 3_000 * USDC,
        paid_total: 3_000 * USDC,
    }
    .to_xdr(&f.env, &f.id);
    assert!(events.events().contains(&released));
    assert_eq!(f.bal(&f.supplier), 3_000 * USDC);
    assert_eq!(f.bal(&f.id), 7_000 * USDC);
    let o = f.client().get_order(&id);
    assert_eq!(
        (o.advance, o.earned, o.paid),
        (3_000 * USDC, 0, 3_000 * USDC)
    );
}

#[test]
fn deliveries_pay_off_the_advance_before_anything_more_goes_out() {
    let f = F::new();
    let id = f.accepted_with_advance(3_000);
    let first = f.receipt(id, 20_000); // worth 2,000: still inside the advance
    f.settle_now(id, first);
    assert_eq!(f.bal(&f.supplier), 3_000 * USDC);
    assert_eq!(f.client().get_order(&id).earned, 2_000 * USDC);

    let second = f.receipt(id, 40_000); // 6,000 earned in total
    f.settle_now(id, second);
    assert_eq!(f.bal(&f.supplier), 6_000 * USDC);

    let third = f.receipt(id, 32_000); // 92 bags in total
    f.settle_now(id, third);
    assert_eq!(f.bal(&f.supplier), 9_200 * USDC);
    f.at(RECLAIM);
    f.client().reclaim(&id);
    assert_eq!(f.bal(&f.supplier), 9_200 * USDC);
    assert_eq!(f.bal(&f.buyer), START - 9_200 * USDC);
    assert_eq!(f.bal(&f.id), 0);
}

#[test]
fn a_delivery_worth_exactly_the_advance_pays_nothing_more() {
    let f = F::new();
    let id = f.accepted_with_advance(3_000);
    let exact = f.receipt(id, 30_000);
    f.settle_now(id, exact);
    assert_eq!(f.bal(&f.supplier), 3_000 * USDC);
    let sliver = f.receipt(id, 1); // one thousandth of a bag more: 0.1 USDC
    f.settle_now(id, sliver);
    assert_eq!(f.bal(&f.supplier), 3_000 * USDC + USDC / 10);
}

#[test]
fn a_supplier_who_never_delivers_keeps_the_advance_and_nothing_else() {
    let f = F::new();
    let id = f.accepted_with_advance(3_000);
    f.at(RECLAIM);
    f.client().reclaim(&id);
    assert_eq!(f.bal(&f.supplier), 3_000 * USDC);
    assert_eq!(f.bal(&f.buyer), START - 3_000 * USDC);
    let o = f.client().get_order(&id);
    assert_eq!((o.paid, o.refunded), (3_000 * USDC, 7_000 * USDC));
}

#[test]
fn a_full_delivery_with_an_advance_pays_the_order_once() {
    let f = F::new();
    let id = f.accepted_with_advance(3_000);
    let n = f.receipt(id, 100_000);
    f.settle_now(id, n);
    assert_eq!(f.bal(&f.supplier), TOTAL);
    assert_eq!(f.bal(&f.id), 0);
    assert_eq!(f.client().get_order(&id).status, Status::Closed);
}

#[test]
fn the_advance_is_paid_off_by_any_line() {
    let f = F::new();
    let lines = Vec::from_array(
        &f.env,
        [
            f.line("panels", 50_000, PRICE),
            f.line("inverters", 50_000, PRICE),
        ],
    );
    let terms = Terms {
        advance_bps: 3_000,
        ..f.terms(DEADLINE, WINDOW)
    };
    let id = f.create_terms(lines, terms);
    f.client().accept(&id);
    // every panel arrives and no inverter does: the supplier ends on the value of the panels
    let n = f.receipt(id, 50_000);
    f.settle_now(id, n);
    f.at(RECLAIM);
    f.client().reclaim(&id);
    assert_eq!(f.bal(&f.supplier), 5_000 * USDC);
    assert_eq!(f.bal(&f.buyer), START - 5_000 * USDC);
}

#[test]
fn the_advance_rounds_down() {
    let f = F::new();
    let terms = Terms {
        advance_bps: 3_333,
        ..f.terms(DEADLINE, WINDOW)
    };
    // worth 7 base units; 33.33% of that is 2.33
    let lines = Vec::from_array(&f.env, [f.line("odd", 2_500, 3)]);
    let id = f.create_terms(lines, terms);
    f.client().accept(&id);
    assert_eq!(f.bal(&f.supplier), 2);
}

#[test]
fn an_advance_above_half_the_order_is_refused() {
    let f = F::new();
    let with = |advance_bps: u32| Terms {
        advance_bps,
        ..f.terms(DEADLINE, WINDOW)
    };
    assert_eq!(f.try_terms(with(5_001)), Error::BadAdvance);
    assert_eq!(f.try_terms(with(u32::MAX)), Error::BadAdvance);
    assert_eq!(f.bal(&f.id), 0);
    f.create_terms(f.bags(), with(5_000));
}

#[test]
fn cancelling_an_order_that_offers_an_advance_returns_everything() {
    let f = F::new();
    let terms = Terms {
        advance_bps: 3_000,
        ..f.terms(DEADLINE, WINDOW)
    };
    let id = f.create_terms(f.bags(), terms);
    f.client().cancel(&id);
    assert_eq!(f.bal(&f.buyer), START);
    assert_eq!(f.bal(&f.supplier), 0);
}

// --- recording receipts --------------------------------------------------------------------

#[test]
fn the_receiver_records_what_arrived() {
    let f = F::new();
    let id = f.accepted();
    let evidence = BytesN::from_array(&f.env, &[7u8; 32]);
    let n = f
        .client()
        .record_receipt(&id, &0, &92_000, &Some(evidence.clone()));
    assert_eq!(n, 0);
    assert!(f.authed(&f.receiver));
    assert!(!f.authed(&f.buyer));
    assert!(!f.authed(&f.supplier));
    assert!(!f.authed(&f.arbiter));
    let r = f.client().get_receipt(&id, &0);
    assert_eq!(r.line, 0);
    assert_eq!(r.qty_counted, 92_000);
    assert_eq!(r.qty_final, 0);
    assert_eq!(r.evidence, Some(evidence));
    assert_eq!(r.recorded_at, T0);
    assert_eq!(r.state, ReceiptState::Pending);
    let o = f.client().get_order(&id);
    assert_eq!((o.receipt_count, o.open_receipts), (1, 1));
    // recording pays nothing by itself
    assert_eq!(f.bal(&f.supplier), 0);
    assert_eq!(f.receipt(id, 1_000), 1); // numbers count up
}

#[test]
fn receipts_need_an_accepted_order() {
    let f = F::new();
    let id = f.create(); // funded but not accepted
    assert_eq!(
        err!(f.client().try_record_receipt(&id, &0, &1_000, &None)),
        Error::WrongStatus
    );
}

#[test]
fn bad_receipts_are_refused() {
    let f = F::new();
    let id = f.accepted();
    let c = f.client();
    assert_eq!(
        err!(c.try_record_receipt(&id, &0, &0, &None)),
        Error::BadQuantity
    );
    assert_eq!(
        err!(c.try_record_receipt(&id, &0, &-1, &None)),
        Error::BadQuantity
    );
    assert_eq!(
        err!(c.try_record_receipt(&id, &0, &(math::MAX_QTY + 1), &None)),
        Error::BadQuantity
    );
    assert_eq!(
        err!(c.try_record_receipt(&id, &1, &1_000, &None)),
        Error::NoSuchLine
    );
    assert_eq!(f.client().get_order(&id).receipt_count, 0);
}

#[test]
fn receipts_are_allowed_up_to_the_deadline_and_not_after() {
    let f = F::new();
    let id = f.accepted();
    f.at(DEADLINE);
    assert!(f
        .client()
        .try_record_receipt(&id, &0, &1_000, &None)
        .is_ok());
    f.at(DEADLINE + 1);
    assert_eq!(
        err!(f.client().try_record_receipt(&id, &0, &1_000, &None)),
        Error::DeadlinePassed
    );
}

#[test]
fn an_order_holds_at_most_forty_receipts() {
    let f = F::new();
    let id = f.accepted();
    for i in 0..40u32 {
        assert_eq!(f.receipt(id, 1), i);
    }
    assert_eq!(
        err!(f.client().try_record_receipt(&id, &0, &1, &None)),
        Error::TooManyReceipts
    );
}

// --- disputes, rulings and settlement ------------------------------------------------------

#[test]
fn settling_waits_for_the_window_and_then_pays() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 92_000);
    f.at(T0 + WINDOW - 1);
    assert_eq!(
        err!(f.client().try_settle_receipt(&id, &n)),
        Error::DisputeWindowOpen
    );
    assert_eq!(f.bal(&f.supplier), 0);
    f.at(T0 + WINDOW); // the first moment it can be settled
    f.settle(id, n);
    assert_eq!(f.bal(&f.supplier), 92 * PRICE);
    let r = f.client().get_receipt(&id, &n);
    assert_eq!(r.state, ReceiptState::Settled);
    assert_eq!(r.qty_final, 92_000);
    assert_eq!(f.client().get_order(&id).open_receipts, 0);
    // not twice
    assert_eq!(
        err!(f.client().try_settle_receipt(&id, &n)),
        Error::WrongReceiptState
    );
    assert_eq!(f.bal(&f.supplier), 92 * PRICE);
}

#[test]
fn settling_needs_nobody_to_sign() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 10_000);
    f.at(T0 + WINDOW);
    f.client().settle_receipt(&id, &n);
    assert!(!f.authed(&f.buyer));
    assert!(!f.authed(&f.supplier));
    assert!(!f.authed(&f.receiver));
    assert!(!f.authed(&f.arbiter));
}

#[test]
fn the_supplier_can_dispute_only_while_the_window_is_open() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 90_000);
    f.at(T0 + WINDOW); // the window has just ended
    assert_eq!(
        err!(f.client().try_dispute(&id, &n, &f.supplier)),
        Error::DisputeWindowClosed
    );
    f.at(T0 + WINDOW - 1); // the last moment it is open
    f.client().dispute(&id, &n, &f.supplier);
    assert!(f.authed(&f.supplier));
    assert!(!f.authed(&f.buyer));
    assert!(!f.authed(&f.receiver));
    assert!(!f.authed(&f.arbiter));
    assert_eq!(
        f.client().get_receipt(&id, &n).state,
        ReceiptState::Disputed
    );
    // a disputed receipt cannot be disputed again
    assert_eq!(
        err!(f.client().try_dispute(&id, &n, &f.supplier)),
        Error::WrongReceiptState
    );
    assert_eq!(f.bal(&f.supplier), 0);
}

#[test]
fn the_buyer_can_dispute_a_count_that_is_too_high() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 100_000); // the store keeper typed 100 when 80 arrived
    f.client().dispute(&id, &n, &f.buyer);
    assert!(f.authed(&f.buyer));
    assert!(!f.authed(&f.supplier));
    assert!(!f.authed(&f.receiver));
    assert!(!f.authed(&f.arbiter));
    // waiting out the supplier's window no longer pays it
    f.at(T0 + WINDOW);
    assert_eq!(
        err!(f.client().try_settle_receipt(&id, &n)),
        Error::RulingWindowOpen
    );
    assert_eq!(f.bal(&f.supplier), 0);
    f.rule(id, n, 80_000);
    assert_eq!(f.bal(&f.supplier), 80 * PRICE);
    f.at(RECLAIM);
    f.client().reclaim(&id);
    assert_eq!(f.bal(&f.buyer), START - 80 * PRICE);
    assert_eq!(f.bal(&f.id), 0);
}

#[test]
fn the_buyer_has_the_same_time_to_dispute_as_the_supplier() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 100_000);
    f.at(T0 + WINDOW);
    assert_eq!(
        err!(f.client().try_dispute(&id, &n, &f.buyer)),
        Error::DisputeWindowClosed
    );
    f.at(T0 + WINDOW - 1);
    assert!(f.client().try_dispute(&id, &n, &f.buyer).is_ok());
}

#[test]
fn nobody_else_can_dispute_a_count() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 100_000);
    let stranger = Address::generate(&f.env);
    for who in [&f.receiver, &f.arbiter, &stranger] {
        assert_eq!(err!(f.client().try_dispute(&id, &n, who)), Error::NotAParty);
    }
    assert_eq!(f.client().get_receipt(&id, &n).state, ReceiptState::Pending);
}

#[test]
fn the_arbiter_sets_the_quantity_and_the_supplier_is_paid_for_it() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 90_000);
    f.client().dispute(&id, &n, &f.supplier);
    f.client().rule(&id, &n, &95_000);
    assert!(f.authed(&f.arbiter));
    assert!(!f.authed(&f.buyer));
    assert!(!f.authed(&f.supplier));
    assert!(!f.authed(&f.receiver));
    f.client().withdraw(&id);
    assert_eq!(f.bal(&f.supplier), 95 * PRICE);
    let r = f.client().get_receipt(&id, &n);
    assert_eq!((r.qty_counted, r.qty_final), (90_000, 95_000));
    assert_eq!(r.state, ReceiptState::Settled);
    // final: it cannot be ruled again
    assert_eq!(
        err!(f.client().try_rule(&id, &n, &1_000)),
        Error::WrongReceiptState
    );
    assert_eq!(f.bal(&f.supplier), 95 * PRICE);
}

#[test]
fn a_ruling_can_be_zero_and_then_pays_nothing() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 90_000);
    f.client().dispute(&id, &n, &f.supplier);
    f.rule(id, n, 0);
    assert_eq!(f.bal(&f.supplier), 0);
    let o = f.client().get_order(&id);
    assert_eq!((o.open_receipts, o.paid), (0, 0));
    assert_eq!(o.status, Status::Accepted);
}

#[test]
fn a_ruling_cannot_make_the_supplier_overpaid() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 90_000);
    f.client().dispute(&id, &n, &f.supplier);
    f.rule(id, n, 150_000); // far above what was ordered
    assert_eq!(f.bal(&f.supplier), TOTAL); // capped at the ordered value
    assert_eq!(f.client().get_order(&id).status, Status::Closed);
}

#[test]
fn only_a_disputed_receipt_can_be_ruled_on() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 90_000);
    assert_eq!(
        err!(f.client().try_rule(&id, &n, &95_000)),
        Error::WrongReceiptState
    );
    f.client().dispute(&id, &n, &f.supplier);
    assert_eq!(err!(f.client().try_rule(&id, &n, &-1)), Error::BadQuantity);
    assert_eq!(
        err!(f.client().try_rule(&id, &n, &(math::MAX_QTY + 1))),
        Error::BadQuantity
    );
}

#[test]
fn disputes_rulings_and_settlement_need_an_accepted_order() {
    let f = F::new();
    let id = f.create();
    assert_eq!(
        err!(f.client().try_dispute(&id, &0, &f.supplier)),
        Error::WrongStatus
    );
    assert_eq!(
        err!(f.client().try_settle_receipt(&id, &0)),
        Error::WrongStatus
    );
    assert_eq!(err!(f.client().try_rule(&id, &0, &1)), Error::WrongStatus);
}

// --- an arbiter who does not answer --------------------------------------------------------

#[test]
fn a_bad_ruling_window_is_refused() {
    let f = F::new();
    let with = |ruling_window: u64| Terms {
        ruling_window,
        ..f.terms(DEADLINE, WINDOW)
    };
    let month = 30 * 24 * 60 * 60;
    assert_eq!(f.try_terms(with(0)), Error::BadRulingWindow);
    assert_eq!(f.try_terms(with(month + 1)), Error::BadRulingWindow);
    assert_eq!(f.bal(&f.id), 0);
    f.create_terms(f.bags(), with(1));
    f.create_terms(f.bags(), with(month));
}

#[test]
fn a_dispute_records_when_it_was_raised() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 90_000);
    assert_eq!(f.client().get_receipt(&id, &n).disputed_at, 0);
    f.at(T0 + 40);
    f.client().dispute(&id, &n, &f.supplier);
    assert_eq!(f.client().get_receipt(&id, &n).disputed_at, T0 + 40);
}

#[test]
fn the_arbiter_can_rule_until_their_time_is_up_and_not_after() {
    let f = F::new();
    let id = f.accepted();
    let in_time = f.receipt(id, 40_000);
    let too_late = f.receipt(id, 50_000);
    f.at(T0 + 40);
    f.client().dispute(&id, &in_time, &f.supplier);
    f.client().dispute(&id, &too_late, &f.supplier);
    f.at(T0 + 40 + RULING - 1); // the last moment
    f.rule(id, in_time, 45_000);
    f.at(T0 + 40 + RULING);
    assert_eq!(
        err!(f.client().try_rule(&id, &too_late, &55_000)),
        Error::RulingWindowClosed
    );
    assert_eq!(f.bal(&f.supplier), 45 * PRICE);
}

#[test]
fn if_the_arbiter_says_nothing_the_receivers_count_stands() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 90_000);
    f.at(T0 + 40);
    f.client().dispute(&id, &n, &f.supplier);
    // long after the dispute window, but the arbiter still has time
    f.at(T0 + 40 + RULING - 1);
    assert_eq!(
        err!(f.client().try_settle_receipt(&id, &n)),
        Error::RulingWindowOpen
    );
    assert_eq!(f.bal(&f.supplier), 0);
    f.at(T0 + 40 + RULING);
    f.client().settle_receipt(&id, &n);
    let events = f.env.events().all().filter_by_contract(&f.id);
    let lapsed = RulingLapsed {
        order_id: id,
        receipt: n,
        qty_final: 90_000,
    }
    .to_xdr(&f.env, &f.id);
    assert!(events.events().contains(&lapsed));
    f.client().withdraw(&id);
    assert_eq!(f.bal(&f.supplier), 90 * PRICE);
    let r = f.client().get_receipt(&id, &n);
    assert_eq!((r.state, r.qty_final), (ReceiptState::Settled, 90_000));
    // and it is final: the arbiter cannot come back and change it
    assert_eq!(
        err!(f.client().try_rule(&id, &n, &0)),
        Error::WrongReceiptState
    );
}

#[test]
fn ending_a_silent_dispute_needs_nobody_to_sign() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 90_000);
    f.client().dispute(&id, &n, &f.supplier);
    f.at(T0 + RULING);
    f.client().settle_receipt(&id, &n);
    assert!(!f.authed(&f.buyer));
    assert!(!f.authed(&f.supplier));
    assert!(!f.authed(&f.receiver));
    assert!(!f.authed(&f.arbiter));
}

/// The promise to the buyer: however slow everyone is, the order can be finished by
/// deadline + three dispute windows + the ruling window. This walks the slowest path.
#[test]
fn every_order_can_be_finished_by_a_known_time() {
    let f = F::new();
    let id = f.accepted();
    f.at(DEADLINE + WINDOW); // the last moment the supplier can claim
    let n = f.claim(id, 30_000);
    f.at(DEADLINE + 2 * WINDOW - 1); // the receiver answers at the last moment
    f.client().answer_claim(&id, &n, &20_000);
    f.at(DEADLINE + 3 * WINDOW - 2); // and the answer is disputed at the last moment
    f.client().dispute(&id, &n, &f.supplier);
    // nobody else ever does anything again
    f.at(DEADLINE + 3 * WINDOW + RULING);
    f.settle(id, n);
    f.client().reclaim(&id);
    assert_eq!(f.bal(&f.supplier), 20 * PRICE);
    assert_eq!(f.bal(&f.buyer), START - 20 * PRICE);
    assert_eq!(f.bal(&f.id), 0);
    assert_eq!(f.client().get_order(&id).status, Status::Closed);
}

// --- a delivery the receiver does not record -----------------------------------------------

#[test]
fn the_supplier_can_claim_a_delivery() {
    let f = F::new();
    let id = f.accepted();
    let evidence = BytesN::from_array(&f.env, &[9u8; 32]);
    let n = f
        .client()
        .claim_delivery(&id, &0, &100_000, &Some(evidence.clone()));
    assert!(f.authed(&f.supplier));
    assert!(!f.authed(&f.buyer));
    assert!(!f.authed(&f.receiver));
    assert!(!f.authed(&f.arbiter));
    let events = f.env.events().all().filter_by_contract(&f.id);
    let claimed = DeliveryClaimed {
        order_id: id,
        receipt: n,
        line: 0,
        qty: 100_000,
        evidence: Some(evidence),
    }
    .to_xdr(&f.env, &f.id);
    assert!(events.events().contains(&claimed));
    let r = f.client().get_receipt(&id, &n);
    assert_eq!(r.state, ReceiptState::Claimed);
    assert_eq!((r.qty_claimed, r.qty_counted, r.qty_final), (100_000, 0, 0));
    let o = f.client().get_order(&id);
    assert_eq!((o.receipt_count, o.claim_count, o.open_receipts), (1, 1, 1));
    assert!(o.lines.get(0).unwrap().claim_open);
    assert_eq!(f.bal(&f.supplier), 0); // saying so pays nothing
}

#[test]
fn the_receivers_answer_becomes_an_ordinary_count() {
    let f = F::new();
    let id = f.accepted();
    let n = f.claim(id, 100_000);
    f.at(T0 + 50);
    f.client().answer_claim(&id, &n, &92_000);
    assert!(f.authed(&f.receiver));
    assert!(!f.authed(&f.buyer));
    assert!(!f.authed(&f.supplier));
    assert!(!f.authed(&f.arbiter));
    let r = f.client().get_receipt(&id, &n);
    assert_eq!(r.state, ReceiptState::Pending);
    assert_eq!((r.qty_claimed, r.qty_counted), (100_000, 92_000));
    assert!(!f.client().get_order(&id).lines.get(0).unwrap().claim_open);
    // the time to dispute it runs from the answer
    f.at(T0 + 50 + WINDOW - 1);
    assert_eq!(
        err!(f.client().try_settle_receipt(&id, &n)),
        Error::DisputeWindowOpen
    );
    f.at(T0 + 50 + WINDOW);
    f.settle(id, n);
    assert_eq!(f.bal(&f.supplier), 92 * PRICE);
}

#[test]
fn a_receiver_who_says_nothing_arrived_can_be_disputed() {
    let f = F::new();
    let id = f.accepted();
    let n = f.claim(id, 100_000);
    f.client().answer_claim(&id, &n, &0);
    f.client().dispute(&id, &n, &f.supplier);
    f.rule(id, n, 100_000);
    assert_eq!(f.bal(&f.supplier), TOTAL);
}

#[test]
fn the_receiver_can_answer_until_their_time_is_up_and_not_after() {
    let f = F::new();
    let two = Vec::from_array(
        &f.env,
        [
            f.line("panels", ORDERED, PRICE),
            f.line("inverters", ORDERED, PRICE),
        ],
    );
    let id = f.create_with(two);
    f.client().accept(&id);
    let in_time = f.client().claim_delivery(&id, &0, &10_000, &None);
    let too_late = f.client().claim_delivery(&id, &1, &10_000, &None);
    f.at(T0 + WINDOW - 1);
    f.client().answer_claim(&id, &in_time, &10_000);
    f.at(T0 + WINDOW);
    assert_eq!(
        err!(f.client().try_answer_claim(&id, &too_late, &10_000)),
        Error::ResponseWindowClosed
    );
}

#[test]
fn only_a_claim_can_be_answered() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 90_000);
    assert_eq!(
        err!(f.client().try_answer_claim(&id, &n, &1_000)),
        Error::WrongReceiptState
    );
}

#[test]
fn a_claim_cannot_be_disputed_before_it_is_answered() {
    let f = F::new();
    let id = f.accepted();
    let n = f.claim(id, 100_000);
    for who in [&f.buyer, &f.supplier] {
        assert_eq!(
            err!(f.client().try_dispute(&id, &n, who)),
            Error::WrongReceiptState
        );
    }
}

#[test]
fn the_arbiter_waits_for_the_receiver_and_then_decides() {
    let f = F::new();
    let id = f.accepted();
    let n = f.claim(id, 100_000);
    f.at(T0 + WINDOW - 1);
    assert_eq!(
        err!(f.client().try_rule(&id, &n, &100_000)),
        Error::ResponseWindowOpen
    );
    f.at(T0 + WINDOW); // the receiver's time has just ended
    f.client().rule(&id, &n, &100_000);
    assert!(f.authed(&f.arbiter));
    f.client().withdraw(&id);
    assert_eq!(f.bal(&f.supplier), TOTAL);
    assert_eq!(f.client().get_order(&id).status, Status::Closed);
}

#[test]
fn the_arbiters_time_on_a_claim_starts_when_the_receivers_ends() {
    let f = F::new();
    let two = Vec::from_array(
        &f.env,
        [
            f.line("panels", ORDERED, PRICE),
            f.line("inverters", ORDERED, PRICE),
        ],
    );
    let id = f.create_with(two);
    f.client().accept(&id);
    let in_time = f.client().claim_delivery(&id, &0, &10_000, &None);
    let too_late = f.client().claim_delivery(&id, &1, &10_000, &None);
    f.at(T0 + WINDOW + RULING - 1);
    f.rule(id, in_time, 10_000);
    f.at(T0 + WINDOW + RULING);
    assert_eq!(
        err!(f.client().try_rule(&id, &too_late, &10_000)),
        Error::RulingWindowClosed
    );
}

#[test]
fn a_claim_that_nobody_answers_pays_nothing() {
    let f = F::new();
    let id = f.accepted();
    let n = f.claim(id, 100_000);
    f.at(T0 + WINDOW - 1);
    assert_eq!(
        err!(f.client().try_settle_receipt(&id, &n)),
        Error::ResponseWindowOpen
    );
    f.at(T0 + WINDOW + RULING - 1);
    assert_eq!(
        err!(f.client().try_settle_receipt(&id, &n)),
        Error::RulingWindowOpen
    );
    f.at(T0 + WINDOW + RULING);
    f.client().settle_receipt(&id, &n);
    let events = f.env.events().all().filter_by_contract(&f.id);
    let lapsed = ClaimLapsed {
        order_id: id,
        receipt: n,
    }
    .to_xdr(&f.env, &f.id);
    assert!(events.events().contains(&lapsed));
    assert_eq!(f.bal(&f.supplier), 0);
    let r = f.client().get_receipt(&id, &n);
    assert_eq!((r.state, r.qty_final), (ReceiptState::Settled, 0));
    let o = f.client().get_order(&id);
    assert_eq!(o.open_receipts, 0);
    assert!(!o.lines.get(0).unwrap().claim_open);
}

#[test]
fn while_a_line_has_an_open_claim_the_receiver_must_answer_it() {
    let f = F::new();
    let two = Vec::from_array(
        &f.env,
        [
            f.line("panels", ORDERED, PRICE),
            f.line("inverters", ORDERED, PRICE),
        ],
    );
    let id = f.create_with(two);
    let c = f.client();
    c.accept(&id);
    let n = c.claim_delivery(&id, &0, &60_000, &None);
    // recording the same load separately would let it be counted twice
    assert_eq!(
        err!(c.try_record_receipt(&id, &0, &60_000, &None)),
        Error::ClaimOpen
    );
    // the other line is not affected
    assert!(c.try_record_receipt(&id, &1, &5_000, &None).is_ok());
    // once it is answered, later loads can be recorded as usual
    c.answer_claim(&id, &n, &60_000);
    assert!(c.try_record_receipt(&id, &0, &40_000, &None).is_ok());
}

#[test]
fn a_ruling_on_a_claim_frees_the_line() {
    let f = F::new();
    let id = f.accepted();
    let n = f.claim(id, 60_000);
    f.at(T0 + WINDOW);
    f.rule(id, n, 60_000);
    assert!(!f.client().get_order(&id).lines.get(0).unwrap().claim_open);
    assert!(f
        .client()
        .try_record_receipt(&id, &0, &40_000, &None)
        .is_ok());
}

#[test]
fn settling_an_ordinary_count_does_not_free_a_claimed_line() {
    let f = F::new();
    let id = f.accepted();
    let earlier = f.receipt(id, 20_000);
    f.at(T0 + WINDOW - 1);
    f.claim(id, 60_000);
    f.at(T0 + WINDOW);
    f.settle(id, earlier);
    assert!(f.client().get_order(&id).lines.get(0).unwrap().claim_open);
}

#[test]
fn a_line_takes_one_claim_at_a_time() {
    let f = F::new();
    let id = f.accepted();
    f.claim(id, 60_000);
    assert_eq!(
        err!(f.client().try_claim_delivery(&id, &0, &60_000, &None)),
        Error::ClaimOpen
    );
}

#[test]
fn bad_claims_and_answers_are_refused() {
    let f = F::new();
    let funded = f.create();
    let c = f.client();
    assert_eq!(
        err!(c.try_claim_delivery(&funded, &0, &1_000, &None)),
        Error::WrongStatus
    );
    let id = f.accepted();
    for qty in [0, -1, math::MAX_QTY + 1] {
        assert_eq!(
            err!(c.try_claim_delivery(&id, &0, &qty, &None)),
            Error::BadQuantity
        );
    }
    assert_eq!(
        err!(c.try_claim_delivery(&id, &1, &1_000, &None)),
        Error::NoSuchLine
    );
    let n = f.claim(id, 1_000);
    for qty in [-1, math::MAX_QTY + 1] {
        assert_eq!(err!(c.try_answer_claim(&id, &n, &qty)), Error::BadQuantity);
    }
}

#[test]
fn claims_are_allowed_for_one_window_after_the_deadline_and_not_longer() {
    let f = F::new();
    let on_time = f.accepted();
    let late = f.accepted();
    f.at(DEADLINE + WINDOW);
    assert!(f
        .client()
        .try_claim_delivery(&on_time, &0, &1_000, &None)
        .is_ok());
    f.at(DEADLINE + WINDOW + 1);
    assert_eq!(
        err!(f.client().try_claim_delivery(&late, &0, &1_000, &None)),
        Error::DeadlinePassed
    );
}

#[test]
fn an_open_claim_blocks_the_buyer_from_taking_the_money_back() {
    let f = F::new();
    let id = f.accepted();
    f.at(DEADLINE + WINDOW);
    f.claim(id, 100_000);
    f.at(RECLAIM);
    assert_eq!(err!(f.client().try_reclaim(&id)), Error::ReceiptsOpen);
}

#[test]
fn claims_and_receipts_do_not_use_up_each_others_room() {
    let f = F::new();
    let id = f.accepted();
    for _ in 0..10 {
        let n = f.claim(id, 1);
        f.client().answer_claim(&id, &n, &0);
    }
    assert_eq!(
        err!(f.client().try_claim_delivery(&id, &0, &1, &None)),
        Error::TooManyClaims
    );
    // the receiver still has all forty
    for _ in 0..40 {
        f.receipt(id, 1);
    }
    assert_eq!(
        err!(f.client().try_record_receipt(&id, &0, &1, &None)),
        Error::TooManyReceipts
    );

    // and a receiver who fills the order with tiny counts cannot stop a claim
    let other = f.accepted();
    for _ in 0..40 {
        f.receipt(other, 1);
    }
    assert!(f
        .client()
        .try_claim_delivery(&other, &0, &99_000, &None)
        .is_ok());
}

// --- getting the rest back -----------------------------------------------------------------

#[test]
fn the_buyer_reclaims_what_was_not_delivered_after_the_deadline() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 92_000);
    f.settle_now(id, n);
    f.at(RECLAIM - 1); // the supplier can still claim a delivery, so this is too early
    assert_eq!(err!(f.client().try_reclaim(&id)), Error::DeadlineNotReached);
    f.at(RECLAIM);
    f.client().reclaim(&id);
    assert!(f.authed(&f.buyer));
    assert!(!f.authed(&f.supplier));
    assert_eq!(f.bal(&f.supplier), 92 * PRICE);
    assert_eq!(f.bal(&f.buyer), START - 92 * PRICE);
    assert_eq!(f.bal(&f.id), 0);
    let o = f.client().get_order(&id);
    assert_eq!(o.status, Status::Closed);
    assert_eq!((o.paid, o.refunded), (92 * PRICE, 8 * PRICE));
    assert_eq!(err!(f.client().try_reclaim(&id)), Error::WrongStatus); // not twice
}

#[test]
fn reclaiming_with_nothing_delivered_returns_everything() {
    let f = F::new();
    let id = f.accepted();
    f.at(RECLAIM);
    f.client().reclaim(&id);
    assert_eq!(f.bal(&f.buyer), START);
    assert_eq!(f.bal(&f.supplier), 0);
    assert_eq!(f.client().get_order(&id).refunded, TOTAL);
}

#[test]
fn reclaiming_is_blocked_while_a_receipt_is_open_or_disputed() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 90_000);
    f.at(RECLAIM);
    // pending: its window is over but nobody has settled it yet
    assert_eq!(err!(f.client().try_reclaim(&id)), Error::ReceiptsOpen);
    f.settle(id, n);
    // a second receipt that is disputed
    f.at(DEADLINE);
    let m = f.receipt(id, 5_000);
    f.client().dispute(&id, &m, &f.supplier);
    f.at(RECLAIM);
    assert_eq!(err!(f.client().try_reclaim(&id)), Error::ReceiptsOpen);
    f.rule(id, m, 5_000);
    f.client().reclaim(&id);
    assert_eq!(f.bal(&f.supplier), 95 * PRICE);
    assert_eq!(f.bal(&f.buyer), START - 95 * PRICE);
    assert_eq!(f.bal(&f.id), 0);
}

#[test]
fn reclaiming_needs_an_accepted_order() {
    let f = F::new();
    let id = f.create();
    f.at(DEADLINE + 1);
    assert_eq!(err!(f.client().try_reclaim(&id)), Error::WrongStatus);
}

// --- collecting, and a supplier who cannot be paid right now -------------------------------

#[test]
fn settling_sets_the_money_aside_and_sends_nothing() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 92_000);
    f.at(T0 + WINDOW);
    f.client().settle_receipt(&id, &n);
    assert_eq!(f.bal(&f.supplier), 0);
    assert_eq!(f.bal(&f.id), TOTAL);
    let o = f.client().get_order(&id);
    assert_eq!((o.paid, o.unpaid), (92 * PRICE, 92 * PRICE));
}

#[test]
fn a_ruling_sets_the_money_aside_and_sends_nothing() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 90_000);
    f.client().dispute(&id, &n, &f.supplier);
    f.client().rule(&id, &n, &95_000);
    assert_eq!(f.bal(&f.supplier), 0);
    assert_eq!(f.client().get_order(&id).unpaid, 95 * PRICE);
}

#[test]
fn a_supplier_who_cannot_receive_money_cannot_lock_the_buyers_money() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 92_000);
    f.can_receive(&f.supplier, false);
    f.at(T0 + WINDOW);
    f.client().settle_receipt(&id, &n);
    f.at(RECLAIM);
    f.client().reclaim(&id);
    assert_eq!(f.bal(&f.buyer), START - 92 * PRICE);
}

#[test]
fn money_that_cannot_be_sent_waits_for_the_supplier() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 92_000);
    f.can_receive(&f.supplier, false);
    f.at(T0 + WINDOW);
    f.client().settle_receipt(&id, &n);
    let events = f.env.events().all().filter_by_contract(&f.id);
    let waiting = PaymentWaiting {
        order_id: id,
        amount: 92 * PRICE,
    }
    .to_xdr(&f.env, &f.id);
    assert!(events.events().contains(&waiting));
    let o = f.client().get_order(&id);
    assert_eq!((o.paid, o.unpaid), (92 * PRICE, 92 * PRICE));
    assert_eq!(f.bal(&f.supplier), 0);

    // the buyer takes back their 8 and cannot touch the supplier's 92
    f.at(RECLAIM);
    f.client().reclaim(&id);
    assert_eq!(f.bal(&f.buyer), START - 92 * PRICE);
    assert_eq!(f.bal(&f.id), 92 * PRICE);

    // while the supplier still cannot receive, a withdrawal fails and nothing is lost
    assert!(f.client().try_withdraw(&id).is_err());
    assert_eq!(f.client().get_order(&id).unpaid, 92 * PRICE);

    // once they can, anyone can send it to them, even after the order has closed
    f.can_receive(&f.supplier, true);
    assert_eq!(f.client().withdraw(&id), 92 * PRICE);
    assert!(!f.authed(&f.buyer));
    assert!(!f.authed(&f.receiver));
    assert!(!f.authed(&f.arbiter));
    assert_eq!(f.bal(&f.supplier), 92 * PRICE);
    assert_eq!(f.bal(&f.id), 0);
    assert_eq!(f.client().get_order(&id).unpaid, 0);

    // and only once
    assert_eq!(f.client().withdraw(&id), 0);
    assert_eq!(f.bal(&f.supplier), 92 * PRICE);
}

#[test]
fn several_payments_that_cannot_be_sent_add_up() {
    let f = F::new();
    let id = f.accepted();
    f.can_receive(&f.supplier, false);
    let first = f.receipt(id, 60_000);
    f.at(f.now() + WINDOW);
    f.client().settle_receipt(&id, &first);
    let second = f.receipt(id, 40_000);
    f.at(f.now() + WINDOW);
    f.client().settle_receipt(&id, &second);
    let o = f.client().get_order(&id);
    assert_eq!((o.paid, o.unpaid, o.status), (TOTAL, TOTAL, Status::Closed));
    f.can_receive(&f.supplier, true);
    assert_eq!(f.client().withdraw(&id), TOTAL);
}

/// A token that looks fine from outside (there is a balance, nobody is frozen) and still refuses
/// to credit one address, like an account whose trustline limit is too low.
mod stubborn {
    use soroban_sdk::{contract, contractimpl, symbol_short, Address, Env};

    #[contract]
    pub struct StubbornToken;

    #[contractimpl]
    impl StubbornToken {
        pub fn refuse(env: Env, who: Address) {
            env.storage().instance().set(&symbol_short!("refuse"), &who);
        }

        pub fn transfer(env: Env, _from: Address, to: Address, _amount: i128) {
            let refused: Option<Address> = env.storage().instance().get(&symbol_short!("refuse"));
            if refused == Some(to) {
                panic!("over the trustline limit");
            }
        }
    }
}

#[test]
fn a_count_becomes_final_without_asking_the_token_to_pay_the_supplier() {
    let mut f = F::new();
    f.token = f.env.register(stubborn::StubbornToken, ());
    let token = stubborn::StubbornTokenClient::new(&f.env, &f.token);
    let id = f.accepted();
    let n = f.receipt(id, 92_000);
    token.refuse(&f.supplier);
    f.at(T0 + WINDOW);
    f.client().settle_receipt(&id, &n);
    assert_eq!(f.client().get_order(&id).unpaid, 92 * PRICE);
    f.at(RECLAIM);
    f.client().reclaim(&id);
    assert_eq!(f.client().get_order(&id).refunded, 8 * PRICE);
    assert!(f.client().try_withdraw(&id).is_err());
    assert_eq!(f.client().get_order(&id).unpaid, 92 * PRICE);
}

// --- the five scenarios --------------------------------------------------------------------

#[test]
fn scenario_a_everything_arrives() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 100_000);
    f.settle_now(id, n);
    assert_eq!(f.bal(&f.supplier), TOTAL);
    assert_eq!(f.bal(&f.buyer), START - TOTAL);
    assert_eq!(f.bal(&f.id), 0);
    let o = f.client().get_order(&id);
    assert_eq!(o.status, Status::Closed);
    assert_eq!((o.paid, o.refunded), (TOTAL, 0));
}

#[test]
fn scenario_b_less_arrives_and_the_rest_goes_back() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 92_000);
    f.settle_now(id, n);
    assert_eq!(f.bal(&f.supplier), 9_200 * USDC);
    assert_eq!(f.bal(&f.id), 800 * USDC); // held, not yet returned
    assert_eq!(f.client().get_order(&id).status, Status::Accepted);
    f.at(RECLAIM);
    f.client().reclaim(&id);
    assert_eq!(f.bal(&f.supplier), 9_200 * USDC);
    assert_eq!(f.bal(&f.buyer), START - 9_200 * USDC);
    assert_eq!(f.bal(&f.id), 0);
}

#[test]
fn scenario_c_it_arrives_in_two_loads() {
    let f = F::new();
    let id = f.accepted();
    let first = f.receipt(id, 60_000);
    f.settle_now(id, first); // now T0 + 100
    assert_eq!(f.bal(&f.supplier), 60 * PRICE);
    assert_eq!(f.client().get_order(&id).status, Status::Accepted);
    let second = f.receipt(id, 40_000);
    f.settle_now(id, second);
    assert_eq!(f.bal(&f.supplier), TOTAL);
    assert_eq!(f.bal(&f.id), 0);
    assert_eq!(f.client().get_order(&id).status, Status::Closed);
}

#[test]
fn scenario_d_the_supplier_disputes_and_the_arbiter_decides() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 90_000);
    f.client().dispute(&id, &n, &f.supplier);
    f.rule(id, n, 95_000);
    assert_eq!(f.bal(&f.supplier), 95 * PRICE);
    f.at(RECLAIM);
    f.client().reclaim(&id);
    assert_eq!(f.bal(&f.buyer), START - 95 * PRICE);
    assert_eq!(f.bal(&f.id), 0);
}

#[test]
fn scenario_e_more_arrives_than_was_ordered() {
    let f = F::new();
    let id = f.accepted();
    let n = f.receipt(id, 105_000);
    f.settle_now(id, n);
    assert_eq!(f.bal(&f.supplier), TOTAL); // pays only the 100 ordered
    assert_eq!(f.bal(&f.buyer), START - TOTAL);
    assert_eq!(f.bal(&f.id), 0);
    // the extra five bags stay on the record
    let r = f.client().get_receipt(&id, &n);
    assert_eq!(r.qty_counted, 105_000);
    assert_eq!(
        f.client().get_order(&id).lines.get(0).unwrap().qty_settled,
        105_000
    );
    assert_eq!(f.client().get_order(&id).status, Status::Closed);
}

#[test]
fn a_fully_paid_order_stays_open_until_every_receipt_is_final() {
    let f = F::new();
    let id = f.accepted();
    let all = f.receipt(id, 100_000);
    let extra = f.receipt(id, 5_000); // recorded in the same window
    f.at(T0 + WINDOW);
    f.settle(id, all);
    // paid in full, but the second receipt is still waiting
    assert_eq!(f.bal(&f.supplier), TOTAL);
    let o = f.client().get_order(&id);
    assert_eq!((o.paid, o.open_receipts), (TOTAL, 1));
    assert_eq!(o.status, Status::Accepted);
    // it can still be settled, pays nothing more, and then the order closes
    f.settle(id, extra);
    assert_eq!(f.bal(&f.supplier), TOTAL);
    assert_eq!(f.client().get_order(&id).status, Status::Closed);
}

// --- rounding and several lines ------------------------------------------------------------

#[test]
fn rounding_happens_once_per_line_not_once_per_receipt() {
    let f = F::new();
    // 1 whole unit at 1 base unit per unit, counted as two halves.
    let id = f.create_with(Vec::from_array(&f.env, [f.line("one", 1_000, 1)]));
    f.client().accept(&id);
    let a = f.receipt(id, 500);
    let b = f.receipt(id, 500);
    f.at(T0 + WINDOW);
    f.settle(id, a);
    assert_eq!(f.bal(&f.supplier), 0); // half a base unit is not payable yet
    f.settle(id, b);
    assert_eq!(f.bal(&f.supplier), 1); // together they are
    assert_eq!(f.client().get_order(&id).status, Status::Closed);
}

#[test]
fn an_order_is_funded_at_its_rounded_down_value() {
    let f = F::new();
    // 2.5 units at 3 base units per unit is worth 7.5, which rounds down to 7: that is what is
    // locked and what the supplier is paid for a full delivery.
    let id = f.create_with(Vec::from_array(&f.env, [f.line("odd", 2_500, 3)]));
    f.client().accept(&id);
    assert_eq!(f.client().get_order(&id).funded, 7);
    let n = f.receipt(id, 2_500);
    f.settle_now(id, n);
    assert_eq!(f.bal(&f.supplier), 7);
    assert_eq!(f.bal(&f.id), 0);
}

#[test]
fn lines_are_paid_independently() {
    let f = F::new();
    let rebar = 3 * USDC; // per metre
    let lines = Vec::from_array(
        &f.env,
        [
            f.line("Cement, 50 kg bag", ORDERED, PRICE),
            f.line("Y12 rebar, metre", 50_500, rebar), // 50.5 m
        ],
    );
    let rebar_value = math::value(50_500, rebar).unwrap();
    assert_eq!(rebar_value, 1_515_000_000);
    let id = f.create_with(lines);
    f.client().accept(&id);
    assert_eq!(f.client().get_order(&id).funded, TOTAL + rebar_value);

    let n = f.client().record_receipt(&id, &1, &20_250, &None); // 20.25 m of rebar
    f.settle_now(id, n);
    assert_eq!(f.bal(&f.supplier), 20_250 * rebar / 1_000);
    let o = f.client().get_order(&id);
    let cement = o.lines.get(0).unwrap();
    let steel = o.lines.get(1).unwrap();
    assert_eq!((cement.qty_settled, cement.earned), (0, 0));
    assert_eq!(steel.qty_settled, 20_250);
    assert_eq!(steel.earned, 20_250 * rebar / 1_000);
}

// --- events --------------------------------------------------------------------------------

#[test]
fn the_contract_publishes_events_for_what_happens() {
    let f = F::new();
    let id = f.create();
    f.client().accept(&id);
    let events = f.env.events().all().filter_by_contract(&f.id);
    let accepted = OrderAccepted { order_id: id }.to_xdr(&f.env, &f.id);
    assert!(events.events().contains(&accepted));

    let n = f.receipt(id, 100_000);
    f.settle_now(id, n);
    let events = f.env.events().all().filter_by_contract(&f.id);
    let released = Released {
        order_id: id,
        amount: TOTAL,
        paid_total: TOTAL,
    }
    .to_xdr(&f.env, &f.id);
    assert!(events.events().contains(&released));

    let other = f.create();
    f.client().cancel(&other);
    let events = f.env.events().all().filter_by_contract(&f.id);
    let cancelled = OrderCancelled {
        order_id: other,
        refunded: TOTAL,
    }
    .to_xdr(&f.env, &f.id);
    assert!(events.events().contains(&cancelled));
}

#[test]
fn reports_its_version() {
    let f = F::new();
    assert_eq!(f.client().version(), 3);
}

// --- property test -------------------------------------------------------------------------

proptest! {
    #![proptest_config(ProptestConfig::with_cases(40))]

    /// Whatever sequence of counts, disputes and rulings happens on a two-line order, money is
    /// conserved after every step, the supplier is never paid more than the order is worth, and at
    /// the end the supplier holds exactly the larger of the advance and what the final quantities
    /// are worth.
    #[test]
    fn money_is_conserved_and_never_overpaid(
        steps in prop::collection::vec((0u32..2, 1i128..=60_000, any::<bool>(), 0i128..=120_000), 1..10),
        advance_bps in 0u32..=5_000
    ) {
        let f = F::new();
        let c = f.client();
        let ordered = [ORDERED, 50_500];
        let prices = [PRICE, 3 * USDC];
        let lines = Vec::from_array(
            &f.env,
            [f.line("a", ordered[0], prices[0]), f.line("b", ordered[1], prices[1])],
        );
        let terms = Terms { advance_bps, ..f.terms(DEADLINE, WINDOW) };
        let id = f.create_terms(lines, terms);
        c.accept(&id);
        let total = math::value(ordered[0], prices[0]).unwrap()
            + math::value(ordered[1], prices[1]).unwrap();
        let advance = total * i128::from(advance_bps) / 10_000;
        prop_assert_eq!(f.bal(&f.supplier), advance);
        prop_assert_eq!(c.get_order(&id).funded, total);

        let mut finals = [0i128; 2];
        for (i, (line, qty, disputed, ruling)) in steps.iter().enumerate() {
            if c.get_order(&id).status == Status::Closed {
                break; // fully paid: the order closed itself and takes no more receipts
            }
            let number = c.record_receipt(&id, line, qty, &None);
            prop_assert_eq!(number as usize, i);
            if *disputed {
                c.dispute(&id, &number, &f.supplier);
                c.rule(&id, &number, ruling);
                finals[*line as usize] += ruling;
            } else {
                f.at(f.now() + WINDOW);
                c.settle_receipt(&id, &number);
                finals[*line as usize] += qty;
            }
            let before = c.get_order(&id);
            prop_assert_eq!(f.bal(&f.id), before.funded - before.paid - before.refunded + before.unpaid);
            prop_assert_eq!(f.bal(&f.supplier), before.paid - before.unpaid);
            prop_assert_eq!(c.withdraw(&id), before.unpaid);
            let o = c.get_order(&id);
            prop_assert_eq!(f.bal(&f.id), o.funded - o.paid - o.refunded);
            prop_assert_eq!(f.bal(&f.supplier), o.paid);
            prop_assert!(o.paid <= o.funded);
        }

        f.at(RECLAIM);
        if c.get_order(&id).status != Status::Closed {
            c.reclaim(&id);
        }
        let earned: i128 = (0..2)
            .map(|l| math::payable(finals[l], ordered[l], prices[l]).unwrap())
            .sum();
        let expected = earned.max(advance);
        let o = c.get_order(&id);
        prop_assert_eq!(o.status, Status::Closed);
        prop_assert_eq!(f.bal(&f.supplier), expected);
        prop_assert_eq!(f.bal(&f.buyer), START - expected);
        prop_assert_eq!(f.bal(&f.id), 0);
        prop_assert_eq!(o.paid + o.refunded, o.funded);
    }
}
