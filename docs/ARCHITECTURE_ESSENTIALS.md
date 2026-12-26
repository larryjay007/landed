# Architecture essentials

The decisions that must not be broken by a change. Full reasoning is in
[`ARCHITECTURE.md`](ARCHITECTURE.md). Update this file in the same change as any decision here.

## Roles (never swap them)

- **Contract:** the only authority over money; does all arithmetic; refuses anything the rules do not allow.
- **Receiver:** records counts. **Arbiter:** sets a quantity on a disputed count, never money. **Buyer / supplier:** accept, dispute, claim, cancel, reclaim, collect.
- **App:** builds transactions and has them signed by the visitor's wallet, or by test keys made in the browser for the demo, through one `Signer` interface; mirrors the rules to show only possible buttons; never calculates what is owed. It shows no amounts or buttons for an order in any token but the test dollar.

- **Clerk:** the model sorts a typed message and copies its numbers, and never writes a sentence a person sees. The page answers with prepared sentences. The clerk's account may only call `settle_receipt` and `withdraw`. Everything must keep working without it.

## Stack

Rust, `soroban-sdk 30.0.0`, `#![no_std]`, `stellar-cli 30` | `proptest` + `scripts/mutation_check.py` | React 19 + TypeScript + Vite + `@stellar/stellar-sdk 16` + Vitest | generated TypeScript bindings | Stellar testnet | optional clerk server (`app/server/`) with a free Gemini model.

## Invariants

1. **Exact integers.** Quantity in thousandths of a unit, price in base units per whole unit, `i128`, checked operations. No floating point anywhere. Overflow is an error.
2. **Payment is cumulative.** `payable = floor(min(settled, ordered) * price / 1000)`; pay `payable - paid_before`; round once on the running total, never per count; dust stays with the buyer.
3. **Conservation, after every call:** `paid + refunded + held == funded`. Earned-but-uncollected money counts as `paid` and as `unpaid`.
4. **Never pay more than ordered.** Over-delivery is recorded and pays only up to the ordered quantity.
5. **No one is paid on their own word.** An unanswered delivery claim pays nothing. A silent arbiter lets the receiver's count stand.
6. **Create and fund are one call.** An unfunded order cannot exist.
7. **Settle and withdraw are separate.** Finalising a count must never depend on whether the supplier can receive money. `withdraw` pays only the supplier.
8. **Roles are distinct:** the supplier is neither receiver nor arbiter; the arbiter is neither buyer, supplier nor receiver. The buyer may be the receiver and the app says what that means.
9. **Every state-changing function requires exactly the allowed role's signature,** and a test proves the refusal for each other role.
10. **Time boundaries do not overlap or leave a gap:** disputing is allowed while `now < recorded_at + window`, settling when `now >= recorded_at + window`. Test both boundary seconds.
11. **No admin key, no upgrade path, no function that moves money outside the rules above.**
12. **Every state change emits an event.**
13. **Run every new failure path on testnet, not only in unit tests.** Unit tests and simulation do not behave exactly like a real transaction.
14. **Storage entries must stay alive:** any new persistent entry extends its own life like orders do.
15. **`deployments/testnet.json` and the generated bindings change together** after a redeploy; the app and the scenario runner use both.
16. **Honest wording everywhere:** testnet only, unaudited, the test token is not USDC, the contract cannot see the goods, no claim of users or partners.
17. **No secrets in Git.** Demo keys are made in the visitor's browser and never leave it. The clerk's two secrets live only in its hosting settings.

## Where things live

| Need | Go to |
|---|---|
| a contract rule | `contracts/landed/src/lib.rs` (functions), `types.rs`, `error.rs`, `events.rs` |
| money arithmetic | `contracts/landed/src/math.rs` only |
| contract tests | `contracts/landed/src/test.rs`; money maths tests in `math.rs` |
| breaking the contract on purpose | `scripts/mutation_check.py` |
| the demo token and faucet | `contracts/faucet/` |
| a screen | `app/src/pages/` |
| talking to Stellar | `app/src/chain.ts` only |
| "who can do what now" in the app | `app/src/actions.ts` (mirrors the contract) |
| what the clerk says | `app/src/clerk/answers.ts`, and the words in `app/src/clerk/words/` |
| the clerk's server | `app/server/` |
| the recorded orders | `scripts/scenarios/run.ts` -> `deployments/scenarios.json` |
| deploying | `scripts/deploy-testnet.sh` -> `deployments/testnet.json` |

## Known limits that shape design

An order nobody calls is archived after about 7 days on testnet; it still reads, and the next transaction restores it at the caller's cost (tried with the clerk only). History comes from RPC events, kept about seven days. Testnet only. Unaudited. The app places one-line orders (the contract allows 20). With the real Varial extension, an order through a delivery claim to collect and take-back, and a cancel, have been clicked through; on 26 December a count, the supplier's dispute and the arbiter's decision were too. Tested only with our own test token.

## Changing a decision here

State the reason in the pull request, update this file and `ARCHITECTURE.md`, and tick or add the item in `ROADMAP.md`.
