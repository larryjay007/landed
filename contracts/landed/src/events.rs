//! Events the contract publishes, so anyone can follow an order without reading its storage.

use soroban_sdk::{contractevent, Address, BytesN};

#[contractevent]
pub struct OrderCreated {
    #[topic]
    pub order_id: u64,
    pub buyer: Address,
    pub supplier: Address,
    pub receiver: Address,
    pub arbiter: Address,
    pub token: Address,
    pub total: i128,
    pub advance: i128,
    pub deadline: u64,
}

#[contractevent]
pub struct OrderAccepted {
    #[topic]
    pub order_id: u64,
}

#[contractevent]
pub struct OrderCancelled {
    #[topic]
    pub order_id: u64,
    pub refunded: i128,
}

#[contractevent]
pub struct ReceiptRecorded {
    #[topic]
    pub order_id: u64,
    #[topic]
    pub receipt: u32,
    pub line: u32,
    pub qty: i128,
    pub evidence: Option<BytesN<32>>,
}

/// The supplier says goods were delivered that the receiver has not counted.
#[contractevent]
pub struct DeliveryClaimed {
    #[topic]
    pub order_id: u64,
    #[topic]
    pub receipt: u32,
    pub line: u32,
    pub qty: i128,
    pub evidence: Option<BytesN<32>>,
}

/// The receiver answered a claim with their own count.
#[contractevent]
pub struct ClaimAnswered {
    #[topic]
    pub order_id: u64,
    #[topic]
    pub receipt: u32,
    pub qty: i128,
}

/// Neither the receiver nor the arbiter answered a claim in time, so nothing counts for it.
#[contractevent]
pub struct ClaimLapsed {
    #[topic]
    pub order_id: u64,
    #[topic]
    pub receipt: u32,
}

#[contractevent]
pub struct ReceiptDisputed {
    #[topic]
    pub order_id: u64,
    #[topic]
    pub receipt: u32,
    /// The buyer or the supplier, whichever raised it.
    pub by: Address,
}

/// A receipt became final without a dispute, because the supplier's window ended.
#[contractevent]
pub struct ReceiptSettled {
    #[topic]
    pub order_id: u64,
    #[topic]
    pub receipt: u32,
    pub qty_final: i128,
}

/// The arbiter decided a disputed receipt.
#[contractevent]
pub struct ReceiptRuled {
    #[topic]
    pub order_id: u64,
    #[topic]
    pub receipt: u32,
    pub qty_counted: i128,
    pub qty_final: i128,
}

/// A disputed receipt became final at the receiver's count, because the arbiter did not rule
/// in time.
#[contractevent]
pub struct RulingLapsed {
    #[topic]
    pub order_id: u64,
    #[topic]
    pub receipt: u32,
    pub qty_final: i128,
}

/// Money paid to the supplier.
#[contractevent]
pub struct Released {
    #[topic]
    pub order_id: u64,
    pub amount: i128,
    pub paid_total: i128,
}

/// Money that is the supplier's but could not be sent to them yet. `withdraw` sends it.
#[contractevent]
pub struct PaymentWaiting {
    #[topic]
    pub order_id: u64,
    pub amount: i128,
}

/// Money returned to the buyer.
#[contractevent]
pub struct Refunded {
    #[topic]
    pub order_id: u64,
    pub amount: i128,
}

#[contractevent]
pub struct OrderClosed {
    #[topic]
    pub order_id: u64,
    pub paid: i128,
    pub refunded: i128,
}
