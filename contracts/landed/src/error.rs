use soroban_sdk::contracterror;

/// Everything that can make a call fail. A failed call changes nothing: the whole call is undone.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// No order has this id.
    NoSuchOrder = 1,
    /// The order has no receipt with this number.
    NoSuchReceipt = 2,
    /// The order has no line with this number.
    NoSuchLine = 3,
    /// Two roles that must be different people are the same address.
    BadRoles = 4,
    /// The order's lines are not acceptable (none, too many, or a bad label, quantity or price).
    BadLines = 5,
    /// The deadline is not in the future, or is more than a year away.
    BadDeadline = 6,
    /// The dispute window is shorter than a second or longer than 30 days.
    BadDisputeWindow = 7,
    /// A quantity is zero, negative or too large.
    BadQuantity = 8,
    /// The order is not in a state where this action is allowed.
    WrongStatus = 9,
    /// The deadline has passed, so this action is no longer allowed.
    DeadlinePassed = 10,
    /// The deadline has not passed yet, so the buyer cannot reclaim the rest.
    DeadlineNotReached = 11,
    /// The receipt is not in a state where this action is allowed.
    WrongReceiptState = 12,
    /// The supplier's time to dispute this receipt is over.
    DisputeWindowClosed = 13,
    /// The order already holds the most receipts it can.
    TooManyReceipts = 14,
    /// Some receipts are still waiting for the supplier's window or an arbiter's ruling.
    ReceiptsOpen = 15,
    /// A figure overflowed. The call is refused rather than wrapping around.
    Overflow = 16,
    /// The stored figures disagree with each other. This should never happen.
    Inconsistent = 17,
    /// The supplier can still dispute this receipt, so it cannot be settled yet.
    DisputeWindowOpen = 18,
    /// The accept-by time is not in the future, or is later than the deadline.
    BadAcceptBy = 19,
    /// The advance is more than half the order.
    BadAdvance = 20,
    /// The time the supplier had to accept the order has passed.
    AcceptByPassed = 21,
    /// The arbiter's time to rule is shorter than a second or longer than 30 days.
    BadRulingWindow = 22,
    /// The arbiter still has time to rule on this dispute, so it cannot be settled yet.
    RulingWindowOpen = 23,
    /// The arbiter's time to rule on this dispute is over; the receiver's count stands.
    RulingWindowClosed = 24,
    /// Only the order's buyer or its supplier can dispute a count.
    NotAParty = 25,
    /// This line has a delivery claim that has not been answered or decided yet.
    ClaimOpen = 26,
    /// The receiver still has time to answer this claim.
    ResponseWindowOpen = 27,
    /// The receiver's time to answer this claim is over; it is with the arbiter now.
    ResponseWindowClosed = 28,
    /// The supplier has already claimed the most deliveries an order can hold.
    TooManyClaims = 29,
}
