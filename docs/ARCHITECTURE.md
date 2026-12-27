# Architecture

Written 20 December 2026 from the code as built. A one-page version of the decisions an agent
must not break is [`ARCHITECTURE_ESSENTIALS.md`](ARCHITECTURE_ESSENTIALS.md). The folders are in
[`project_structure.md`](project_structure.md). What the product must do is in [`PRD.md`](PRD.md).

## 1. The rule that shapes everything

The contract is the only authority over money. The app only shows what the contract allows and asks
the contract to act; if the app is wrong or stale, the contract refuses.

| Part | Does | Never does |
|---|---|---|
| **Contract `landed`** | holds the money; decides who may do what and when; does all arithmetic; emits events | see the goods; decide who is honest; hold an admin key |
| **Receiver** | records what was counted | move money |
| **Arbiter** | sets the quantity on a disputed count | split money |
| **Supplier / buyer** | accept, dispute, claim, cancel, reclaim, collect | change a count |
| **App** | builds transactions, signs them with the visitor's own keys, mirrors the rules so only possible buttons appear | calculate what is owed (it reads it from the contract) |

## 2. Tech stack

| Layer | Choice | Why |
|---|---|---|
| Contract | Rust, `soroban-sdk 30.0.0`, `#![no_std]` | the Soroban standard; protocol 30 |
| Contract tests | `cargo test`, `proptest` property tests, a mutation script | money logic needs proof it can fail |
| Token (demo) | a classic asset `TUSDC` with its Soroban wrapper, plus a small faucet contract | a visitor needs test money with no human step |
| App | React 19, TypeScript, Vite 8, `@stellar/stellar-sdk 16`, generated contract bindings | reads and writes the chain directly |
| The clerk's server | three small functions in `app/server/`, packed by Vite; Gemini's free models | optional; shares the app's own rules, so they exist once |
| App tests | Vitest | pure logic: money formatting, who can do what |
| Scenario runner | TypeScript (`scripts/scenarios/run.ts`) | runs ten orders on testnet and records every transaction |
| CI | GitHub Actions: the roadmap check, `cargo fmt --check`, `clippy -D warnings`, `cargo test --locked`, `stellar contract build`, app tests and build | actions pinned to a commit SHA; `stellar-cli` pinned by version and SHA-256 |
| Hosting | Vercel, the app and the clerk at one address (`app/vercel.json`); a second copy of the app on GitHub Pages | free, and every push to `main` publishes both |
| Network | Stellar testnet, public RPC | zero cost |

## 3. System overview

```mermaid
flowchart LR
  V[Visitor's browser: React app] -->|signs with keys made in the browser| R[Stellar testnet RPC]
  R --> C[Landed contract]
  C -->|token calls| T[TUSDC token contract]
  F[Faucet contract] -->|test money, one claim per address| T
  V -->|friendbot for XLM| FB[Friendbot]
  V -->|getEvents, about 7 days| R
  V -.->|typed message, or an order number| K[The clerk's server, optional]
  K -.->|typed message only| G[Gemini, free plan]
  K -.->|settle_receipt, withdraw| R
```

Everything the app shows about an order is read from the chain. The clerk's server is optional and has
no authority: it sorts typed messages and makes the two calls the contract lets anyone make. Design:
[`CLERK.md`](CLERK.md).

## 4. The contract

### State machine

```mermaid
stateDiagram-v2
  [*] --> Funded: create_order (locks the full value)
  Funded --> Cancelled: cancel (buyer, before acceptance)
  Funded --> Accepted: accept (supplier, before accept_by; pays the advance)
  Accepted --> Accepted: record_receipt / claim_delivery / dispute / rule / settle_receipt / withdraw
  Accepted --> Closed: everything paid or returned (reclaim, or fully paid with no open count)
```

A count (receipt) has its own states: `Claimed` (supplier says goods came) or `Pending` (receiver
counted) then `Disputed` (a party objected) then `Settled` (final).

### Functions

| Function | Who signs | Effect |
|---|---|---|
| `create_order` | buyer | locks the full value in the same call; there is no unfunded order |
| `accept` | supplier | order becomes `Accepted`; advance is set aside for the supplier |
| `cancel` | buyer | full refund, only before acceptance |
| `record_receipt` | receiver | records a count for a line |
| `claim_delivery` | supplier | claims goods the receiver did not record |
| `answer_claim` | receiver | answers a claim with a count |
| `dispute` | buyer or supplier | objects to a count within the dispute window |
| `rule` | arbiter | sets the final quantity of a disputed count |
| `settle_receipt` | anyone | finalises a count whose window has passed (or a lapsed ruling or claim) |
| `reclaim` | buyer | takes back what was not earned, after the deadline and the last window |
| `withdraw` | anyone, pays only the supplier | sends what the supplier has earned and not collected |
| `get_order`, `get_receipt`, `order_count`, `version` | none | reads |

### Money maths (`math.rs`)

- Quantity is an `i128` in thousandths of a unit (100 bags is `100_000`). Prices are in the token's smallest units per whole unit.
- `value = floor(qty_milli * price / 1000)`, checked: overflow is an error, never a wrap. Quantities and prices have maximums.
- Payment is **cumulative**: `payable(line) = floor(min(settled, ordered) * price / 1000)`, and what goes out now is `payable - paid_before`. Rounding happens once, on the running total, so splitting deliveries never loses or gains a base unit. Dust stays with the buyer.
- An advance is `share(total, bps)`; deliveries pay it off first, so the supplier's total is the larger of the advance and what was earned.
- **Invariant, true after every call:** `paid + refunded + held == funded`. Money the supplier has earned and not yet collected counts as `paid` and is recorded as `unpaid`.

### Time

All times are ledger seconds. A dispute is allowed while `now < recorded_at + window`; settling is allowed when `now >= recorded_at + window`: the two never overlap and leave no gap. Receipts and acceptance are allowed until the deadline and accept-by; reclaim only after the deadline plus the claim window. Limits: dispute and ruling windows 1 second to 30 days; deadline at most one year ahead; at most 20 lines, 40 counts and 10 claims per order.

### Why `withdraw` is separate from `settle`

Making a count final must never depend on whether the supplier's account can receive money that
day (no trustline, a low limit, a frozen account). So settling only records what is owed; `withdraw`
moves it. Scenario J proves a supplier limited to one dollar cannot hold up an order or the buyer's share.

### Storage

Orders and receipts are persistent entries; the id counter is instance storage. A new entry gets the network's minimum
life: about 7 days on testnet and about 120 days on mainnet (network settings read on 26 December 2026). A signed call
that reaches an entry with less than 100,000 ledgers (about 6 days) left extends it to 500,000 (about 29 days); showing
an order on the page does not. Tried on testnet: one call took order 46 from 51,169 ledgers left to 500,000. An entry
that runs out is archived, not lost: the next transaction that uses it restores it (see the hard questions).

### Events

Fifteen event types, one per state change (`OrderCreated`, `OrderAccepted`, `ReceiptRecorded`,
`DeliveryClaimed`, `ClaimAnswered`, `ClaimLapsed`, `ReceiptDisputed`, `ReceiptRuled`,
`RulingLapsed`, `ReceiptSettled`, `Released`, `PaymentWaiting`, `Refunded`, `OrderCancelled`,
`OrderClosed`), so an indexer can follow the contract.

## 5. The app

- **Pages:** `Home` (the idea, the ten recorded orders), `NewOrder` (the demo), `WalletOrder` (your own wallet), `OrderPage` (one order, one control per role, the terms, a timeline).
- **`chain.ts`** is the only file that talks to Stellar. **`actions.ts`** mirrors the contract's rules so the page offers only what will work; the contract still decides. **`money.ts`** formats exact amounts from integers. **`terms.ts`** checks what an order form holds the way the contract will. **`demo.ts`** makes four test accounts in the browser (kept in local storage, tied to the contract's address, never sent anywhere).
- **Two ways to sign, one path.** `chain.ts` takes a `Signer` (an address and a sign function). The demo builds one from a test key and `wallet.ts` builds one from the Varial wallet; everything after that is shared. See [`WALLET.md`](WALLET.md).
- **Refusals:** the token and the contract use overlapping error numbers, so `errors.ts` tells them apart by which contract raised the error.
- **Other tokens:** the contract accepts any token; the app shows no amounts or buttons for an order in any token but the test dollar.
- **Bindings** in `app/src/bindings/` and `scripts/scenarios/bindings/` are generated by `stellar contract bindings typescript`; do not edit them by hand.
- **History** comes from `getEvents`, which the public RPC keeps for about seven days.

## 6. Architecture decisions

| Decision | Reason | Cost |
|---|---|---|
| The receiver, not the contract, decides what arrived | a contract cannot see goods | the buyer and supplier must trust the receiver; the README says so |
| The arbiter sets a quantity, never money | the contract does the arithmetic; the arbiter cannot overpay | the arbiter is trusted to rule |
| A silent arbiter lets the receiver's count stand; an unanswered claim pays nothing | nobody's money is locked by silence, and nobody is paid on their own word | a real delivery can go unpaid if everyone ignores the claim |
| Create and fund are one call | an order cannot exist unfunded | |
| Cumulative payment, rounding once | no drift when deliveries are split | |
| Settle and withdraw are separate | a supplier's account cannot block the order | one more call for the supplier |
| Roles are distinct (supplier is neither receiver nor arbiter; arbiter is a third party) | stops self-dealing | the buyer may still be their own receiver |
| No admin, no upgrade | nobody can take the money | a bug means a new deployment |
| No database, and only an optional server | nothing that must be kept awake or trusted | history is limited by RPC retention |
| The clerk's model sorts messages and never writes to people | in our test, models told people false things about their money | it answers only the topics and languages written in advance |
| Our own test token | demo needs money with no human step | the token is not USDC; stated everywhere |

## 7. Security

Every state-changing function calls `require_auth` for exactly the role allowed, and a test proves
the refusal for each other role. Arithmetic is checked. There is no admin key. An accounting
safety net (`Inconsistent`) exists for the impossible case. The contract is **unaudited**.

## 8. Hard questions

### What do you think would break?

- **Storage rent at call time.** The contracts extend their own code and instance to 500,000 ledgers when less than 100,000 is left, and whoever is calling pays. When a network's stored data is above its target, that one extension can cost thousands of XLM, more than a transaction can carry, and every call fails. This happened on testnet on 22 December 2026. `npm run keep-alive` pays it ahead; the lasting choice (who should pay for the code's rent) is roadmap item 4.9.
- **Expired order entries.** An order nobody calls is archived after about 7 days on testnet. The page still reads it, and the next transaction restores it, with the caller paying. On 26 December 2026 the clerk settled and paid order 1, which had expired, with no extra step. Not yet tried with a wallet or a button on the page, and the cost of restoring has not been measured (roadmap items 2.1 and 3.3).
- **A token the contract has not met.** Behaviour with a token that has fees, rebasing or issuer controls is untested beyond the frozen-or-limited supplier case.
- **A client that is slightly ahead of or behind the contract.** The app's `actions.ts` duplicates the contract's rules. If they drift, a button appears that the contract refuses. The refusal is safe and shown in plain words, but the duplication is a risk.
- **Public infrastructure.** Friendbot, the testnet RPC and the faucet are not ours.
- **Generated bindings drifting from the deployed contract.** After a redeploy the bindings and `deployments/testnet.json` must be regenerated together; nothing checks that they match.
- **The one-minute scenario windows.** They prove the logic; they say nothing about whether real people would notice a wrong count in days.

### What edge cases are we missing?

See `PRD.md` section 10. The architectural ones: no way to replace a lost role key; no limit that we found on how many orders one account can open (a spam question, not a money one); no handling of a token that reverts for reasons other than the supplier's account; no multi-token orders.

### What is overengineered?

- The state machine has grown four extra concepts (advance, claim, ruling window, set-aside payment) in four days. Each fixed a real gap found by walking a real import, but together they are the most complex part to audit.
- The faucet and the test token are demo scaffolding that lives beside the product contract.
- Two copies of the generated bindings (`app` and `scripts/scenarios`) must be kept in step by hand after every redeploy.

Not overengineered although it looks heavy: the exact maths module, the property test of conservation, and the mutation script.
