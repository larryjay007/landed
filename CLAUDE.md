# CLAUDE.md

How a coding agent works in this repository. Read `AGENTS.md` first (one rule about how to build),
then this file, then `docs/ARCHITECTURE_ESSENTIALS.md` before changing any code.

## What this is

Landed is a Soroban contract on Stellar that locks the money for an order and pays the supplier
for exactly what a named receiver counts, plus a web app that lets anyone try it on testnet. What
it must do: `docs/PRD.md`. How it is built: `docs/ARCHITECTURE.md`. Where files go:
`docs/project_structure.md`.

## Keep ROADMAP.md up to date (every contribution, no exception)

`ROADMAP.md` lists all remaining work to reach 100% readiness, by phase. **Every change that
completes, starts, adds, removes or re-scopes a roadmap item must update `ROADMAP.md` in the same
commit or pull request.** Tick the item and date it, add the item you discovered, move what you
deferred. A change that touches no roadmap item says why on a line of its own in a commit message:
`Roadmap: none - <reason>`. CI enforces this with `scripts/check_roadmap.py`. If you change a file or
folder, update `docs/project_structure.md`; if you change a design decision, update
`docs/ARCHITECTURE_ESSENTIALS.md` and `docs/ARCHITECTURE.md`; if you change the contract's behaviour,
update the README's tables and `docs/PRD.md`.

## Commands

```bash
# contract (needs Rust with the wasm32v1-none target and stellar-cli 30)
cargo fmt --all --check
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo test --workspace --locked
stellar contract build

# break the contract on purpose; every mutation must be caught by a test
python3 scripts/mutation_check.py            # all of them, slow
python3 scripts/mutation_check.py rounding   # only those whose name contains "rounding"

# app (Node 22+)
cd app && npm install && npm test && npm run build
npm --prefix app run demo                    # opens the app in the browser

# ROADMAP.md updated, or a commit says why not (CI runs both)
python3 scripts/check_roadmap.py origin/main
python3 -m unittest discover -s scripts

# testnet (needs network; creates fresh accounts)
cd scripts/scenarios && npm install && npm run scenarios
npm --prefix scripts/scenarios run verify     # the README's figures against the chain
npm --prefix scripts/scenarios test           # the checker's own tests (no network)
npm --prefix scripts/scenarios run keep-alive # pay the deployed contracts' testnet storage rent ahead
bash scripts/deploy-testnet.sh               # your own deployment
```

`soroban-sdk 30` refuses to build with an older `stellar-cli`: install 30.0.1 or newer. The first
compile of the contract takes about ten minutes. On the author's Windows machine native `cargo test`
fails to link, so the contract is built and tested in WSL with a separate `CARGO_TARGET_DIR`; run
WSL scripts through a login shell.

## Rules that do not bend

1. **The contract is the only authority over money.** The app mirrors rules to show the right buttons; it never decides what is owed.
2. **Exact integer maths, only in `math.rs`.** No floating point, no unchecked operations, no per-count rounding. Every new formula gets example tests and a property test.
3. **Conservation:** `paid + refunded + held == funded` after every call. A change that could break it needs a test that fails when it does.
4. **No one is paid on their own word.** No admin key, no upgrade path, no function that moves money outside the documented rules.
5. **Every state-changing function requires exactly the allowed role** and a test proves each refusal. A new function ships with its refusal tests.
6. **Prove tests can fail.** Write the test first and see it fail, or add a mutation to `scripts/mutation_check.py` and watch it get killed. Run the whole suite, not a filter, before trusting a result.
7. **Run every new failure path on testnet,** not only in unit tests.
8. **A redeploy changes four things together:** `deployments/testnet.json`, both generated bindings folders, the README's addresses, and a fresh run of the scenarios. Never leave them out of step.
9. **Honest wording:** testnet only, unaudited, the test token is not USDC, the contract cannot see the goods, no claim of users, partners or traction. Every figure shown comes from the contract or from `deployments/scenarios.json`.
10. **No secrets in Git.** Demo keys are made in the visitor's browser and never leave it. Never commit `.env*`, `.stellar/` or a secret key.
11. **No mainnet, nothing that costs money, and nothing posted publicly without the owner's yes.**

## How to work

- **Understand before you build.** Read the code that does something similar. Follow its patterns.
- **Small, single-purpose commits** with a message that says what and why. No trailers that name an AI tool as author or co-author. Chain commands with `&&`, never `;`, so a failed test blocks the commit.
- **Do not add a dependency** without a reason written in the pull request.
- **Do not commit `PLAN.md`.** It is the author's private working plan and is excluded locally.
- **Wait for CI** before pushing again when its result matters; a new push cancels the running one.
- **Stop only the processes you started.** Run long builds in the background.

## When a feature does not fit

If you cannot build something cleanly in the existing structure, stop before writing it and say so,
with the refactor you would recommend (see `AGENTS.md`). Do not bolt it on.
