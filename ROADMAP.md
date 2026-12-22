# Roadmap

All remaining work to take Landed from a working testnet prototype to a **100% ready** project.
Written 20 December 2026, five days after the project started.

> **Rule for every contribution: update this file in the same commit or pull request.**
> Tick the item you finished and date it, add any item you discovered, and move what you deferred.
> If your change touches no item here, say why on a line of its own in a commit message:
> `Roadmap: none - <reason>`. CI checks this (`scripts/check_roadmap.py`). The same rule is in
> `CLAUDE.md` and `README.md`.

## What "100% ready" means here

Not a bigger demo. A contract and app that an importer and a supplier could use with real money
after an independent review, and that a stranger can contribute to without asking us anything:

1. The contract has been reviewed by someone who did not write it, and every finding is fixed or explained.
2. It has been run with the token it will really be used with, not only our test token.
3. A long-lived order cannot silently become unreachable.
4. An order's whole history can be read at any time, not just for a week.
5. A person can use their own wallet, and orders can have several lines.
6. At least one real buyer and supplier have tried it and what they found is written down.

Status key: `[x]` done (dated), `[ ]` not started, `[~]` started. **Size:** S under half a day, M a day or two, L several days.

## Baseline (done 15 to 17 December 2026)

- [x] Contract `landed`: create, accept, cancel, count, claim, answer, dispute, rule, settle, reclaim, withdraw, reads, events
- [x] Exact money maths with a conservation invariant; property tests; a mutation script
- [x] Test token `TUSDC` and a faucet contract, so a visitor needs no human step
- [x] Deployment to testnet with recorded addresses and wasm hashes (`deployments/testnet.json`)
- [x] Ten scenarios run on testnet with every transaction hash (`deployments/scenarios.json`)
- [x] Web app in demo mode (accounts made in the browser, create an order, act as each of the four roles)
- [x] CI: fmt, clippy, contract tests, wasm build, app tests and build; actions and `stellar-cli` pinned
- [x] README with the trust model and what is not solved

---

## Phase 0: Hackathon submission (by 29 December 2026, 12:00)

Goal: a judge who clones the repository sees a working, honest, checkable project.

- [x] **0.1 (M)** A hosted link to the app (free static hosting), added to the README and the repository's homepage field. Done when: the link opens the app and a visitor completes scenario B in the browser. Done 2026-12-22: <https://larryjay007.github.io/landed/>; a 100-ordered, 92-counted order was completed on it.
- [x] **0.2 (S)** Make the repository description say what is true: the demo uses a test token, not USDC. Done when: the description and the README agree. Done 2026-12-22.
- [x] **0.3 (S)** Add topics to the repository (soroban, stellar, escrow, rust, smart-contracts). Done 2026-12-22.
- [x] **0.4 (M)** `npm run verify` (in `scripts/scenarios`): one command that re-reads the recorded scenarios from testnet and checks every figure in the README's table (FR-17). Done when: it passes, and changing a number in the README makes it fail. Done 2026-12-22.
- [~] **0.5 (S)** A fresh-clone test as a stranger: Linux/WSL and Windows, following only the README. Record what failed. 2026-12-22: fresh clone on Windows installs, tests and builds the app; fresh clone in WSL passes fmt, clippy and 100 tests and builds wasm identical to the deployed hashes. Left: a fresh-clone run of the scenarios.
- [ ] **0.6 (S)** Re-run `npm run scenarios` once more from the final commit; commit the output; confirm the README table matches.
- [ ] **0.7 (S)** Tag `v0.1.0` and write `CHANGELOG.md`.
- [ ] **0.8 (S)** Feature freeze on 27 December: after that, only fixes found by 0.5.
- [ ] **0.9 (S)** Submission text and, if time allows, a two-minute video (scenario B, the transaction on the explorer, the trust model in one sentence). The video uses a labelled synthetic voice.
- [ ] **0.10 (S)** Final read of the README against the chain: every address, hash and figure.

## Phase 1: Repository health

Goal: a contributor can understand, run and change the project with no help.

- [ ] **1.1 (S)** "Contributing" section in the README: how to run each part, the checks, and "update `ROADMAP.md`".
- [ ] **1.2 (S)** `CONTRIBUTING.md` and a pull request template that asks "ROADMAP.md updated?".
- [ ] **1.3 (S)** Issue templates (bug, feature).
- [ ] **1.4 (S)** `SECURITY.md`: how to report a vulnerability privately, what is in scope, and the plain statement that the contract is unaudited and testnet only.
- [ ] **1.5 (S)** Dependabot for Cargo, npm (two folders) and GitHub Actions. Its pull requests cannot update this file, so decide how the roadmap check (1.11) treats them.
- [ ] **1.6 (S)** A dependency policy for the contract: `cargo-deny` configuration and a CI step.
- [ ] **1.7 (S)** `.editorconfig` and a note on the toolchain versions (Rust, `stellar-cli 30`, Node 22) at the top of the README's "Check it".
- [ ] **1.8 (S)** A `docs/EVENTS.md` listing each event's fields and when it is emitted, checked against `events.rs`.
- [ ] **1.9 (S)** Document the Windows and WSL build route for contract contributors.
- [ ] **1.10 (S)** Review every public function's doc comment; add missing ones.
- [x] **1.11 (S)** A CI check that every contribution updates this file or says why not. Done 2026-12-20.

## Phase 2: Contract hardening

Goal: the contract is ready for an independent review. Every rule below is tested, mutation-checked and run on testnet if it can fail there.

- [ ] **2.1 (M)** **Storage expiry.** Decide and implement how a long-lived order stays reachable: a public function anyone can call to extend an order's life, or a documented restore step the app performs. Needs a design note in `docs/` first; changes the contract's version and requires a redeploy (see `CLAUDE.md` rule 8).
- [ ] **2.2 (S)** A test that reports an entry's remaining life after each function, to document exactly what extends what.
- [ ] **2.3 (M)** A test token with a transfer fee and one that reverts on a frozen account; write down and test what Landed does with each.
- [ ] **2.4 (M)** An order at its limits (20 lines, 40 counts, 10 claims): measure the resources a transaction uses on testnet and record them in the docs.
- [ ] **2.5 (S)** Audit table: every `require_auth` call, the role it demands, and the test that proves each refusal; add any missing test.
- [ ] **2.6 (S)** Audit table: every error code (1 to 29), the test that triggers it, and any code no test can reach.
- [ ] **2.7 (M)** Extend `scripts/mutation_check.py` with mutations for the time boundaries and for each refusal in 2.5; every new mutation must be killed.
- [ ] **2.8 (M)** A fuzz or property test of random sequences across several lines, several counts and every dispute outcome, asserting conservation and "never pays more than ordered".
- [ ] **2.9 (S)** What happens if the receiver or the arbiter loses their key: write it down and decide whether a role-replacement function is wanted (design note, no code).
- [ ] **2.10 (L)** An independent review of the contract by someone who did not write it; record the findings and their fixes in `docs/REVIEW.md`.

## Phase 3: The app

Goal: a real person can use it with their own wallet and a real order.

- [ ] **3.1 (L)** Connect a real wallet (FR-14). Needs a design note: which wallet kit, how the demo mode and wallet mode coexist, what is signed where.
- [ ] **3.2 (M)** Multi-line orders in `NewOrder` (FR-15), up to the contract's 20.
- [ ] **3.3 (M)** Restore an expired order from the app (FR-19), once 2.1 has decided how.
- [ ] **3.4 (M)** Read an order's history from the chain's state when events have expired (FR-18), so the page shows what happened, not only the current state.
- [ ] **3.5 (M)** An optional evidence fingerprint when recording a count: pick a file, hash it in the browser, send the hash, show it in the timeline (FR-10). The file never leaves the browser.
- [ ] **3.6 (S)** Plain messages for every contract error (a test that every error name has one).
- [ ] **3.7 (S)** A clear message and a retry when the public RPC, friendbot or the faucet is unreachable.
- [ ] **3.8 (S)** Mobile check of every page at 375 px, and fixes.
- [ ] **3.9 (S)** An accessibility pass: labels, focus order, contrast, keyboard use.
- [ ] **3.10 (S)** Show the contract and token addresses with explorer links on every order page.
- [ ] **3.11 (S)** A "copy link to this order" button.

## Phase 4: Operations

- [ ] **4.1 (M)** A deploy workflow for the app to free static hosting.
- [ ] **4.2 (M)** A CI check that the generated bindings match the contract's current interface.
- [ ] **4.3 (M)** A CI check that `deployments/testnet.json` names addresses that exist on testnet and a wasm hash that is on chain.
- [ ] **4.4 (S)** A manual workflow that re-runs the ten scenarios on testnet and uploads the result as an artifact.
- [ ] **4.5 (S)** A documented procedure for a redeploy (the four things that change together).
- [ ] **4.6 (M)** A mainnet readiness checklist in `docs/` (audit done, token chosen, limits chosen, who holds the receiver and arbiter roles). **No mainnet deployment is planned until Phase 2 item 2.10 is done.**
- [x] **4.7 (M)** Keep the testnet demo working while storage rent is high: `npm run keep-alive` pays the deployed contracts' rent ahead through a fee-bump, and the app says in plain words when a fee is too big to send. Done 2026-12-22.
- [ ] **4.8 (S)** Run `npm run keep-alive` again before the storage prepaid on 2026-12-22 runs low (by about 12 January 2027), or move to a scheduled workflow.
- [ ] **4.9 (M)** Decide whether the contract should keep extending its own code and instance to 500,000 ledgers on a caller's fee, or leave that to `keep-alive`. Needs a design note; changing it means a redeploy.

## Phase 5: Validation with real use

Goal: replace assumptions about the user with evidence. **No outreach is planned.** Evidence comes from public written problems, from checks anyone can repeat, and from a user who arrives on their own.

- [ ] **5.1 (M)** `docs/EVIDENCE.md`: public written sources on paying foreign suppliers in stablecoins and on delivery disputes, each with a link, a date and a one-line summary. Done when: at least five dated sources, or a plain note that fewer were found and what was searched.
- [ ] **5.2 (M)** Test with Circle's testnet USDC (it needs a human step to get): run scenarios A and J and write down the result.
- [ ] **5.3 (M)** Verify, with sources quoted, which anchors currently serve naira to and from Stellar USDC. Until then the README claims nothing.
- [ ] **5.4 (S)** `docs/CHOOSING_A_RECEIVER.md`: who a receiver can be (clearing agent, inspection company), what each trusts, when the buyer must not be their own receiver.
- [ ] **5.5 (S)** `docs/GLOSSARY.md`: each term as the product uses it.
- [ ] **5.6 (S)** Decide in writing whether a real buyer or supplier has appeared; if so, record what they asked for first.

## Phase 6: Release 1.0 (testnet)

- [ ] **6.1 (S)** Every Phase 2 and 3 item is ticked or deferred with a reason.
- [ ] **6.2 (S)** README, PRD, architecture, structure and essentials match the code, item by item.
- [ ] **6.3 (S)** Tag `v1.0.0`; write the changelog.

---

## Change log

Newest first. One line per contribution: date, what changed, which item(s), who or what.

- 2026-12-22: the app is published on GitHub Pages; the README is a full usage guide with screenshots, command-line steps and a contract reference. Items: 0.1, 0.2, 0.3 done, 0.5 started.
- 2026-12-22: testnet rent spike broke every order; added `keep-alive` (fee-bump rent prepayment) and a plain message in the app. Items: 4.7 added and done, 4.8 and 4.9 added.
- 2026-12-22: `npm run verify` re-reads the ten scenarios from testnet and checks the README's figures; its checks are tested in CI. Items: 0.4 done.
- 2026-12-20: CI now fails when a contribution neither updates this file nor gives a reason (`scripts/check_roadmap.py`, with tests). Items: 1.11 added and done; 1.5 gained a note.
- 2026-12-20: PRD, architecture, architecture essentials, project structure, `AGENTS.md`, `CLAUDE.md` and this roadmap written; no code changed. Items: baseline set, all others open.
