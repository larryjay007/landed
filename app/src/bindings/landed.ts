import { Buffer } from "buffer";
import { Address } from "@stellar/stellar-sdk";
import {
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  Result,
  Spec as ContractSpec,
} from "@stellar/stellar-sdk/contract";
import type {
  u32,
  i32,
  u64,
  i64,
  u128,
  i128,
  u256,
  i256,
  Option,
  Timepoint,
  Duration,
} from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";

if (typeof window !== "undefined") {
  //@ts-ignore Buffer exists
  window.Buffer = window.Buffer || Buffer;
}


export const networks = {
  testnet: {
    networkPassphrase: "Test SDF Network ; September 2015",
    contractId: "CDMQJGAXUVFXPZTZMAMCFC63FTYFSZ2SMHKXCA3ZWWX7KKFJOPOORYFP",
  }
} as const

/**
 * Everything that can make a call fail. A failed call changes nothing: the whole call is undone.
 */
export const Errors = {
  /**
   * No order has this id.
   */
  1: {message:"NoSuchOrder"},
  /**
   * The order has no receipt with this number.
   */
  2: {message:"NoSuchReceipt"},
  /**
   * The order has no line with this number.
   */
  3: {message:"NoSuchLine"},
  /**
   * Two roles that must be different people are the same address.
   */
  4: {message:"BadRoles"},
  /**
   * The order's lines are not acceptable (none, too many, or a bad label, quantity or price).
   */
  5: {message:"BadLines"},
  /**
   * The deadline is not in the future, or is more than a year away.
   */
  6: {message:"BadDeadline"},
  /**
   * The dispute window is shorter than a second or longer than 30 days.
   */
  7: {message:"BadDisputeWindow"},
  /**
   * A quantity is zero, negative or too large.
   */
  8: {message:"BadQuantity"},
  /**
   * The order is not in a state where this action is allowed.
   */
  9: {message:"WrongStatus"},
  /**
   * The deadline has passed, so this action is no longer allowed.
   */
  10: {message:"DeadlinePassed"},
  /**
   * The deadline has not passed yet, so the buyer cannot reclaim the rest.
   */
  11: {message:"DeadlineNotReached"},
  /**
   * The receipt is not in a state where this action is allowed.
   */
  12: {message:"WrongReceiptState"},
  /**
   * The supplier's time to dispute this receipt is over.
   */
  13: {message:"DisputeWindowClosed"},
  /**
   * The order already holds the most receipts it can.
   */
  14: {message:"TooManyReceipts"},
  /**
   * Some receipts are still waiting for the supplier's window or an arbiter's ruling.
   */
  15: {message:"ReceiptsOpen"},
  /**
   * A figure overflowed. The call is refused rather than wrapping around.
   */
  16: {message:"Overflow"},
  /**
   * The stored figures disagree with each other. This should never happen.
   */
  17: {message:"Inconsistent"},
  /**
   * The supplier can still dispute this receipt, so it cannot be settled yet.
   */
  18: {message:"DisputeWindowOpen"},
  /**
   * The accept-by time is not in the future, or is later than the deadline.
   */
  19: {message:"BadAcceptBy"},
  /**
   * The advance is more than half the order.
   */
  20: {message:"BadAdvance"},
  /**
   * The time the supplier had to accept the order has passed.
   */
  21: {message:"AcceptByPassed"},
  /**
   * The arbiter's time to rule is shorter than a second or longer than 30 days.
   */
  22: {message:"BadRulingWindow"},
  /**
   * The arbiter still has time to rule on this dispute, so it cannot be settled yet.
   */
  23: {message:"RulingWindowOpen"},
  /**
   * The arbiter's time to rule on this dispute is over; the receiver's count stands.
   */
  24: {message:"RulingWindowClosed"},
  /**
   * Only the order's buyer or its supplier can dispute a count.
   */
  25: {message:"NotAParty"},
  /**
   * This line has a delivery claim that has not been answered or decided yet.
   */
  26: {message:"ClaimOpen"},
  /**
   * The receiver still has time to answer this claim.
   */
  27: {message:"ResponseWindowOpen"},
  /**
   * The receiver's time to answer this claim is over; it is with the arbiter now.
   */
  28: {message:"ResponseWindowClosed"},
  /**
   * The supplier has already claimed the most deliveries an order can hold.
   */
  29: {message:"TooManyClaims"}
}


/**
 * One line of a stored order, with its running figures.
 */
export interface Line {
  /**
 * True while the supplier has a claim on this line that the receiver has not answered and
 * the arbiter has not decided.
 */
claim_open: boolean;
  /**
 * What the supplier has earned on this line: the value of what counts so far.
 */
earned: i128;
  label: string;
  qty_ordered: i128;
  /**
 * Milli-units counted and final so far (receipts that are no longer open).
 */
qty_settled: i128;
  unit_price: i128;
}


export interface Order {
  /**
 * Last moment (seconds) the supplier can accept the order.
 */
accept_by: u64;
  /**
 * Paid to the supplier when they accept. Deliveries pay it off before anything more goes out.
 */
advance: i128;
  /**
 * Decides disputed counts.
 */
arbiter: string;
  buyer: string;
  /**
 * How many of those began as a claim by the supplier.
 */
claim_count: u32;
  /**
 * Last moment (seconds) a receipt can be recorded; the buyer can reclaim the rest after it.
 */
deadline: u64;
  /**
 * Seconds the supplier has to dispute a receipt.
 */
dispute_window: u64;
  /**
 * Value of everything that counts so far, over all lines.
 */
earned: i128;
  /**
 * Total locked when the order was created.
 */
funded: i128;
  lines: Array<Line>;
  /**
 * Receipts and claims that are not final yet.
 */
open_receipts: u32;
  /**
 * Total that is the supplier's so far: once accepted, the larger of `advance` and `earned`.
 */
paid: i128;
  /**
 * Receipts and claims so far. They share one numbering.
 */
receipt_count: u32;
  /**
 * Counts what arrives.
 */
receiver: string;
  /**
 * Total returned to the buyer so far.
 */
refunded: i128;
  /**
 * Seconds the arbiter has to rule on a dispute.
 */
ruling_window: u64;
  status: Status;
  supplier: string;
  token: string;
  /**
 * The part of `paid` that could not be sent because the supplier's address could not receive
 * the token at the time. It waits here until `withdraw` sends it.
 */
unpaid: i128;
}


/**
 * The terms the buyer offers with an order. The supplier agrees to them by accepting it.
 */
export interface Terms {
  /**
 * Last moment (seconds) the supplier can accept. Never later than the deadline, so a supplier
 * cannot accept at the last minute, take the advance and have no time left to deliver.
 */
accept_by: u64;
  /**
 * Share of the order paid to the supplier when they accept, in basis points (3000 is 30%).
 */
advance_bps: u32;
  /**
 * Last moment (seconds) a receipt can be recorded; the buyer can reclaim the rest after it.
 */
deadline: u64;
  /**
 * Seconds the supplier has to dispute a receipt.
 */
dispute_window: u64;
  /**
 * Seconds the arbiter has to rule on a dispute, counted from when it was raised. If the
 * arbiter says nothing in that time, the receiver's count stands.
 */
ruling_window: u64;
}

export type Status = {tag: "Funded", values: void} | {tag: "Accepted", values: void} | {tag: "Closed", values: void} | {tag: "Cancelled", values: void};


export interface Receipt {
  /**
 * When the supplier disputed it. Zero if they never did.
 */
disputed_at: u64;
  /**
 * Optional fingerprint (for example a photo's SHA-256). The file itself stays off-chain.
 */
evidence: Option<Buffer>;
  line: u32;
  /**
 * What the supplier said was delivered, in milli-units. Zero if the receiver recorded it
 * without being asked.
 */
qty_claimed: i128;
  /**
 * What the receiver counted, in milli-units.
 */
qty_counted: i128;
  /**
 * What finally counts: the counted quantity, or the arbiter's ruling. Zero until settled.
 */
qty_final: i128;
  recorded_at: u64;
  state: ReceiptState;
}


/**
 * One line as the buyer writes it when creating an order.
 */
export interface LineSpec {
  /**
 * What is being bought, for people to read ("Y12 rebar, 12 m lengths").
 */
label: string;
  /**
 * Ordered quantity in milli-units (thousandths of a unit): 100 bags is `100_000`.
 */
qty_ordered: i128;
  /**
 * Price per WHOLE unit, in the token's smallest units.
 */
unit_price: i128;
}

export type ReceiptState = {tag: "Claimed", values: void} | {tag: "Pending", values: void} | {tag: "Disputed", values: void} | {tag: "Settled", values: void};
















export interface Client {
  /**
   * Construct and simulate a rule transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The arbiter decides a disputed count, or a claim the receiver did not answer, by setting
   * the quantity that counts (zero is allowed). They have `ruling_window` seconds, starting
   * when the dispute was raised or when the receiver's time to answer ended. The ruling is
   * final. The arbiter sets a quantity, never an amount of money.
   */
  rule: ({order_id, receipt, qty_final}: {order_id: u64, receipt: u32, qty_final: i128}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a accept transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The supplier agrees to the order and its terms, and is paid the advance if there is one.
   * Receipts can be recorded from now on. Only possible up to the order's `accept_by` time.
   */
  accept: ({order_id}: {order_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a cancel transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The buyer takes everything back, as long as the supplier has not accepted yet.
   */
  cancel: ({order_id}: {order_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a dispute transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The buyer or the supplier disagrees with a count (`by` says which, and signs): the supplier
   * because it is too low, the buyer because it is too high. Only possible while the dispute
   * window is open, that is strictly before `recorded_at + dispute_window`. The arbiter then
   * decides.
   */
  dispute: ({order_id, receipt, by}: {order_id: u64, receipt: u32, by: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a reclaim transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The buyer takes back whatever is still locked, once the deadline and the supplier's time
   * to claim a delivery (one dispute window more) have both passed. Refused while any receipt
   * or claim is not final, so nothing can be reclaimed from under a pending payment.
   */
  reclaim: ({order_id}: {order_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a version transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The contract's version, so a tool can tell which build it is talking to.
   */
  version: (options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a withdraw transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Send the supplier any money that is theirs but could not be sent when it was earned.
   * Returns the amount, zero if nothing was waiting. Nobody has to sign, because it can only
   * go to the order's supplier. If they still cannot receive it, the call fails and the money
   * keeps waiting.
   */
  withdraw: ({order_id}: {order_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a get_order transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The order as stored, with its running totals.
   */
  get_order: ({order_id}: {order_id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Order>>>

  /**
   * Construct and simulate a get_receipt transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * One receipt of an order.
   */
  get_receipt: ({order_id, receipt}: {order_id: u64, receipt: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Receipt>>>

  /**
   * Construct and simulate a order_count transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * How many orders have been created so far.
   */
  order_count: (options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a answer_claim transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The receiver answers a claim with what they counted (zero if nothing arrived), strictly
   * before the claim's window ends. From then on it is an ordinary count: the buyer or the
   * supplier can dispute it, and otherwise it settles.
   */
  answer_claim: ({order_id, receipt, qty}: {order_id: u64, receipt: u32, qty: i128}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a create_order transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Create an order and lock its full value. Returns the order's id (1, 2, 3, ...).
   * 
   * The buyer signs; the tokens move from the buyer to this contract in the same call, so an
   * order cannot exist unfunded. The order then waits for the supplier to accept.
   */
  create_order: ({buyer, supplier, receiver, arbiter, token, lines, terms}: {buyer: string, supplier: string, receiver: string, arbiter: string, token: string, lines: Array<LineSpec>, terms: Terms}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u64>>>

  /**
   * Construct and simulate a claim_delivery transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The supplier says `qty` milli-units of `line` were delivered and nobody has counted them.
   * Returns the claim's number (claims and receipts share one numbering).
   * 
   * The receiver has one dispute window to answer with their own count. If they don't, the
   * arbiter decides. Possible until one dispute window after the deadline, so goods that
   * arrive on the last day can still be claimed. One open claim per line at a time.
   */
  claim_delivery: ({order_id, line, qty, evidence}: {order_id: u64, line: u32, qty: i128, evidence: Option<Buffer>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u32>>>

  /**
   * Construct and simulate a record_receipt transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The receiver records that `qty` milli-units of `line` arrived. Returns the receipt's number
   * (0, 1, 2, ... within the order).
   * 
   * `evidence` is an optional 32-byte fingerprint (for example the SHA-256 of a photo). The
   * contract only stores it; the file itself stays off-chain.
   */
  record_receipt: ({order_id, line, qty, evidence}: {order_id: u64, line: u32, qty: i128, evidence: Option<Buffer>}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u32>>>

  /**
   * Construct and simulate a settle_receipt transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Make a receipt final without anybody deciding anything, because the time to do so has
   * passed. There are three cases:
   * 
   * - nobody disputed the receiver's count in time: the count stands and is paid
   * (`now >= recorded_at + dispute_window`);
   * - the count was disputed and the arbiter did not rule in time: the count stands and is
   * paid (`now >= disputed_at + ruling_window`);
   * - the supplier claimed a delivery and neither the receiver nor the arbiter answered in
   * time: nothing counts (`now >= recorded_at + dispute_window + ruling_window`).
   * 
   * Nobody has to sign: the chain has no timers, so a person (or a bot) must trigger it.
   */
  settle_receipt: ({order_id, receipt}: {order_id: u64, receipt: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions &
      Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
      }
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy(null, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAAAAAAAUVUaGUgYXJiaXRlciBkZWNpZGVzIGEgZGlzcHV0ZWQgY291bnQsIG9yIGEgY2xhaW0gdGhlIHJlY2VpdmVyIGRpZCBub3QgYW5zd2VyLCBieSBzZXR0aW5nCnRoZSBxdWFudGl0eSB0aGF0IGNvdW50cyAoemVybyBpcyBhbGxvd2VkKS4gVGhleSBoYXZlIGBydWxpbmdfd2luZG93YCBzZWNvbmRzLCBzdGFydGluZwp3aGVuIHRoZSBkaXNwdXRlIHdhcyByYWlzZWQgb3Igd2hlbiB0aGUgcmVjZWl2ZXIncyB0aW1lIHRvIGFuc3dlciBlbmRlZC4gVGhlIHJ1bGluZyBpcwpmaW5hbC4gVGhlIGFyYml0ZXIgc2V0cyBhIHF1YW50aXR5LCBuZXZlciBhbiBhbW91bnQgb2YgbW9uZXkuAAAAAAAABHJ1bGUAAAADAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAAAAAAAB3JlY2VpcHQAAAAABAAAAAAAAAAJcXR5X2ZpbmFsAAAAAAAACwAAAAEAAAPpAAAAAgAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAALBUaGUgc3VwcGxpZXIgYWdyZWVzIHRvIHRoZSBvcmRlciBhbmQgaXRzIHRlcm1zLCBhbmQgaXMgcGFpZCB0aGUgYWR2YW5jZSBpZiB0aGVyZSBpcyBvbmUuClJlY2VpcHRzIGNhbiBiZSByZWNvcmRlZCBmcm9tIG5vdyBvbi4gT25seSBwb3NzaWJsZSB1cCB0byB0aGUgb3JkZXIncyBgYWNjZXB0X2J5YCB0aW1lLgAAAAZhY2NlcHQAAAAAAAEAAAAAAAAACG9yZGVyX2lkAAAABgAAAAEAAAPpAAAAAgAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAE5UaGUgYnV5ZXIgdGFrZXMgZXZlcnl0aGluZyBiYWNrLCBhcyBsb25nIGFzIHRoZSBzdXBwbGllciBoYXMgbm90IGFjY2VwdGVkIHlldC4AAAAAAAZjYW5jZWwAAAAAAAEAAAAAAAAACG9yZGVyX2lkAAAABgAAAAEAAAPpAAAAAgAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAARZUaGUgYnV5ZXIgb3IgdGhlIHN1cHBsaWVyIGRpc2FncmVlcyB3aXRoIGEgY291bnQgKGBieWAgc2F5cyB3aGljaCwgYW5kIHNpZ25zKTogdGhlIHN1cHBsaWVyCmJlY2F1c2UgaXQgaXMgdG9vIGxvdywgdGhlIGJ1eWVyIGJlY2F1c2UgaXQgaXMgdG9vIGhpZ2guIE9ubHkgcG9zc2libGUgd2hpbGUgdGhlIGRpc3B1dGUKd2luZG93IGlzIG9wZW4sIHRoYXQgaXMgc3RyaWN0bHkgYmVmb3JlIGByZWNvcmRlZF9hdCArIGRpc3B1dGVfd2luZG93YC4gVGhlIGFyYml0ZXIgdGhlbgpkZWNpZGVzLgAAAAAAB2Rpc3B1dGUAAAAAAwAAAAAAAAAIb3JkZXJfaWQAAAAGAAAAAAAAAAdyZWNlaXB0AAAAAAQAAAAAAAAAAmJ5AAAAAAATAAAAAQAAA+kAAAACAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAQNUaGUgYnV5ZXIgdGFrZXMgYmFjayB3aGF0ZXZlciBpcyBzdGlsbCBsb2NrZWQsIG9uY2UgdGhlIGRlYWRsaW5lIGFuZCB0aGUgc3VwcGxpZXIncyB0aW1lCnRvIGNsYWltIGEgZGVsaXZlcnkgKG9uZSBkaXNwdXRlIHdpbmRvdyBtb3JlKSBoYXZlIGJvdGggcGFzc2VkLiBSZWZ1c2VkIHdoaWxlIGFueSByZWNlaXB0Cm9yIGNsYWltIGlzIG5vdCBmaW5hbCwgc28gbm90aGluZyBjYW4gYmUgcmVjbGFpbWVkIGZyb20gdW5kZXIgYSBwZW5kaW5nIHBheW1lbnQuAAAAAAdyZWNsYWltAAAAAAEAAAAAAAAACG9yZGVyX2lkAAAABgAAAAEAAAPpAAAAAgAAB9AAAAAFRXJyb3IAAAA=",
        "AAAAAAAAAEhUaGUgY29udHJhY3QncyB2ZXJzaW9uLCBzbyBhIHRvb2wgY2FuIHRlbGwgd2hpY2ggYnVpbGQgaXQgaXMgdGFsa2luZyB0by4AAAAHdmVyc2lvbgAAAAAAAAAAAQAAAAQ=",
        "AAAAAAAAARZTZW5kIHRoZSBzdXBwbGllciBhbnkgbW9uZXkgdGhhdCBpcyB0aGVpcnMgYnV0IGNvdWxkIG5vdCBiZSBzZW50IHdoZW4gaXQgd2FzIGVhcm5lZC4KUmV0dXJucyB0aGUgYW1vdW50LCB6ZXJvIGlmIG5vdGhpbmcgd2FzIHdhaXRpbmcuIE5vYm9keSBoYXMgdG8gc2lnbiwgYmVjYXVzZSBpdCBjYW4gb25seQpnbyB0byB0aGUgb3JkZXIncyBzdXBwbGllci4gSWYgdGhleSBzdGlsbCBjYW5ub3QgcmVjZWl2ZSBpdCwgdGhlIGNhbGwgZmFpbHMgYW5kIHRoZSBtb25leQprZWVwcyB3YWl0aW5nLgAAAAAACHdpdGhkcmF3AAAAAQAAAAAAAAAIb3JkZXJfaWQAAAAGAAAAAQAAA+kAAAALAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAC1UaGUgb3JkZXIgYXMgc3RvcmVkLCB3aXRoIGl0cyBydW5uaW5nIHRvdGFscy4AAAAAAAAJZ2V0X29yZGVyAAAAAAAAAQAAAAAAAAAIb3JkZXJfaWQAAAAGAAAAAQAAA+kAAAfQAAAABU9yZGVyAAAAAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAABhPbmUgcmVjZWlwdCBvZiBhbiBvcmRlci4AAAALZ2V0X3JlY2VpcHQAAAAAAgAAAAAAAAAIb3JkZXJfaWQAAAAGAAAAAAAAAAdyZWNlaXB0AAAAAAQAAAABAAAD6QAAB9AAAAAHUmVjZWlwdAAAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAClIb3cgbWFueSBvcmRlcnMgaGF2ZSBiZWVuIGNyZWF0ZWQgc28gZmFyLgAAAAAAAAtvcmRlcl9jb3VudAAAAAAAAAAAAQAAAAY=",
        "AAAAAAAAAOFUaGUgcmVjZWl2ZXIgYW5zd2VycyBhIGNsYWltIHdpdGggd2hhdCB0aGV5IGNvdW50ZWQgKHplcm8gaWYgbm90aGluZyBhcnJpdmVkKSwgc3RyaWN0bHkKYmVmb3JlIHRoZSBjbGFpbSdzIHdpbmRvdyBlbmRzLiBGcm9tIHRoZW4gb24gaXQgaXMgYW4gb3JkaW5hcnkgY291bnQ6IHRoZSBidXllciBvciB0aGUKc3VwcGxpZXIgY2FuIGRpc3B1dGUgaXQsIGFuZCBvdGhlcndpc2UgaXQgc2V0dGxlcy4AAAAAAAAMYW5zd2VyX2NsYWltAAAAAwAAAAAAAAAIb3JkZXJfaWQAAAAGAAAAAAAAAAdyZWNlaXB0AAAAAAQAAAAAAAAAA3F0eQAAAAALAAAAAQAAA+kAAAACAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAPdDcmVhdGUgYW4gb3JkZXIgYW5kIGxvY2sgaXRzIGZ1bGwgdmFsdWUuIFJldHVybnMgdGhlIG9yZGVyJ3MgaWQgKDEsIDIsIDMsIC4uLikuCgpUaGUgYnV5ZXIgc2lnbnM7IHRoZSB0b2tlbnMgbW92ZSBmcm9tIHRoZSBidXllciB0byB0aGlzIGNvbnRyYWN0IGluIHRoZSBzYW1lIGNhbGwsIHNvIGFuCm9yZGVyIGNhbm5vdCBleGlzdCB1bmZ1bmRlZC4gVGhlIG9yZGVyIHRoZW4gd2FpdHMgZm9yIHRoZSBzdXBwbGllciB0byBhY2NlcHQuAAAAAAxjcmVhdGVfb3JkZXIAAAAHAAAAAAAAAAVidXllcgAAAAAAABMAAAAAAAAACHN1cHBsaWVyAAAAEwAAAAAAAAAIcmVjZWl2ZXIAAAATAAAAAAAAAAdhcmJpdGVyAAAAABMAAAAAAAAABXRva2VuAAAAAAAAEwAAAAAAAAAFbGluZXMAAAAAAAPqAAAH0AAAAAhMaW5lU3BlYwAAAAAAAAAFdGVybXMAAAAAAAfQAAAABVRlcm1zAAAAAAAAAQAAA+kAAAAGAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAZxUaGUgc3VwcGxpZXIgc2F5cyBgcXR5YCBtaWxsaS11bml0cyBvZiBgbGluZWAgd2VyZSBkZWxpdmVyZWQgYW5kIG5vYm9keSBoYXMgY291bnRlZCB0aGVtLgpSZXR1cm5zIHRoZSBjbGFpbSdzIG51bWJlciAoY2xhaW1zIGFuZCByZWNlaXB0cyBzaGFyZSBvbmUgbnVtYmVyaW5nKS4KClRoZSByZWNlaXZlciBoYXMgb25lIGRpc3B1dGUgd2luZG93IHRvIGFuc3dlciB3aXRoIHRoZWlyIG93biBjb3VudC4gSWYgdGhleSBkb24ndCwgdGhlCmFyYml0ZXIgZGVjaWRlcy4gUG9zc2libGUgdW50aWwgb25lIGRpc3B1dGUgd2luZG93IGFmdGVyIHRoZSBkZWFkbGluZSwgc28gZ29vZHMgdGhhdAphcnJpdmUgb24gdGhlIGxhc3QgZGF5IGNhbiBzdGlsbCBiZSBjbGFpbWVkLiBPbmUgb3BlbiBjbGFpbSBwZXIgbGluZSBhdCBhIHRpbWUuAAAADmNsYWltX2RlbGl2ZXJ5AAAAAAAEAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAAAAAAABGxpbmUAAAAEAAAAAAAAAANxdHkAAAAACwAAAAAAAAAIZXZpZGVuY2UAAAPoAAAD7gAAACAAAAABAAAD6QAAAAQAAAfQAAAABUVycm9yAAAA",
        "AAAAAAAAAQ9UaGUgcmVjZWl2ZXIgcmVjb3JkcyB0aGF0IGBxdHlgIG1pbGxpLXVuaXRzIG9mIGBsaW5lYCBhcnJpdmVkLiBSZXR1cm5zIHRoZSByZWNlaXB0J3MgbnVtYmVyCigwLCAxLCAyLCAuLi4gd2l0aGluIHRoZSBvcmRlcikuCgpgZXZpZGVuY2VgIGlzIGFuIG9wdGlvbmFsIDMyLWJ5dGUgZmluZ2VycHJpbnQgKGZvciBleGFtcGxlIHRoZSBTSEEtMjU2IG9mIGEgcGhvdG8pLiBUaGUKY29udHJhY3Qgb25seSBzdG9yZXMgaXQ7IHRoZSBmaWxlIGl0c2VsZiBzdGF5cyBvZmYtY2hhaW4uAAAAAA5yZWNvcmRfcmVjZWlwdAAAAAAABAAAAAAAAAAIb3JkZXJfaWQAAAAGAAAAAAAAAARsaW5lAAAABAAAAAAAAAADcXR5AAAAAAsAAAAAAAAACGV2aWRlbmNlAAAD6AAAA+4AAAAgAAAAAQAAA+kAAAAEAAAH0AAAAAVFcnJvcgAAAA==",
        "AAAAAAAAAmpNYWtlIGEgcmVjZWlwdCBmaW5hbCB3aXRob3V0IGFueWJvZHkgZGVjaWRpbmcgYW55dGhpbmcsIGJlY2F1c2UgdGhlIHRpbWUgdG8gZG8gc28gaGFzCnBhc3NlZC4gVGhlcmUgYXJlIHRocmVlIGNhc2VzOgoKLSBub2JvZHkgZGlzcHV0ZWQgdGhlIHJlY2VpdmVyJ3MgY291bnQgaW4gdGltZTogdGhlIGNvdW50IHN0YW5kcyBhbmQgaXMgcGFpZAooYG5vdyA+PSByZWNvcmRlZF9hdCArIGRpc3B1dGVfd2luZG93YCk7Ci0gdGhlIGNvdW50IHdhcyBkaXNwdXRlZCBhbmQgdGhlIGFyYml0ZXIgZGlkIG5vdCBydWxlIGluIHRpbWU6IHRoZSBjb3VudCBzdGFuZHMgYW5kIGlzCnBhaWQgKGBub3cgPj0gZGlzcHV0ZWRfYXQgKyBydWxpbmdfd2luZG93YCk7Ci0gdGhlIHN1cHBsaWVyIGNsYWltZWQgYSBkZWxpdmVyeSBhbmQgbmVpdGhlciB0aGUgcmVjZWl2ZXIgbm9yIHRoZSBhcmJpdGVyIGFuc3dlcmVkIGluCnRpbWU6IG5vdGhpbmcgY291bnRzIChgbm93ID49IHJlY29yZGVkX2F0ICsgZGlzcHV0ZV93aW5kb3cgKyBydWxpbmdfd2luZG93YCkuCgpOb2JvZHkgaGFzIHRvIHNpZ246IHRoZSBjaGFpbiBoYXMgbm8gdGltZXJzLCBzbyBhIHBlcnNvbiAob3IgYSBib3QpIG11c3QgdHJpZ2dlciBpdC4AAAAAAA5zZXR0bGVfcmVjZWlwdAAAAAAAAgAAAAAAAAAIb3JkZXJfaWQAAAAGAAAAAAAAAAdyZWNlaXB0AAAAAAQAAAABAAAD6QAAAAIAAAfQAAAABUVycm9yAAAA",
        "AAAABAAAAF5FdmVyeXRoaW5nIHRoYXQgY2FuIG1ha2UgYSBjYWxsIGZhaWwuIEEgZmFpbGVkIGNhbGwgY2hhbmdlcyBub3RoaW5nOiB0aGUgd2hvbGUgY2FsbCBpcyB1bmRvbmUuAAAAAAAAAAAABUVycm9yAAAAAAAAHQAAABVObyBvcmRlciBoYXMgdGhpcyBpZC4AAAAAAAALTm9TdWNoT3JkZXIAAAAAAQAAACpUaGUgb3JkZXIgaGFzIG5vIHJlY2VpcHQgd2l0aCB0aGlzIG51bWJlci4AAAAAAA1Ob1N1Y2hSZWNlaXB0AAAAAAAAAgAAACdUaGUgb3JkZXIgaGFzIG5vIGxpbmUgd2l0aCB0aGlzIG51bWJlci4AAAAACk5vU3VjaExpbmUAAAAAAAMAAAA9VHdvIHJvbGVzIHRoYXQgbXVzdCBiZSBkaWZmZXJlbnQgcGVvcGxlIGFyZSB0aGUgc2FtZSBhZGRyZXNzLgAAAAAAAAhCYWRSb2xlcwAAAAQAAABZVGhlIG9yZGVyJ3MgbGluZXMgYXJlIG5vdCBhY2NlcHRhYmxlIChub25lLCB0b28gbWFueSwgb3IgYSBiYWQgbGFiZWwsIHF1YW50aXR5IG9yIHByaWNlKS4AAAAAAAAIQmFkTGluZXMAAAAFAAAAP1RoZSBkZWFkbGluZSBpcyBub3QgaW4gdGhlIGZ1dHVyZSwgb3IgaXMgbW9yZSB0aGFuIGEgeWVhciBhd2F5LgAAAAALQmFkRGVhZGxpbmUAAAAABgAAAENUaGUgZGlzcHV0ZSB3aW5kb3cgaXMgc2hvcnRlciB0aGFuIGEgc2Vjb25kIG9yIGxvbmdlciB0aGFuIDMwIGRheXMuAAAAABBCYWREaXNwdXRlV2luZG93AAAABwAAACpBIHF1YW50aXR5IGlzIHplcm8sIG5lZ2F0aXZlIG9yIHRvbyBsYXJnZS4AAAAAAAtCYWRRdWFudGl0eQAAAAAIAAAAOVRoZSBvcmRlciBpcyBub3QgaW4gYSBzdGF0ZSB3aGVyZSB0aGlzIGFjdGlvbiBpcyBhbGxvd2VkLgAAAAAAAAtXcm9uZ1N0YXR1cwAAAAAJAAAAPVRoZSBkZWFkbGluZSBoYXMgcGFzc2VkLCBzbyB0aGlzIGFjdGlvbiBpcyBubyBsb25nZXIgYWxsb3dlZC4AAAAAAAAORGVhZGxpbmVQYXNzZWQAAAAAAAoAAABGVGhlIGRlYWRsaW5lIGhhcyBub3QgcGFzc2VkIHlldCwgc28gdGhlIGJ1eWVyIGNhbm5vdCByZWNsYWltIHRoZSByZXN0LgAAAAAAEkRlYWRsaW5lTm90UmVhY2hlZAAAAAAACwAAADtUaGUgcmVjZWlwdCBpcyBub3QgaW4gYSBzdGF0ZSB3aGVyZSB0aGlzIGFjdGlvbiBpcyBhbGxvd2VkLgAAAAARV3JvbmdSZWNlaXB0U3RhdGUAAAAAAAAMAAAANFRoZSBzdXBwbGllcidzIHRpbWUgdG8gZGlzcHV0ZSB0aGlzIHJlY2VpcHQgaXMgb3Zlci4AAAATRGlzcHV0ZVdpbmRvd0Nsb3NlZAAAAAANAAAAMVRoZSBvcmRlciBhbHJlYWR5IGhvbGRzIHRoZSBtb3N0IHJlY2VpcHRzIGl0IGNhbi4AAAAAAAAPVG9vTWFueVJlY2VpcHRzAAAAAA4AAABRU29tZSByZWNlaXB0cyBhcmUgc3RpbGwgd2FpdGluZyBmb3IgdGhlIHN1cHBsaWVyJ3Mgd2luZG93IG9yIGFuIGFyYml0ZXIncyBydWxpbmcuAAAAAAAADFJlY2VpcHRzT3BlbgAAAA8AAABFQSBmaWd1cmUgb3ZlcmZsb3dlZC4gVGhlIGNhbGwgaXMgcmVmdXNlZCByYXRoZXIgdGhhbiB3cmFwcGluZyBhcm91bmQuAAAAAAAACE92ZXJmbG93AAAAEAAAAEZUaGUgc3RvcmVkIGZpZ3VyZXMgZGlzYWdyZWUgd2l0aCBlYWNoIG90aGVyLiBUaGlzIHNob3VsZCBuZXZlciBoYXBwZW4uAAAAAAAMSW5jb25zaXN0ZW50AAAAEQAAAElUaGUgc3VwcGxpZXIgY2FuIHN0aWxsIGRpc3B1dGUgdGhpcyByZWNlaXB0LCBzbyBpdCBjYW5ub3QgYmUgc2V0dGxlZCB5ZXQuAAAAAAAAEURpc3B1dGVXaW5kb3dPcGVuAAAAAAAAEgAAAEdUaGUgYWNjZXB0LWJ5IHRpbWUgaXMgbm90IGluIHRoZSBmdXR1cmUsIG9yIGlzIGxhdGVyIHRoYW4gdGhlIGRlYWRsaW5lLgAAAAALQmFkQWNjZXB0QnkAAAAAEwAAAChUaGUgYWR2YW5jZSBpcyBtb3JlIHRoYW4gaGFsZiB0aGUgb3JkZXIuAAAACkJhZEFkdmFuY2UAAAAAABQAAAA5VGhlIHRpbWUgdGhlIHN1cHBsaWVyIGhhZCB0byBhY2NlcHQgdGhlIG9yZGVyIGhhcyBwYXNzZWQuAAAAAAAADkFjY2VwdEJ5UGFzc2VkAAAAAAAVAAAAS1RoZSBhcmJpdGVyJ3MgdGltZSB0byBydWxlIGlzIHNob3J0ZXIgdGhhbiBhIHNlY29uZCBvciBsb25nZXIgdGhhbiAzMCBkYXlzLgAAAAAPQmFkUnVsaW5nV2luZG93AAAAABYAAABQVGhlIGFyYml0ZXIgc3RpbGwgaGFzIHRpbWUgdG8gcnVsZSBvbiB0aGlzIGRpc3B1dGUsIHNvIGl0IGNhbm5vdCBiZSBzZXR0bGVkIHlldC4AAAAQUnVsaW5nV2luZG93T3BlbgAAABcAAABQVGhlIGFyYml0ZXIncyB0aW1lIHRvIHJ1bGUgb24gdGhpcyBkaXNwdXRlIGlzIG92ZXI7IHRoZSByZWNlaXZlcidzIGNvdW50IHN0YW5kcy4AAAASUnVsaW5nV2luZG93Q2xvc2VkAAAAAAAYAAAAO09ubHkgdGhlIG9yZGVyJ3MgYnV5ZXIgb3IgaXRzIHN1cHBsaWVyIGNhbiBkaXNwdXRlIGEgY291bnQuAAAAAAlOb3RBUGFydHkAAAAAAAAZAAAASVRoaXMgbGluZSBoYXMgYSBkZWxpdmVyeSBjbGFpbSB0aGF0IGhhcyBub3QgYmVlbiBhbnN3ZXJlZCBvciBkZWNpZGVkIHlldC4AAAAAAAAJQ2xhaW1PcGVuAAAAAAAAGgAAADFUaGUgcmVjZWl2ZXIgc3RpbGwgaGFzIHRpbWUgdG8gYW5zd2VyIHRoaXMgY2xhaW0uAAAAAAAAElJlc3BvbnNlV2luZG93T3BlbgAAAAAAGwAAAE1UaGUgcmVjZWl2ZXIncyB0aW1lIHRvIGFuc3dlciB0aGlzIGNsYWltIGlzIG92ZXI7IGl0IGlzIHdpdGggdGhlIGFyYml0ZXIgbm93LgAAAAAAABRSZXNwb25zZVdpbmRvd0Nsb3NlZAAAABwAAABHVGhlIHN1cHBsaWVyIGhhcyBhbHJlYWR5IGNsYWltZWQgdGhlIG1vc3QgZGVsaXZlcmllcyBhbiBvcmRlciBjYW4gaG9sZC4AAAAADVRvb01hbnlDbGFpbXMAAAAAAAAd",
        "AAAAAQAAADVPbmUgbGluZSBvZiBhIHN0b3JlZCBvcmRlciwgd2l0aCBpdHMgcnVubmluZyBmaWd1cmVzLgAAAAAAAAAAAAAETGluZQAAAAYAAAB0VHJ1ZSB3aGlsZSB0aGUgc3VwcGxpZXIgaGFzIGEgY2xhaW0gb24gdGhpcyBsaW5lIHRoYXQgdGhlIHJlY2VpdmVyIGhhcyBub3QgYW5zd2VyZWQgYW5kCnRoZSBhcmJpdGVyIGhhcyBub3QgZGVjaWRlZC4AAAAKY2xhaW1fb3BlbgAAAAAAAQAAAEtXaGF0IHRoZSBzdXBwbGllciBoYXMgZWFybmVkIG9uIHRoaXMgbGluZTogdGhlIHZhbHVlIG9mIHdoYXQgY291bnRzIHNvIGZhci4AAAAABmVhcm5lZAAAAAAACwAAAAAAAAAFbGFiZWwAAAAAAAAQAAAAAAAAAAtxdHlfb3JkZXJlZAAAAAALAAAASE1pbGxpLXVuaXRzIGNvdW50ZWQgYW5kIGZpbmFsIHNvIGZhciAocmVjZWlwdHMgdGhhdCBhcmUgbm8gbG9uZ2VyIG9wZW4pLgAAAAtxdHlfc2V0dGxlZAAAAAALAAAAAAAAAAp1bml0X3ByaWNlAAAAAAAL",
        "AAAAAQAAAAAAAAAAAAAABU9yZGVyAAAAAAAAFAAAADhMYXN0IG1vbWVudCAoc2Vjb25kcykgdGhlIHN1cHBsaWVyIGNhbiBhY2NlcHQgdGhlIG9yZGVyLgAAAAlhY2NlcHRfYnkAAAAAAAAGAAAAW1BhaWQgdG8gdGhlIHN1cHBsaWVyIHdoZW4gdGhleSBhY2NlcHQuIERlbGl2ZXJpZXMgcGF5IGl0IG9mZiBiZWZvcmUgYW55dGhpbmcgbW9yZSBnb2VzIG91dC4AAAAAB2FkdmFuY2UAAAAACwAAABhEZWNpZGVzIGRpc3B1dGVkIGNvdW50cy4AAAAHYXJiaXRlcgAAAAATAAAAAAAAAAVidXllcgAAAAAAABMAAAAzSG93IG1hbnkgb2YgdGhvc2UgYmVnYW4gYXMgYSBjbGFpbSBieSB0aGUgc3VwcGxpZXIuAAAAAAtjbGFpbV9jb3VudAAAAAAEAAAAWUxhc3QgbW9tZW50IChzZWNvbmRzKSBhIHJlY2VpcHQgY2FuIGJlIHJlY29yZGVkOyB0aGUgYnV5ZXIgY2FuIHJlY2xhaW0gdGhlIHJlc3QgYWZ0ZXIgaXQuAAAAAAAACGRlYWRsaW5lAAAABgAAAC5TZWNvbmRzIHRoZSBzdXBwbGllciBoYXMgdG8gZGlzcHV0ZSBhIHJlY2VpcHQuAAAAAAAOZGlzcHV0ZV93aW5kb3cAAAAAAAYAAAA3VmFsdWUgb2YgZXZlcnl0aGluZyB0aGF0IGNvdW50cyBzbyBmYXIsIG92ZXIgYWxsIGxpbmVzLgAAAAAGZWFybmVkAAAAAAALAAAAKFRvdGFsIGxvY2tlZCB3aGVuIHRoZSBvcmRlciB3YXMgY3JlYXRlZC4AAAAGZnVuZGVkAAAAAAALAAAAAAAAAAVsaW5lcwAAAAAAA+oAAAfQAAAABExpbmUAAAArUmVjZWlwdHMgYW5kIGNsYWltcyB0aGF0IGFyZSBub3QgZmluYWwgeWV0LgAAAAANb3Blbl9yZWNlaXB0cwAAAAAAAAQAAABZVG90YWwgdGhhdCBpcyB0aGUgc3VwcGxpZXIncyBzbyBmYXI6IG9uY2UgYWNjZXB0ZWQsIHRoZSBsYXJnZXIgb2YgYGFkdmFuY2VgIGFuZCBgZWFybmVkYC4AAAAAAAAEcGFpZAAAAAsAAAA1UmVjZWlwdHMgYW5kIGNsYWltcyBzbyBmYXIuIFRoZXkgc2hhcmUgb25lIG51bWJlcmluZy4AAAAAAAANcmVjZWlwdF9jb3VudAAAAAAAAAQAAAAUQ291bnRzIHdoYXQgYXJyaXZlcy4AAAAIcmVjZWl2ZXIAAAATAAAAI1RvdGFsIHJldHVybmVkIHRvIHRoZSBidXllciBzbyBmYXIuAAAAAAhyZWZ1bmRlZAAAAAsAAAAtU2Vjb25kcyB0aGUgYXJiaXRlciBoYXMgdG8gcnVsZSBvbiBhIGRpc3B1dGUuAAAAAAAADXJ1bGluZ193aW5kb3cAAAAAAAAGAAAAAAAAAAZzdGF0dXMAAAAAB9AAAAAGU3RhdHVzAAAAAAAAAAAACHN1cHBsaWVyAAAAEwAAAAAAAAAFdG9rZW4AAAAAAAATAAAAmlRoZSBwYXJ0IG9mIGBwYWlkYCB0aGF0IGNvdWxkIG5vdCBiZSBzZW50IGJlY2F1c2UgdGhlIHN1cHBsaWVyJ3MgYWRkcmVzcyBjb3VsZCBub3QgcmVjZWl2ZQp0aGUgdG9rZW4gYXQgdGhlIHRpbWUuIEl0IHdhaXRzIGhlcmUgdW50aWwgYHdpdGhkcmF3YCBzZW5kcyBpdC4AAAAAAAZ1bnBhaWQAAAAAAAs=",
        "AAAAAQAAAFZUaGUgdGVybXMgdGhlIGJ1eWVyIG9mZmVycyB3aXRoIGFuIG9yZGVyLiBUaGUgc3VwcGxpZXIgYWdyZWVzIHRvIHRoZW0gYnkgYWNjZXB0aW5nIGl0LgAAAAAAAAAAAAVUZXJtcwAAAAAAAAUAAACwTGFzdCBtb21lbnQgKHNlY29uZHMpIHRoZSBzdXBwbGllciBjYW4gYWNjZXB0LiBOZXZlciBsYXRlciB0aGFuIHRoZSBkZWFkbGluZSwgc28gYSBzdXBwbGllcgpjYW5ub3QgYWNjZXB0IGF0IHRoZSBsYXN0IG1pbnV0ZSwgdGFrZSB0aGUgYWR2YW5jZSBhbmQgaGF2ZSBubyB0aW1lIGxlZnQgdG8gZGVsaXZlci4AAAAJYWNjZXB0X2J5AAAAAAAABgAAAFhTaGFyZSBvZiB0aGUgb3JkZXIgcGFpZCB0byB0aGUgc3VwcGxpZXIgd2hlbiB0aGV5IGFjY2VwdCwgaW4gYmFzaXMgcG9pbnRzICgzMDAwIGlzIDMwJSkuAAAAC2FkdmFuY2VfYnBzAAAAAAQAAABZTGFzdCBtb21lbnQgKHNlY29uZHMpIGEgcmVjZWlwdCBjYW4gYmUgcmVjb3JkZWQ7IHRoZSBidXllciBjYW4gcmVjbGFpbSB0aGUgcmVzdCBhZnRlciBpdC4AAAAAAAAIZGVhZGxpbmUAAAAGAAAALlNlY29uZHMgdGhlIHN1cHBsaWVyIGhhcyB0byBkaXNwdXRlIGEgcmVjZWlwdC4AAAAAAA5kaXNwdXRlX3dpbmRvdwAAAAAABgAAAJVTZWNvbmRzIHRoZSBhcmJpdGVyIGhhcyB0byBydWxlIG9uIGEgZGlzcHV0ZSwgY291bnRlZCBmcm9tIHdoZW4gaXQgd2FzIHJhaXNlZC4gSWYgdGhlCmFyYml0ZXIgc2F5cyBub3RoaW5nIGluIHRoYXQgdGltZSwgdGhlIHJlY2VpdmVyJ3MgY291bnQgc3RhbmRzLgAAAAAAAA1ydWxpbmdfd2luZG93AAAAAAAABg==",
        "AAAAAgAAAAAAAAAAAAAABlN0YXR1cwAAAAAABAAAAAAAAAA0TW9uZXkgaXMgbG9ja2VkOyB3YWl0aW5nIGZvciB0aGUgc3VwcGxpZXIgdG8gYWNjZXB0LgAAAAZGdW5kZWQAAAAAAAAAAAAwVGhlIHN1cHBsaWVyIGFjY2VwdGVkOyByZWNlaXB0cyBjYW4gYmUgcmVjb3JkZWQuAAAACEFjY2VwdGVkAAAAAAAAAB9FdmVyeXRoaW5nIGlzIHBhaWQgb3IgcmV0dXJuZWQuAAAAAAZDbG9zZWQAAAAAAAAAAABJVGhlIGJ1eWVyIGNhbmNlbGxlZCBiZWZvcmUgdGhlIHN1cHBsaWVyIGFjY2VwdGVkIGFuZCBnb3QgZXZlcnl0aGluZyBiYWNrLgAAAAAAAAlDYW5jZWxsZWQAAAA=",
        "AAAAAQAAAAAAAAAAAAAAB1JlY2VpcHQAAAAACAAAADZXaGVuIHRoZSBzdXBwbGllciBkaXNwdXRlZCBpdC4gWmVybyBpZiB0aGV5IG5ldmVyIGRpZC4AAAAAAAtkaXNwdXRlZF9hdAAAAAAGAAAAVk9wdGlvbmFsIGZpbmdlcnByaW50IChmb3IgZXhhbXBsZSBhIHBob3RvJ3MgU0hBLTI1NikuIFRoZSBmaWxlIGl0c2VsZiBzdGF5cyBvZmYtY2hhaW4uAAAAAAAIZXZpZGVuY2UAAAPoAAAD7gAAACAAAAAAAAAABGxpbmUAAAAEAAAAa1doYXQgdGhlIHN1cHBsaWVyIHNhaWQgd2FzIGRlbGl2ZXJlZCwgaW4gbWlsbGktdW5pdHMuIFplcm8gaWYgdGhlIHJlY2VpdmVyIHJlY29yZGVkIGl0CndpdGhvdXQgYmVpbmcgYXNrZWQuAAAAAAtxdHlfY2xhaW1lZAAAAAALAAAAKldoYXQgdGhlIHJlY2VpdmVyIGNvdW50ZWQsIGluIG1pbGxpLXVuaXRzLgAAAAAAC3F0eV9jb3VudGVkAAAAAAsAAABXV2hhdCBmaW5hbGx5IGNvdW50czogdGhlIGNvdW50ZWQgcXVhbnRpdHksIG9yIHRoZSBhcmJpdGVyJ3MgcnVsaW5nLiBaZXJvIHVudGlsIHNldHRsZWQuAAAAAAlxdHlfZmluYWwAAAAAAAALAAAAAAAAAAtyZWNvcmRlZF9hdAAAAAAGAAAAAAAAAAVzdGF0ZQAAAAAAB9AAAAAMUmVjZWlwdFN0YXRl",
        "AAAAAQAAADdPbmUgbGluZSBhcyB0aGUgYnV5ZXIgd3JpdGVzIGl0IHdoZW4gY3JlYXRpbmcgYW4gb3JkZXIuAAAAAAAAAAAITGluZVNwZWMAAAADAAAARVdoYXQgaXMgYmVpbmcgYm91Z2h0LCBmb3IgcGVvcGxlIHRvIHJlYWQgKCJZMTIgcmViYXIsIDEyIG0gbGVuZ3RocyIpLgAAAAAAAAVsYWJlbAAAAAAAABAAAABPT3JkZXJlZCBxdWFudGl0eSBpbiBtaWxsaS11bml0cyAodGhvdXNhbmR0aHMgb2YgYSB1bml0KTogMTAwIGJhZ3MgaXMgYDEwMF8wMDBgLgAAAAALcXR5X29yZGVyZWQAAAAACwAAADRQcmljZSBwZXIgV0hPTEUgdW5pdCwgaW4gdGhlIHRva2VuJ3Mgc21hbGxlc3QgdW5pdHMuAAAACnVuaXRfcHJpY2UAAAAAAAs=",
        "AAAAAgAAAAAAAAAAAAAADFJlY2VpcHRTdGF0ZQAAAAQAAAAAAAAAeFRoZSBzdXBwbGllciBzYXlzIGdvb2RzIHdlcmUgZGVsaXZlcmVkOyB3YWl0aW5nIGZvciB0aGUgcmVjZWl2ZXIgdG8gYW5zd2VyIHdpdGggYSBjb3VudCwKYW5kIGFmdGVyIHRoYXQgZm9yIHRoZSBhcmJpdGVyLgAAAAdDbGFpbWVkAAAAAAAAAABQQ291bnRlZCBieSB0aGUgcmVjZWl2ZXI7IGVpdGhlciBzaWRlIGNhbiBzdGlsbCBkaXNwdXRlIGl0IHVudGlsIHRoZSB3aW5kb3cgZW5kcy4AAAAHUGVuZGluZwAAAAAAAAAAP1RoZSBidXllciBvciB0aGUgc3VwcGxpZXIgZGlzcHV0ZWQgaXQ7IHdhaXRpbmcgZm9yIHRoZSBhcmJpdGVyLgAAAAAIRGlzcHV0ZWQAAAAAAAAAK0ZpbmFsLiBUaGUgcXVhbnRpdHkgY291bnRzIHRvd2FyZHMgcGF5bWVudC4AAAAAB1NldHRsZWQA",
        "AAAABQAAABxNb25leSByZXR1cm5lZCB0byB0aGUgYnV5ZXIuAAAAAAAAAAhSZWZ1bmRlZAAAAAEAAAAIcmVmdW5kZWQAAAACAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==",
        "AAAABQAAABtNb25leSBwYWlkIHRvIHRoZSBzdXBwbGllci4AAAAAAAAAAAhSZWxlYXNlZAAAAAEAAAAIcmVsZWFzZWQAAAADAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAAAAAApwYWlkX3RvdGFsAAAAAAALAAAAAAAAAAI=",
        "AAAABQAAAFhOZWl0aGVyIHRoZSByZWNlaXZlciBub3IgdGhlIGFyYml0ZXIgYW5zd2VyZWQgYSBjbGFpbSBpbiB0aW1lLCBzbyBub3RoaW5nIGNvdW50cyBmb3IgaXQuAAAAAAAAAAtDbGFpbUxhcHNlZAAAAAABAAAADGNsYWltX2xhcHNlZAAAAAIAAAAAAAAACG9yZGVyX2lkAAAABgAAAAEAAAAAAAAAB3JlY2VpcHQAAAAABAAAAAEAAAAC",
        "AAAABQAAAAAAAAAAAAAAC09yZGVyQ2xvc2VkAAAAAAEAAAAMb3JkZXJfY2xvc2VkAAAAAwAAAAAAAAAIb3JkZXJfaWQAAAAGAAAAAQAAAAAAAAAEcGFpZAAAAAsAAAAAAAAAAAAAAAhyZWZ1bmRlZAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAADE9yZGVyQ3JlYXRlZAAAAAEAAAANb3JkZXJfY3JlYXRlZAAAAAAAAAkAAAAAAAAACG9yZGVyX2lkAAAABgAAAAEAAAAAAAAABWJ1eWVyAAAAAAAAEwAAAAAAAAAAAAAACHN1cHBsaWVyAAAAEwAAAAAAAAAAAAAACHJlY2VpdmVyAAAAEwAAAAAAAAAAAAAAB2FyYml0ZXIAAAAAEwAAAAAAAAAAAAAABXRva2VuAAAAAAAAEwAAAAAAAAAAAAAABXRvdGFsAAAAAAAACwAAAAAAAAAAAAAAB2FkdmFuY2UAAAAACwAAAAAAAAAAAAAACGRlYWRsaW5lAAAABgAAAAAAAAAC",
        "AAAABQAAACdUaGUgYXJiaXRlciBkZWNpZGVkIGEgZGlzcHV0ZWQgcmVjZWlwdC4AAAAAAAAAAAxSZWNlaXB0UnVsZWQAAAABAAAADXJlY2VpcHRfcnVsZWQAAAAAAAAEAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAABAAAAAAAAAAdyZWNlaXB0AAAAAAQAAAABAAAAAAAAAAtxdHlfY291bnRlZAAAAAALAAAAAAAAAAAAAAAJcXR5X2ZpbmFsAAAAAAAACwAAAAAAAAAC",
        "AAAABQAAAGJBIGRpc3B1dGVkIHJlY2VpcHQgYmVjYW1lIGZpbmFsIGF0IHRoZSByZWNlaXZlcidzIGNvdW50LCBiZWNhdXNlIHRoZSBhcmJpdGVyIGRpZCBub3QgcnVsZQppbiB0aW1lLgAAAAAAAAAAAAxSdWxpbmdMYXBzZWQAAAABAAAADXJ1bGluZ19sYXBzZWQAAAAAAAADAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAABAAAAAAAAAAdyZWNlaXB0AAAAAAQAAAABAAAAAAAAAAlxdHlfZmluYWwAAAAAAAALAAAAAAAAAAI=",
        "AAAABQAAADNUaGUgcmVjZWl2ZXIgYW5zd2VyZWQgYSBjbGFpbSB3aXRoIHRoZWlyIG93biBjb3VudC4AAAAAAAAAAA1DbGFpbUFuc3dlcmVkAAAAAAAAAQAAAA5jbGFpbV9hbnN3ZXJlZAAAAAAAAwAAAAAAAAAIb3JkZXJfaWQAAAAGAAAAAQAAAAAAAAAHcmVjZWlwdAAAAAAEAAAAAQAAAAAAAAADcXR5AAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAADU9yZGVyQWNjZXB0ZWQAAAAAAAABAAAADm9yZGVyX2FjY2VwdGVkAAAAAAABAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAABAAAAAg==",
        "AAAABQAAAAAAAAAAAAAADk9yZGVyQ2FuY2VsbGVkAAAAAAABAAAAD29yZGVyX2NhbmNlbGxlZAAAAAACAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAABAAAAAAAAAAhyZWZ1bmRlZAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAFRNb25leSB0aGF0IGlzIHRoZSBzdXBwbGllcidzIGJ1dCBjb3VsZCBub3QgYmUgc2VudCB0byB0aGVtIHlldC4gYHdpdGhkcmF3YCBzZW5kcyBpdC4AAAAAAAAADlBheW1lbnRXYWl0aW5nAAAAAAABAAAAD3BheW1lbnRfd2FpdGluZwAAAAACAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAE5BIHJlY2VpcHQgYmVjYW1lIGZpbmFsIHdpdGhvdXQgYSBkaXNwdXRlLCBiZWNhdXNlIHRoZSBzdXBwbGllcidzIHdpbmRvdyBlbmRlZC4AAAAAAAAAAAAOUmVjZWlwdFNldHRsZWQAAAAAAAEAAAAPcmVjZWlwdF9zZXR0bGVkAAAAAAMAAAAAAAAACG9yZGVyX2lkAAAABgAAAAEAAAAAAAAAB3JlY2VpcHQAAAAABAAAAAEAAAAAAAAACXF0eV9maW5hbAAAAAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAElUaGUgc3VwcGxpZXIgc2F5cyBnb29kcyB3ZXJlIGRlbGl2ZXJlZCB0aGF0IHRoZSByZWNlaXZlciBoYXMgbm90IGNvdW50ZWQuAAAAAAAAAAAAAA9EZWxpdmVyeUNsYWltZWQAAAAAAQAAABBkZWxpdmVyeV9jbGFpbWVkAAAABQAAAAAAAAAIb3JkZXJfaWQAAAAGAAAAAQAAAAAAAAAHcmVjZWlwdAAAAAAEAAAAAQAAAAAAAAAEbGluZQAAAAQAAAAAAAAAAAAAAANxdHkAAAAACwAAAAAAAAAAAAAACGV2aWRlbmNlAAAD6AAAA+4AAAAgAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAAD1JlY2VpcHREaXNwdXRlZAAAAAABAAAAEHJlY2VpcHRfZGlzcHV0ZWQAAAADAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAABAAAAAAAAAAdyZWNlaXB0AAAAAAQAAAABAAAAL1RoZSBidXllciBvciB0aGUgc3VwcGxpZXIsIHdoaWNoZXZlciByYWlzZWQgaXQuAAAAAAJieQAAAAAAEwAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAD1JlY2VpcHRSZWNvcmRlZAAAAAABAAAAEHJlY2VpcHRfcmVjb3JkZWQAAAAFAAAAAAAAAAhvcmRlcl9pZAAAAAYAAAABAAAAAAAAAAdyZWNlaXB0AAAAAAQAAAABAAAAAAAAAARsaW5lAAAABAAAAAAAAAAAAAAAA3F0eQAAAAALAAAAAAAAAAAAAAAIZXZpZGVuY2UAAAPoAAAD7gAAACAAAAAAAAAAAg==" ]),
      options
    )
  }
  public readonly fromJSON = {
    rule: this.txFromJSON<Result<void>>,
        accept: this.txFromJSON<Result<void>>,
        cancel: this.txFromJSON<Result<void>>,
        dispute: this.txFromJSON<Result<void>>,
        reclaim: this.txFromJSON<Result<void>>,
        version: this.txFromJSON<u32>,
        withdraw: this.txFromJSON<Result<i128>>,
        get_order: this.txFromJSON<Result<Order>>,
        get_receipt: this.txFromJSON<Result<Receipt>>,
        order_count: this.txFromJSON<u64>,
        answer_claim: this.txFromJSON<Result<void>>,
        create_order: this.txFromJSON<Result<u64>>,
        claim_delivery: this.txFromJSON<Result<u32>>,
        record_receipt: this.txFromJSON<Result<u32>>,
        settle_receipt: this.txFromJSON<Result<void>>
  }
}