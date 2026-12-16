use soroban_sdk::{contracttype, Address, BytesN, String, Vec};

/// Most lines an order can have.
pub const MAX_LINES: u32 = 20;
/// Longest line label, in bytes.
pub const MAX_LABEL_BYTES: u32 = 64;
/// Most receipts the receiver can record on one order. Keeps an order's size bounded.
pub const MAX_RECEIPTS: u32 = 40;
/// Most deliveries the supplier can claim on one order. Counted separately from receipts, so
/// neither side can use up the other's room.
pub const MAX_CLAIMS: u32 = 10;
/// Shortest and longest time the supplier has to dispute a receipt, in seconds.
pub const MIN_DISPUTE_WINDOW: u64 = 1;
pub const MAX_DISPUTE_WINDOW: u64 = 30 * 24 * 60 * 60;
/// Shortest and longest time the arbiter has to rule on a dispute, in seconds.
pub const MIN_RULING_WINDOW: u64 = 1;
pub const MAX_RULING_WINDOW: u64 = 30 * 24 * 60 * 60;
/// Largest advance an order can offer, in basis points: half the order.
pub const MAX_ADVANCE_BPS: u32 = 5_000;
/// Furthest into the future a deadline can be, in seconds.
pub const MAX_DEADLINE_AHEAD: u64 = 365 * 24 * 60 * 60;

/// The terms the buyer offers with an order. The supplier agrees to them by accepting it.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Terms {
    /// Last moment (seconds) a receipt can be recorded; the buyer can reclaim the rest after it.
    pub deadline: u64,
    /// Last moment (seconds) the supplier can accept. Never later than the deadline, so a supplier
    /// cannot accept at the last minute, take the advance and have no time left to deliver.
    pub accept_by: u64,
    /// Seconds the supplier has to dispute a receipt.
    pub dispute_window: u64,
    /// Seconds the arbiter has to rule on a dispute, counted from when it was raised. If the
    /// arbiter says nothing in that time, the receiver's count stands.
    pub ruling_window: u64,
    /// Share of the order paid to the supplier when they accept, in basis points (3000 is 30%).
    pub advance_bps: u32,
}

/// One line as the buyer writes it when creating an order.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct LineSpec {
    /// What is being bought, for people to read ("Y12 rebar, 12 m lengths").
    pub label: String,
    /// Ordered quantity in milli-units (thousandths of a unit): 100 bags is `100_000`.
    pub qty_ordered: i128,
    /// Price per WHOLE unit, in the token's smallest units.
    pub unit_price: i128,
}

/// One line of a stored order, with its running figures.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Line {
    pub label: String,
    pub qty_ordered: i128,
    pub unit_price: i128,
    /// Milli-units counted and final so far (receipts that are no longer open).
    pub qty_settled: i128,
    /// What the supplier has earned on this line: the value of what counts so far.
    pub earned: i128,
    /// True while the supplier has a claim on this line that the receiver has not answered and
    /// the arbiter has not decided.
    pub claim_open: bool,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Status {
    /// Money is locked; waiting for the supplier to accept.
    Funded,
    /// The supplier accepted; receipts can be recorded.
    Accepted,
    /// Everything is paid or returned.
    Closed,
    /// The buyer cancelled before the supplier accepted and got everything back.
    Cancelled,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Order {
    pub buyer: Address,
    pub supplier: Address,
    /// Counts what arrives.
    pub receiver: Address,
    /// Decides disputed counts.
    pub arbiter: Address,
    pub token: Address,
    pub lines: Vec<Line>,
    /// Last moment (seconds) a receipt can be recorded; the buyer can reclaim the rest after it.
    pub deadline: u64,
    /// Last moment (seconds) the supplier can accept the order.
    pub accept_by: u64,
    /// Seconds the supplier has to dispute a receipt.
    pub dispute_window: u64,
    /// Seconds the arbiter has to rule on a dispute.
    pub ruling_window: u64,
    pub status: Status,
    /// Total locked when the order was created.
    pub funded: i128,
    /// Paid to the supplier when they accept. Deliveries pay it off before anything more goes out.
    pub advance: i128,
    /// Value of everything that counts so far, over all lines.
    pub earned: i128,
    /// Total that is the supplier's so far: once accepted, the larger of `advance` and `earned`.
    pub paid: i128,
    /// The part of `paid` that could not be sent because the supplier's address could not receive
    /// the token at the time. It waits here until `withdraw` sends it.
    pub unpaid: i128,
    /// Total returned to the buyer so far.
    pub refunded: i128,
    /// Receipts and claims so far. They share one numbering.
    pub receipt_count: u32,
    /// How many of those began as a claim by the supplier.
    pub claim_count: u32,
    /// Receipts and claims that are not final yet.
    pub open_receipts: u32,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ReceiptState {
    /// The supplier says goods were delivered; waiting for the receiver to answer with a count,
    /// and after that for the arbiter.
    Claimed,
    /// Counted by the receiver; either side can still dispute it until the window ends.
    Pending,
    /// The buyer or the supplier disputed it; waiting for the arbiter.
    Disputed,
    /// Final. The quantity counts towards payment.
    Settled,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Receipt {
    pub line: u32,
    /// What the supplier said was delivered, in milli-units. Zero if the receiver recorded it
    /// without being asked.
    pub qty_claimed: i128,
    /// What the receiver counted, in milli-units.
    pub qty_counted: i128,
    /// What finally counts: the counted quantity, or the arbiter's ruling. Zero until settled.
    pub qty_final: i128,
    /// Optional fingerprint (for example a photo's SHA-256). The file itself stays off-chain.
    pub evidence: Option<BytesN<32>>,
    pub recorded_at: u64,
    /// When the supplier disputed it. Zero if they never did.
    pub disputed_at: u64,
    pub state: ReceiptState,
}
