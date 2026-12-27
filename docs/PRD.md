# Product requirements (PRD)

Written 20 December 2026, five days after the project started. It says what Landed is for, who
it is for and what it must do, and it marks honestly what is built and what is not. The work
that remains is in [`ROADMAP.md`](../ROADMAP.md).

## 1. What we are building

**Landed lets a buyer lock the money for an order and pay the supplier for exactly what arrives.**

It is a Soroban smart contract on Stellar, plus a web app that lets anyone try it on testnet.
The buyer locks the full value of an order. A receiver both sides agreed on records what was
counted, in as many loads as it takes. The contract pays the supplier the counted quantity times
the agreed price, and returns whatever never arrives to the buyer after the deadline.

Example: 100 solar panels at 100 dollars each, so 10,000 is locked. 92 arrive. The supplier is
paid 9,200 and the buyer gets 800 back.

## 2. Who it is for

**Primary user (an assumption, not a confirmed customer):** an importer or contractor, first in
Nigeria, who pays foreign suppliers in dollar stablecoins and today must choose between paying
first and hoping, or not buying. The supplier is the second user: they see the money exist before
they ship.

Be honest about the evidence:

- Public reporting says importers increasingly pay foreign suppliers in stablecoins (Nairametrics,
  9 November 2026; IMF, 16 June 2026; WeeTracker, 14 July 2026), mostly in USDT on other chains,
  and that supplier unreliability and advance-payment risk are real.
- **No named buyer or supplier has used Landed or asked for it.** Nobody has publicly asked for
  escrow that pays by quantity received. Everything about the user is an assumption until Phase 5
  of the roadmap produces evidence.
- Getting dollars into and out of Stellar from naira is outside this project and has not been verified.

### How the user works today, and what that means

| Today | What the product must do |
|---|---|
| The goods are counted by one person on a quay, at a warehouse or on site | name that person as the **receiver** when the order is made; the buyer may be their own receiver, and the app says what that means for the supplier |
| Deliveries arrive in parts | accept any number of counts, paying cumulatively, never rounding per count |
| The supplier and the buyer disagree about a count | let either side dispute it within an agreed window; a named **arbiter** sets the quantity, never the money |
| The arbiter or the receiver goes quiet | never lock anyone's money forever: a silent arbiter lets the receiver's count stand; a delivery nobody confirms pays nothing |
| The supplier wants a deposit | let the buyer offer an advance of up to half the order, paid on acceptance and recouped from the first deliveries |
| The supplier's account cannot take payment that day | never let that block the order or the buyer's money; set the payment aside for the supplier to collect |

## 3. Goals and non-goals

**Goals**

1. A supplier is paid for what the receiver counted, to the last base unit, and never for more than was ordered.
2. The buyer always gets back what was not earned, once the agreed times have passed.
3. No one can be paid on their own word alone.
4. Money is conserved at every step: `paid + refunded + held == funded`.
5. A visitor can try the whole flow in a browser with no wallet, no sign-up and no keys, and every claim in the README can be checked on testnet.

**Non-goals (out of scope)**

Mainnet, an audit, several tokens per order, invoices, document reading, naira on and off ramps, upgradeable contracts, any admin key, judging the quality of goods.

## 4. The flow that must be perfect

1. The buyer locks the money, naming the supplier, the receiver and an arbiter, with an accept-by time, a deadline, a dispute window, a ruling window and an optional advance.
2. The supplier accepts before accept-by (and is paid the advance if there is one). Until then the buyer can cancel and take everything back.
3. The receiver records counts, line by line, as goods arrive.
4. Either side can dispute a count within the dispute window. If neither does, anyone can settle it, and the money for that count becomes the supplier's to collect.
5. If a count is disputed, the arbiter sets the quantity. If the arbiter says nothing within the ruling window, the receiver's count stands.
6. If goods arrive and nobody records them, the supplier claims the delivery; the receiver answers with a count within a window, then the arbiter decides, and if nobody answers nothing is paid.
7. The supplier collects what they have earned with one call (anyone can press it for them; it can only go to the supplier).
8. After the deadline plus one more window, the buyer takes back the rest.

## 5. Functional requirements

Status: **Built** (in the contract or app, with tests and testnet evidence), **Partial**, **Not built**.

| ID | Requirement | Status |
|---|---|---|
| FR-1 | Create an order with several lines and lock the full value in one call | Built (contract); the app creates one-line orders |
| FR-2 | Terms: accept-by, deadline, dispute window, ruling window, advance up to 50% | Built |
| FR-3 | Accept (pays the advance), cancel before acceptance | Built |
| FR-4 | Record a count per line, cumulative and exact; over-delivery is recorded but pays up to the ordered quantity | Built |
| FR-5 | Dispute a count (buyer or supplier), arbiter rules on quantity, silent arbiter lets the count stand | Built |
| FR-6 | Supplier claims an unrecorded delivery; receiver answers; arbiter decides; no answer pays nothing | Built |
| FR-7 | Payment is set aside for the supplier and collected by `withdraw`; a supplier who cannot receive cannot block the order | Built |
| FR-8 | Reclaim by the buyer after the deadline and the last window | Built |
| FR-9 | Events for every state change, readable by an indexer | Built |
| FR-10 | Optional evidence fingerprint on a count (for example a photo's hash) | Built (contract); not shown in the app |
| FR-11 | Test token and faucet so a visitor needs no human step | Built |
| FR-12 | Web app in demo mode: four accounts made in the browser, order creation, an order page with a button for every role | Built |
| FR-13 | Ten scenarios run on testnet with transaction hashes | Built (`deployments/scenarios.json`) |
| FR-14 | Connect a real wallet in the app | Built with Varial; clicked through with the real extension on 24 and 26 December, including a count, a dispute and a decision (`docs/WALLET.md`) |
| FR-15 | Multi-line orders in the app | **Not built** |
| FR-16 | A hosted link to the app | Built (<https://landed-stellar.vercel.app/>, with a second copy at <https://larryjay007.github.io/landed/>) |
| FR-17 | One command that re-reads the recorded scenarios from testnet and checks every figure the README states | Built (`npm run verify` in `scripts/scenarios`) |
| FR-18 | Show an order's history for longer than the RPC keeps events (about seven days) | **Not built** |
| FR-19 | Restore an order whose ledger entry has expired | The network restores it on the next transaction: seen with the clerk on 26 December, not yet tried from a wallet or a page button |
| FR-20 | Mainnet, an audit | **Not built**, and stated so in the README |

## 6. Rules that do not bend

- **The contract enforces what the receiver records; it cannot see the goods.** The README says so, and says how to choose a receiver.
- **Exact integer arithmetic.** Quantities are in thousandths of a unit, prices in the token's base units per whole unit; every operation is checked; rounding happens once per line on the running total, never per count; rounding dust stays with the buyer.
- **No one is paid on their own word.**
- **No admin key, no upgrade path, no way to move money except by the rules above.**
- **Every function that changes state requires the signature of exactly the role allowed to call it, and a test proves each refusal.**
- **A silent party can delay but never lock money forever,** except the arbiter's duty to rule on a dispute is trusted and stated as such.
- **Testnet only, unaudited, and every page says so.**
- **All demo data is synthetic. The test token is labelled as a test token and is not USDC.**
- **No claim of users, partners or traction that does not exist.**
- **No secrets in Git.** Demo keys are made in the visitor's browser and never leave it.
- **A model never speaks about money.** It only sorts a typed message. Every sentence shown is written in advance and filled from the contract, and only a person records a count.

## 7. Non-functional requirements

| Area | Requirement | Where it stands |
|---|---|---|
| Correctness | conservation invariant; never pays more than ordered; boundaries tested to the second | enforced by unit tests and property tests; a mutation script breaks the contract on purpose to prove the tests notice |
| Cost | zero: testnet, free static hosting, a free model and a free small server for the clerk | holds |
| Reproducibility | one command for the demo; the contract tests need Rust and `stellar-cli 30` | demo: `npm --prefix app run demo`; contract tests: see [`RUNNING.md`](RUNNING.md) |
| Transparency | contract id, wasm hash and every scenario's transaction hash published | `deployments/` |
| Security | authorisation on every call; checked arithmetic; no admin | tested; not audited |
| Accessibility | plain wording, keyboard use | checked by hand only |

## 8. Decisions that look like gaps

- **Quantity only, not quality.** A receiver should count only the goods they accept.
- **The arbiter is trusted** to rule when they do rule. The contract limits how long they can stay silent, not how fairly they rule.
- **The buyer may be the receiver.** Then the supplier trusts the buyer's count; the app says so.
- **The only server is optional.** The app reads the chain directly. The clerk's small server reads typed messages and finishes counts whose time is up; without it, people press those buttons themselves.

## 9. Acceptance scenarios (all ran on testnet; see `deployments/scenarios.json`)

| | Scenario | Supplier gets | Buyer gets back |
|---|---|---:|---:|
| A | all 100 arrive | 10,000 | 0 |
| B | 30% advance, then 92 arrive | 9,200 | 800 |
| C | 60 arrive, then 40 | 10,000 | 0 |
| D | 90 counted, supplier disputes, arbiter says 95 | 9,500 | 500 |
| E | 105 arrive | 10,000 | 0 |
| F | 90 counted, supplier disputes, arbiter never answers | 9,000 | 1,000 |
| G | 100 typed in, only 80 came, buyer disputes, arbiter says 80 | 8,000 | 2,000 |
| H | 100 arrive, receiver records nothing, supplier claims, arbiter confirms | 10,000 | 0 |
| I | nothing came, supplier claims 100, nobody confirms | 0 | 10,000 |
| J | 92 arrive, supplier's account limited to 1 dollar that day, they collect later | 9,200 | 800 |

## 10. Hard questions

### What do you think would break?

1. **An order left alone.** On testnet an order's entry is archived about 7 days after it is placed, unless a later call extends it to about 29 days. It is not lost: the page still reads it, and the next transaction restores it, with the caller paying. Tried with the clerk, not with a wallet. Still open: whether a person's wallet signs such a call cleanly, and what it costs when storage rent is high.
2. **The order history after a week.** The timeline is built from RPC events, and the public RPC keeps about seven days. An older order shows its current state but not how it got there.
3. **Real tokens.** Everything was exercised with our own test token. The contract takes any token that follows the Stellar token standard, and the README says it was not tested with Circle's USDC. An issuer that freezes an account, or a token with unusual behaviour, has been tested only for the supplier case (scenario J).
4. **Windows nobody watches.** A wrong count stands if neither side disputes it in time. The scenarios use one minute so they finish; a real order needs days, and a real person has to be watching.
5. **The toolchain.** `soroban-sdk 30` refuses to build with an older `stellar-cli`; a fresh contributor with an old CLI sees a build error. CI pins the CLI by version and checksum, but the README does not yet say so prominently.
6. **Public testnet.** The demo depends on friendbot, the public RPC and the faucet contract. Any of them being down stops a visitor.
7. **Resource limits on real traffic.** Orders hold up to 20 lines and 40 counts. Heavy orders approaching those limits were tested in unit tests, not on testnet.
8. **Late goods.** After the deadline plus one dispute window nothing can be recorded or claimed, so the buyer can take the money back after the goods have arrived. Ships run late; `ROADMAP.md` 7.1.
9. **Everything is public.** Line labels, prices, quantities and addresses can be read by anyone, which a business may not accept; `ROADMAP.md` 7.3.

### What edge cases are we missing?

- Several tokens in one order; partial fills of a single line across suppliers.
- A receiver whose key is lost or compromised mid-order; there is no way to replace a role.
- A buyer who locks an order and then loses their key before the deadline.
- Price changes after an order is made; currency or exchange-rate risk between naira and dollars.
- Quality disputes: damaged or wrong goods that were counted.
- A token with transfer fees or rebasing balances.
- Time: the contract uses the ledger's clock; clock drift between a person's expectation and the ledger is not explained in the app.
- Extremely small orders whose line value rounds to nothing: refused at creation (tested), but the app's message for it has not been checked on a phone.

### What is overengineered?

- **Features beyond the minimum for a first version:** the advance, the delivery claim and the ruling window each add states. They were added because a real-world walkthrough showed a gap, and each has tests, but together they make the contract about 800 lines and the state machine harder to audit than a simpler one.
- **Twenty lines and forty counts per order** are limits for safety, not demand.
- **A property test, a mutation script and ten testnet scenarios** are heavy for a project of this age. They are the evidence the money logic is right, so they stay.
- **Two contracts and a test token** (the faucet and the asset) exist only to make the demo work with no human step; they are not part of the product.

Not overengineered although it looks heavy: exact integer maths, the conservation invariant, and the separation of "settle" (decide a count) from "withdraw" (move the money).
