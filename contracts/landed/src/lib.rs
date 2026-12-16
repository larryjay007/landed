#![no_std]
//! Landed: lock tokens for an order and pay the supplier for exactly what arrived.
//!
//! The buyer locks the full value of an order. A named receiver records the quantity that arrives
//! on each line. The supplier is paid for what was counted, at the agreed unit price, and the
//! rest goes back to the buyer after the deadline. If the buyer or the supplier disagrees with a
//! count, an arbiter sets the quantity; the arbiter never splits money, and if the arbiter does not answer
//! in the agreed time the receiver's count stands.
//!
//! If goods arrive and the receiver records nothing, the supplier can claim the delivery. The
//! receiver then has a window to answer with their count, and after that the arbiter decides.
//! Nobody is paid on their own word: a claim that neither of them answers pays nothing.
//!
//! An order can offer the supplier an advance, paid when they accept. Deliveries pay the advance
//! off before anything more goes out, so the supplier's total is always the larger of the advance
//! and the value of what arrived.
//!
//! All money maths lives in [`math`] and is exact: quantities are in thousandths of a unit,
//! prices in the token's smallest units per whole unit, and rounding happens once per line on the
//! running total, never per receipt.
//!
//! Invariant, true after every call: `paid + refunded + held == funded`, where `held` is what is
//! still locked for the order. If a payment to the supplier cannot be delivered it still counts
//! as `paid`, and waits in the contract as `unpaid` until it can be.

#[cfg(test)]
extern crate std;

mod error;
mod events;
pub mod math;
mod types;

#[cfg(test)]
mod test;

pub use error::Error;
pub use types::*;

use events::{
    ClaimAnswered, ClaimLapsed, DeliveryClaimed, OrderAccepted, OrderCancelled, OrderClosed,
    OrderCreated, PaymentWaiting, ReceiptDisputed, ReceiptRecorded, ReceiptRuled, ReceiptSettled,
    Refunded, Released, RulingLapsed,
};
use soroban_sdk::{contract, contractimpl, contracttype, token, Address, BytesN, Env, Vec};

/// Extend an entry's life to about 30 days whenever it has less than about 6 days left.
const TTL_THRESHOLD: u32 = 100_000;
const TTL_EXTEND_TO: u32 = 500_000;

#[contracttype]
#[derive(Clone)]
enum DataKey {
    /// The id the next order will get.
    NextId,
    Order(u64),
    Receipt(u64, u32),
}

#[contract]
pub struct Landed;

#[contractimpl]
impl Landed {
    /// The contract's version, so a tool can tell which build it is talking to.
    pub fn version() -> u32 {
        2
    }

    /// Create an order and lock its full value. Returns the order's id (1, 2, 3, ...).
    ///
    /// The buyer signs; the tokens move from the buyer to this contract in the same call, so an
    /// order cannot exist unfunded. The order then waits for the supplier to accept.
    #[allow(clippy::too_many_arguments)]
    pub fn create_order(
        env: Env,
        buyer: Address,
        supplier: Address,
        receiver: Address,
        arbiter: Address,
        token: Address,
        lines: Vec<LineSpec>,
        terms: Terms,
    ) -> Result<u64, Error> {
        buyer.require_auth();
        let Terms {
            deadline,
            accept_by,
            dispute_window,
            ruling_window,
            advance_bps,
        } = terms;

        // The supplier cannot count or judge their own delivery, and the arbiter cannot be
        // anyone with a stake in the count.
        if buyer == supplier
            || receiver == supplier
            || arbiter == buyer
            || arbiter == supplier
            || arbiter == receiver
        {
            return Err(Error::BadRoles);
        }

        let now = env.ledger().timestamp();
        let latest = now.checked_add(MAX_DEADLINE_AHEAD).ok_or(Error::Overflow)?;
        if deadline <= now || deadline > latest {
            return Err(Error::BadDeadline);
        }
        if accept_by <= now || accept_by > deadline {
            return Err(Error::BadAcceptBy);
        }
        if !(MIN_DISPUTE_WINDOW..=MAX_DISPUTE_WINDOW).contains(&dispute_window) {
            return Err(Error::BadDisputeWindow);
        }
        if !(MIN_RULING_WINDOW..=MAX_RULING_WINDOW).contains(&ruling_window) {
            return Err(Error::BadRulingWindow);
        }
        if advance_bps > MAX_ADVANCE_BPS {
            return Err(Error::BadAdvance);
        }

        let count = lines.len();
        if count == 0 || count > MAX_LINES {
            return Err(Error::BadLines);
        }
        let mut stored: Vec<Line> = Vec::new(&env);
        let mut total: i128 = 0;
        for spec in lines.iter() {
            let label_len = spec.label.len();
            if label_len == 0 || label_len > MAX_LABEL_BYTES {
                return Err(Error::BadLines);
            }
            if spec.qty_ordered < 1
                || spec.qty_ordered > math::MAX_QTY
                || spec.unit_price < 1
                || spec.unit_price > math::MAX_PRICE
            {
                return Err(Error::BadLines);
            }
            let value = math::value(spec.qty_ordered, spec.unit_price).ok_or(Error::Overflow)?;
            if value == 0 {
                // A line worth less than one base unit could never be paid.
                return Err(Error::BadLines);
            }
            total = total.checked_add(value).ok_or(Error::Overflow)?;
            stored.push_back(Line {
                label: spec.label,
                qty_ordered: spec.qty_ordered,
                unit_price: spec.unit_price,
                qty_settled: 0,
                earned: 0,
                claim_open: false,
            });
        }

        let advance = math::share(total, advance_bps).ok_or(Error::Overflow)?;

        let order_id: u64 = env.storage().instance().get(&DataKey::NextId).unwrap_or(1);
        env.storage().instance().set(
            &DataKey::NextId,
            &(order_id.checked_add(1).ok_or(Error::Overflow)?),
        );
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);

        let order = Order {
            buyer: buyer.clone(),
            supplier: supplier.clone(),
            receiver: receiver.clone(),
            arbiter: arbiter.clone(),
            token: token.clone(),
            lines: stored,
            deadline,
            accept_by,
            dispute_window,
            ruling_window,
            status: Status::Funded,
            funded: total,
            advance,
            earned: 0,
            paid: 0,
            unpaid: 0,
            refunded: 0,
            receipt_count: 0,
            claim_count: 0,
            open_receipts: 0,
        };
        save_order(&env, order_id, &order);

        token::Client::new(&env, &token).transfer(&buyer, env.current_contract_address(), &total);

        OrderCreated {
            order_id,
            buyer,
            supplier,
            receiver,
            arbiter,
            token,
            total,
            advance,
            deadline,
        }
        .publish(&env);
        Ok(order_id)
    }

    /// The supplier agrees to the order and its terms, and is paid the advance if there is one.
    /// Receipts can be recorded from now on. Only possible up to the order's `accept_by` time.
    pub fn accept(env: Env, order_id: u64) -> Result<(), Error> {
        let mut order = load_order(&env, order_id)?;
        order.supplier.require_auth();
        if order.status != Status::Funded {
            return Err(Error::WrongStatus);
        }
        if env.ledger().timestamp() > order.accept_by {
            return Err(Error::AcceptByPassed);
        }
        order.status = Status::Accepted;
        order.paid = order.advance;
        save_order(&env, order_id, &order);
        OrderAccepted { order_id }.publish(&env);
        if order.advance > 0 {
            pay(&env, &order.token, &order.supplier, order.advance);
            Released {
                order_id,
                amount: order.advance,
                paid_total: order.paid,
            }
            .publish(&env);
        }
        Ok(())
    }

    /// The buyer takes everything back, as long as the supplier has not accepted yet.
    pub fn cancel(env: Env, order_id: u64) -> Result<(), Error> {
        let mut order = load_order(&env, order_id)?;
        order.buyer.require_auth();
        if order.status != Status::Funded {
            return Err(Error::WrongStatus);
        }
        let amount = order.funded;
        order.refunded = amount;
        order.status = Status::Cancelled;
        save_order(&env, order_id, &order);
        pay(&env, &order.token, &order.buyer, amount);
        OrderCancelled {
            order_id,
            refunded: amount,
        }
        .publish(&env);
        Ok(())
    }

    /// The receiver records that `qty` milli-units of `line` arrived. Returns the receipt's number
    /// (0, 1, 2, ... within the order).
    ///
    /// `evidence` is an optional 32-byte fingerprint (for example the SHA-256 of a photo). The
    /// contract only stores it; the file itself stays off-chain.
    pub fn record_receipt(
        env: Env,
        order_id: u64,
        line: u32,
        qty: i128,
        evidence: Option<BytesN<32>>,
    ) -> Result<u32, Error> {
        let mut order = load_order(&env, order_id)?;
        order.receiver.require_auth();
        if order.status != Status::Accepted {
            return Err(Error::WrongStatus);
        }
        let now = env.ledger().timestamp();
        if now > order.deadline {
            return Err(Error::DeadlinePassed);
        }
        if !(1..=math::MAX_QTY).contains(&qty) {
            return Err(Error::BadQuantity);
        }
        let Some(on_line) = order.lines.get(line) else {
            return Err(Error::NoSuchLine);
        };
        if on_line.claim_open {
            // The claim may be for this very load. Answer it instead, or it could count twice.
            return Err(Error::ClaimOpen);
        }
        let recorded = order
            .receipt_count
            .checked_sub(order.claim_count)
            .ok_or(Error::Inconsistent)?;
        if recorded >= MAX_RECEIPTS {
            return Err(Error::TooManyReceipts);
        }

        let number = order.receipt_count;
        order.receipt_count = number.checked_add(1).ok_or(Error::Overflow)?;
        order.open_receipts = order.open_receipts.checked_add(1).ok_or(Error::Overflow)?;
        save_receipt(
            &env,
            order_id,
            number,
            &Receipt {
                line,
                qty_claimed: 0,
                qty_counted: qty,
                qty_final: 0,
                evidence: evidence.clone(),
                recorded_at: now,
                disputed_at: 0,
                state: ReceiptState::Pending,
            },
        );
        save_order(&env, order_id, &order);
        ReceiptRecorded {
            order_id,
            receipt: number,
            line,
            qty,
            evidence,
        }
        .publish(&env);
        Ok(number)
    }

    /// The supplier says `qty` milli-units of `line` were delivered and nobody has counted them.
    /// Returns the claim's number (claims and receipts share one numbering).
    ///
    /// The receiver has one dispute window to answer with their own count. If they don't, the
    /// arbiter decides. Possible until one dispute window after the deadline, so goods that
    /// arrive on the last day can still be claimed. One open claim per line at a time.
    pub fn claim_delivery(
        env: Env,
        order_id: u64,
        line: u32,
        qty: i128,
        evidence: Option<BytesN<32>>,
    ) -> Result<u32, Error> {
        let mut order = load_order(&env, order_id)?;
        order.supplier.require_auth();
        if order.status != Status::Accepted {
            return Err(Error::WrongStatus);
        }
        let now = env.ledger().timestamp();
        if now > claims_until(&order)? {
            return Err(Error::DeadlinePassed);
        }
        if !(1..=math::MAX_QTY).contains(&qty) {
            return Err(Error::BadQuantity);
        }
        let Some(mut on_line) = order.lines.get(line) else {
            return Err(Error::NoSuchLine);
        };
        if on_line.claim_open {
            return Err(Error::ClaimOpen);
        }
        if order.claim_count >= MAX_CLAIMS {
            return Err(Error::TooManyClaims);
        }
        on_line.claim_open = true;
        order.lines.set(line, on_line);

        let number = order.receipt_count;
        order.receipt_count = number.checked_add(1).ok_or(Error::Overflow)?;
        order.claim_count = order.claim_count.checked_add(1).ok_or(Error::Overflow)?;
        order.open_receipts = order.open_receipts.checked_add(1).ok_or(Error::Overflow)?;
        save_receipt(
            &env,
            order_id,
            number,
            &Receipt {
                line,
                qty_claimed: qty,
                qty_counted: 0,
                qty_final: 0,
                evidence: evidence.clone(),
                recorded_at: now,
                disputed_at: 0,
                state: ReceiptState::Claimed,
            },
        );
        save_order(&env, order_id, &order);
        DeliveryClaimed {
            order_id,
            receipt: number,
            line,
            qty,
            evidence,
        }
        .publish(&env);
        Ok(number)
    }

    /// The receiver answers a claim with what they counted (zero if nothing arrived), strictly
    /// before the claim's window ends. From then on it is an ordinary count: the buyer or the
    /// supplier can dispute it, and otherwise it settles.
    pub fn answer_claim(env: Env, order_id: u64, receipt: u32, qty: i128) -> Result<(), Error> {
        let mut order = load_order(&env, order_id)?;
        order.receiver.require_auth();
        if order.status != Status::Accepted {
            return Err(Error::WrongStatus);
        }
        let mut r = load_receipt(&env, order_id, receipt)?;
        if r.state != ReceiptState::Claimed {
            return Err(Error::WrongReceiptState);
        }
        let now = env.ledger().timestamp();
        if now >= window_end(&order, &r)? {
            return Err(Error::ResponseWindowClosed);
        }
        if !(0..=math::MAX_QTY).contains(&qty) {
            return Err(Error::BadQuantity);
        }
        let mut on_line = order.lines.get(r.line).ok_or(Error::Inconsistent)?;
        on_line.claim_open = false;
        order.lines.set(r.line, on_line);
        r.state = ReceiptState::Pending;
        r.qty_counted = qty;
        r.recorded_at = now;
        save_receipt(&env, order_id, receipt, &r);
        save_order(&env, order_id, &order);
        ClaimAnswered {
            order_id,
            receipt,
            qty,
        }
        .publish(&env);
        Ok(())
    }

    /// The buyer or the supplier disagrees with a count (`by` says which, and signs): the supplier
    /// because it is too low, the buyer because it is too high. Only possible while the dispute
    /// window is open, that is strictly before `recorded_at + dispute_window`. The arbiter then
    /// decides.
    pub fn dispute(env: Env, order_id: u64, receipt: u32, by: Address) -> Result<(), Error> {
        let order = load_order(&env, order_id)?;
        if by != order.supplier && by != order.buyer {
            return Err(Error::NotAParty);
        }
        by.require_auth();
        if order.status != Status::Accepted {
            return Err(Error::WrongStatus);
        }
        let mut r = load_receipt(&env, order_id, receipt)?;
        if r.state != ReceiptState::Pending {
            return Err(Error::WrongReceiptState);
        }
        let now = env.ledger().timestamp();
        if now >= window_end(&order, &r)? {
            return Err(Error::DisputeWindowClosed);
        }
        r.state = ReceiptState::Disputed;
        r.disputed_at = now;
        save_receipt(&env, order_id, receipt, &r);
        ReceiptDisputed {
            order_id,
            receipt,
            by,
        }
        .publish(&env);
        Ok(())
    }

    /// Make a receipt final without anybody deciding anything, because the time to do so has
    /// passed. There are three cases:
    ///
    /// - nobody disputed the receiver's count in time: the count stands and is paid
    ///   (`now >= recorded_at + dispute_window`);
    /// - the count was disputed and the arbiter did not rule in time: the count stands and is
    ///   paid (`now >= disputed_at + ruling_window`);
    /// - the supplier claimed a delivery and neither the receiver nor the arbiter answered in
    ///   time: nothing counts (`now >= recorded_at + dispute_window + ruling_window`).
    ///
    /// Nobody has to sign: the chain has no timers, so a person (or a bot) must trigger it.
    pub fn settle_receipt(env: Env, order_id: u64, receipt: u32) -> Result<(), Error> {
        let mut order = load_order(&env, order_id)?;
        if order.status != Status::Accepted {
            return Err(Error::WrongStatus);
        }
        let mut r = load_receipt(&env, order_id, receipt)?;
        let now = env.ledger().timestamp();
        let was = r.state;
        match was {
            ReceiptState::Pending => {
                if now < window_end(&order, &r)? {
                    return Err(Error::DisputeWindowOpen);
                }
            }
            ReceiptState::Claimed => {
                if now < window_end(&order, &r)? {
                    return Err(Error::ResponseWindowOpen);
                }
                if now < ruling_end(&order, &r)? {
                    return Err(Error::RulingWindowOpen);
                }
            }
            ReceiptState::Disputed => {
                if now < ruling_end(&order, &r)? {
                    return Err(Error::RulingWindowOpen);
                }
            }
            ReceiptState::Settled => return Err(Error::WrongReceiptState),
        }
        // A claim nobody answered has no count, so it settles at zero.
        let qty_final = r.qty_counted;
        finalize(&env, order_id, &mut order, receipt, &mut r, qty_final)?;
        match was {
            ReceiptState::Claimed => ClaimLapsed { order_id, receipt }.publish(&env),
            ReceiptState::Disputed => RulingLapsed {
                order_id,
                receipt,
                qty_final,
            }
            .publish(&env),
            _ => ReceiptSettled {
                order_id,
                receipt,
                qty_final,
            }
            .publish(&env),
        }
        Ok(())
    }

    /// The arbiter decides a disputed count, or a claim the receiver did not answer, by setting
    /// the quantity that counts (zero is allowed). They have `ruling_window` seconds, starting
    /// when the dispute was raised or when the receiver's time to answer ended. The ruling is
    /// final. The arbiter sets a quantity, never an amount of money.
    pub fn rule(env: Env, order_id: u64, receipt: u32, qty_final: i128) -> Result<(), Error> {
        let mut order = load_order(&env, order_id)?;
        order.arbiter.require_auth();
        if order.status != Status::Accepted {
            return Err(Error::WrongStatus);
        }
        let mut r = load_receipt(&env, order_id, receipt)?;
        match r.state {
            ReceiptState::Disputed => {}
            ReceiptState::Claimed => {
                if env.ledger().timestamp() < window_end(&order, &r)? {
                    return Err(Error::ResponseWindowOpen);
                }
            }
            _ => return Err(Error::WrongReceiptState),
        }
        if env.ledger().timestamp() >= ruling_end(&order, &r)? {
            return Err(Error::RulingWindowClosed);
        }
        if !(0..=math::MAX_QTY).contains(&qty_final) {
            return Err(Error::BadQuantity);
        }
        let qty_counted = r.qty_counted;
        finalize(&env, order_id, &mut order, receipt, &mut r, qty_final)?;
        ReceiptRuled {
            order_id,
            receipt,
            qty_counted,
            qty_final,
        }
        .publish(&env);
        Ok(())
    }

    /// The buyer takes back whatever is still locked, once the deadline and the supplier's time
    /// to claim a delivery (one dispute window more) have both passed. Refused while any receipt
    /// or claim is not final, so nothing can be reclaimed from under a pending payment.
    pub fn reclaim(env: Env, order_id: u64) -> Result<(), Error> {
        let mut order = load_order(&env, order_id)?;
        order.buyer.require_auth();
        if order.status != Status::Accepted {
            return Err(Error::WrongStatus);
        }
        if env.ledger().timestamp() <= claims_until(&order)? {
            return Err(Error::DeadlineNotReached);
        }
        if order.open_receipts != 0 {
            return Err(Error::ReceiptsOpen);
        }
        let held = held(&order)?;
        order.refunded = order.refunded.checked_add(held).ok_or(Error::Overflow)?;
        order.status = Status::Closed;
        save_order(&env, order_id, &order);
        if held > 0 {
            pay(&env, &order.token, &order.buyer, held);
            Refunded {
                order_id,
                amount: held,
            }
            .publish(&env);
        }
        OrderClosed {
            order_id,
            paid: order.paid,
            refunded: order.refunded,
        }
        .publish(&env);
        Ok(())
    }

    /// Send the supplier any money that is theirs but could not be sent when it was earned.
    /// Returns the amount, zero if nothing was waiting. Nobody has to sign, because it can only
    /// go to the order's supplier. If they still cannot receive it, the call fails and the money
    /// keeps waiting.
    pub fn withdraw(env: Env, order_id: u64) -> Result<i128, Error> {
        let mut order = load_order(&env, order_id)?;
        let amount = order.unpaid;
        if amount == 0 {
            return Ok(0);
        }
        order.unpaid = 0;
        save_order(&env, order_id, &order);
        pay(&env, &order.token, &order.supplier, amount);
        Released {
            order_id,
            amount,
            paid_total: order.paid,
        }
        .publish(&env);
        Ok(amount)
    }

    /// The order as stored, with its running totals.
    pub fn get_order(env: Env, order_id: u64) -> Result<Order, Error> {
        load_order(&env, order_id)
    }

    /// One receipt of an order.
    pub fn get_receipt(env: Env, order_id: u64, receipt: u32) -> Result<Receipt, Error> {
        load_receipt(&env, order_id, receipt)
    }

    /// How many orders have been created so far.
    pub fn order_count(env: Env) -> u64 {
        let next: u64 = env.storage().instance().get(&DataKey::NextId).unwrap_or(1);
        next - 1
    }
}

/// Make a receipt final with `qty_final`, pay what is newly owed on its line, and close the order
/// if nothing is left to do. The caller publishes the receipt's own event.
fn finalize(
    env: &Env,
    order_id: u64,
    order: &mut Order,
    number: u32,
    receipt: &mut Receipt,
    qty_final: i128,
) -> Result<(), Error> {
    let was_claim = receipt.state == ReceiptState::Claimed;
    receipt.qty_final = qty_final;
    receipt.state = ReceiptState::Settled;
    order.open_receipts = order
        .open_receipts
        .checked_sub(1)
        .ok_or(Error::Inconsistent)?;

    let mut line = order.lines.get(receipt.line).ok_or(Error::Inconsistent)?;
    if was_claim {
        line.claim_open = false;
    }
    line.qty_settled = line
        .qty_settled
        .checked_add(qty_final)
        .ok_or(Error::Overflow)?;

    // Cumulative on the line: the value of everything that counts so far.
    let payable = math::payable(line.qty_settled, line.qty_ordered, line.unit_price)
        .ok_or(Error::Overflow)?;
    let newly = math::owed_now(payable, line.earned).ok_or(Error::Inconsistent)?;
    line.earned = payable;
    order.lines.set(receipt.line, line);
    order.earned = order.earned.checked_add(newly).ok_or(Error::Overflow)?;

    // Only what is earned beyond what the supplier already has (the advance) goes out now.
    let owed =
        math::owed_now(order.earned.max(order.paid), order.paid).ok_or(Error::Inconsistent)?;
    order.paid = order.paid.checked_add(owed).ok_or(Error::Overflow)?;

    // Never let the books drift: what is paid plus returned can never exceed what was locked.
    let accounted = order
        .paid
        .checked_add(order.refunded)
        .ok_or(Error::Overflow)?;
    if accounted > order.funded {
        return Err(Error::Inconsistent);
    }

    let closes = order.open_receipts == 0 && order.paid == order.funded;
    if closes {
        order.status = Status::Closed;
    }

    // A supplier who cannot receive the token right now (no trustline, or frozen by the issuer)
    // must not be able to stop the order from finishing: that would lock the buyer's share too.
    // So a payment that fails is set aside for them instead of failing the call.
    let sent = owed > 0
        && can_receive(env, &order.token, &order.supplier)
        && matches!(
            token::Client::new(env, &order.token).try_transfer(
                &env.current_contract_address(),
                &order.supplier,
                &owed,
            ),
            Ok(Ok(()))
        );
    if owed > 0 && !sent {
        order.unpaid = order.unpaid.checked_add(owed).ok_or(Error::Overflow)?;
    }
    save_receipt(env, order_id, number, receipt);
    save_order(env, order_id, order);

    if sent {
        Released {
            order_id,
            amount: owed,
            paid_total: order.paid,
        }
        .publish(env);
    } else if owed > 0 {
        PaymentWaiting {
            order_id,
            amount: owed,
        }
        .publish(env);
    }
    if closes {
        OrderClosed {
            order_id,
            paid: order.paid,
            refunded: order.refunded,
        }
        .publish(env);
    }
    Ok(())
}

/// What is still locked for this order: funded, less paid, less returned.
fn held(order: &Order) -> Result<i128, Error> {
    let gone = order
        .paid
        .checked_add(order.refunded)
        .ok_or(Error::Overflow)?;
    let held = order.funded.checked_sub(gone).ok_or(Error::Inconsistent)?;
    if held < 0 {
        return Err(Error::Inconsistent);
    }
    Ok(held)
}

/// The first moment the supplier can no longer dispute a receipt.
fn window_end(order: &Order, receipt: &Receipt) -> Result<u64, Error> {
    receipt
        .recorded_at
        .checked_add(order.dispute_window)
        .ok_or(Error::Overflow)
}

/// The first moment the arbiter can no longer rule: their time runs from the dispute, or for a
/// claim from the end of the receiver's time to answer.
fn ruling_end(order: &Order, receipt: &Receipt) -> Result<u64, Error> {
    let from = if receipt.state == ReceiptState::Claimed {
        window_end(order, receipt)?
    } else {
        receipt.disputed_at
    };
    from.checked_add(order.ruling_window).ok_or(Error::Overflow)
}

/// Whether a payment to `to` looks deliverable, asked with read-only calls before trying it.
///
/// Trying and catching the failure is not enough on the network. A Stellar asset debits the sender
/// before it finds that the receiver cannot be credited. Simulation does not count that rolled-back
/// write, execution does, and the transaction runs out of the write bytes it was given.
fn can_receive(env: &Env, token: &Address, to: &Address) -> bool {
    // Fails for an account with no trustline for the asset.
    if !matches!(token::Client::new(env, token).try_balance(to), Ok(Ok(_))) {
        return false;
    }
    // False for an address the issuer has frozen. A token without this function has no such state.
    !matches!(
        token::StellarAssetClient::new(env, token).try_authorized(to),
        Ok(Ok(false))
    )
}

/// The last moment the supplier can claim a delivery. The buyer can reclaim after it.
fn claims_until(order: &Order) -> Result<u64, Error> {
    order
        .deadline
        .checked_add(order.dispute_window)
        .ok_or(Error::Overflow)
}

/// Send tokens out of the contract. A zero amount is skipped.
fn pay(env: &Env, token: &Address, to: &Address, amount: i128) {
    if amount > 0 {
        token::Client::new(env, token).transfer(&env.current_contract_address(), to, &amount);
    }
}

fn load_order(env: &Env, order_id: u64) -> Result<Order, Error> {
    let key = DataKey::Order(order_id);
    let order = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(Error::NoSuchOrder)?;
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
    Ok(order)
}

fn save_order(env: &Env, order_id: u64, order: &Order) {
    let key = DataKey::Order(order_id);
    env.storage().persistent().set(&key, order);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn load_receipt(env: &Env, order_id: u64, number: u32) -> Result<Receipt, Error> {
    let key = DataKey::Receipt(order_id, number);
    let receipt = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(Error::NoSuchReceipt)?;
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
    Ok(receipt)
}

fn save_receipt(env: &Env, order_id: u64, number: u32, receipt: &Receipt) {
    let key = DataKey::Receipt(order_id, number);
    env.storage().persistent().set(&key, receipt);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
}
