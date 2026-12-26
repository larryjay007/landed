# What can go wrong, and what happens

Last checked 22 December 2026. Contract evidence is a test in `contracts/landed/src/test.rs`. App evidence is a test
in `app/src`, or "tried", meaning it was done by hand on testnet with a stand-in wallet.

**Open** means Landed does not protect against it today.

## The buyer tries to cheat

| Case | What happens | Evidence |
|---|---|---|
| Cancels after the supplier shipped, but before they accepted | **Allowed.** A supplier must accept before shipping | `cancelling_before_acceptance_returns_everything` |
| Cancels after the supplier accepted | Refused | `cancelling_after_acceptance_is_refused` |
| Takes the money back before the deadline and claim window are over | Refused | `claims_are_allowed_for_one_window_after_the_deadline_and_not_longer` |
| Takes the money back while a count or claim is open | Refused | `reclaiming_is_blocked_while_a_receipt_is_open_or_disputed`, `an_open_claim_blocks_the_buyer_from_taking_the_money_back` |
| Is their own store keeper and says nothing arrived | The supplier claims, disputes the answer, and the arbiter decides. The page warns both | `the_buyer_may_count_their_own_goods`, `a_receiver_who_says_nothing_arrived_can_be_disputed` |
| Locks a worthless token and sends the supplier the link | The page shows no amounts and no buttons | tried |
| Controls the store keeper **and** the arbiter | **Open.** The supplier must check who they are before accepting | |

## The supplier tries to cheat

| Case | What happens | Evidence |
|---|---|---|
| Accepts, takes the up-front share and never ships | **Open**, limited to half the order, and the buyer chooses the share | `a_supplier_who_never_delivers_keeps_the_advance_and_nothing_else`, `an_advance_above_half_the_order_is_refused` |
| Accepts at the last moment to take the up-front share | Wallet orders set the accept-by time well before the deadline | `accepting_is_allowed_up_to_the_accept_by_time_and_not_after`, `terms.test.ts` |
| Claims goods that never came | Nothing is paid unless the store keeper or arbiter confirms | `a_claim_that_nobody_answers_pays_nothing` |
| Claims again and again to hold the buyer's money | Claims are capped and every one ends by a known time | `a_line_takes_one_claim_at_a_time`, `every_order_can_be_finished_by_a_known_time` |

## The store keeper or the arbiter fails

| Case | What happens | Evidence |
|---|---|---|
| Counts more than was ordered | Never paid above the order | `scenario_e_more_arrives_than_was_ordered`, `a_ruling_cannot_make_the_supplier_overpaid` |
| Counts too high or too low | The side that loses disputes it in time | `the_buyer_can_dispute_a_count_that_is_too_high`, `the_supplier_can_dispute_only_while_the_window_is_open` |
| Never counts, or loses their key | The supplier claims, and the arbiter decides | `the_arbiter_waits_for_the_receiver_and_then_decides` |
| Arbiter never rules | The store keeper's count stands, so money is not stuck | `if_the_arbiter_says_nothing_the_receivers_count_stands` |
| Fills the order with 40 small counts | The supplier can still claim; claims have their own limit | `an_order_holds_at_most_forty_receipts`, `claims_and_receipts_do_not_use_up_each_others_room` |
| Nobody notices a wrong count in time | **Open.** It stands (ROADMAP 7.5) | |

## Money cannot move

| Case | What happens | Evidence |
|---|---|---|
| Supplier's account cannot receive the token | The count still becomes final; the money waits for them | `a_supplier_who_cannot_receive_money_cannot_lock_the_buyers_money`, `money_that_cannot_be_sent_waits_for_the_supplier` |
| Buyer's account cannot receive the refund | The call fails and the money stays locked until it can | by design, no test |
| The token's issuer freezes the contract's balance | **Open.** Nothing can move until it is unfrozen | |

## Time and storage

| Case | What happens | Evidence |
|---|---|---|
| Goods arrive after the deadline and one dispute window | **Open.** Not paid (ROADMAP 7.1) | |
| A count is recorded after the deadline | Refused | `receipts_are_allowed_up_to_the_deadline_and_not_after` |
| Nobody calls an order for about 7 days (testnet) | Stellar archives its storage. The page still shows it, and the next transaction restores it, paid by the caller | The clerk settled and paid order 1 after it had expired. Not tried with a wallet or a page button (ROADMAP 2.1) |
| Testnet storage fees spike | `npm run keep-alive`; the app says why it cannot send | `big-fee.test.ts`, `errors.test.ts` |

## In the app

| Case | What happens | Evidence |
|---|---|---|
| Buyer has too few test dollars | Says how much they have | tried |
| The token refuses, with a number that also means something in the contract | Told apart by which contract raised it | `errors.test.ts` with recorded testnet events |
| Supplier has not added the test dollar | Accept and Collect wait until they do | tried |
| Account has no test XLM yet | Offers friendbot | tried |
| No wallet installed | Says which one to install | tried |
| Says no in the wallet | "Nothing was sent" | tried |
| The wallet signs with a different account | Not sent | tried |
| Switches wallet account, then presses a button | Stops and says so | tried |
| Wallet is on another network | Refuses to connect or sign | tried |
| Supplier names themselves as store keeper or arbiter | The form says why not | `terms.test.ts` |
| Amounts or a description past the contract's limits | The form says why not | `terms.test.ts` |
| Two orders created in the same few seconds | Demo retries; wallet mode asks to press again | `createOrder` in `chain.ts`; **not tried** |
| Order has several items | Every count and button names its item | tried |
| The order number does not exist | Says so | tried |
| Phone-sized screen | The order form and order page fit | tried at 375 pixels wide |

## The clerk

Everything that can go wrong with it is listed in [`CLERK.md`](CLERK.md#what-can-go-wrong).

## Also open

- **Orders are public.** Labels, prices, quantities and addresses can be read by anyone (ROADMAP 7.3).
- **Quality.** Landed counts quantity. A store keeper should count only goods they accept.
- **The real Varial extension** has been clicked through for one order (placed, accepted, delivery claimed and answered, settled, collected, 24 December). Take-back and cancel were tried the same day. On 26 December (order 84) a count was recorded, the supplier disputed it and the arbiter decided. A dispute raised by the buyer has not been tried with it.
