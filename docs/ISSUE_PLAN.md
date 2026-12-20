# Issue plan

A plan for turning `ROADMAP.md` into small, independent contributor issues. **No issue has been
created.** This file is the proposal: how many there are per phase, and what each one says.

## How every issue is written

Each issue stands alone: it can be picked up without waiting for any other. It carries a **phase
label** (`phase-1` ... `phase-5`), a **size label** and `good first issue`.

| Part | What it holds |
|---|---|
| **Title** | one outcome, in plain words |
| **Phase** | the phase and the roadmap item it serves |
| **Why it matters** | one or two sentences on what improves for a user or a contributor |
| **Where** | the exact files to read and change (checked to exist) |
| **Steps** | the smallest tasks, in order |
| **Done when** | what a reviewer can check without asking |
| **Not in this issue** | what to leave alone, so the change stays small |

Every issue ends with: *run the checks in `CLAUDE.md`* and *update `ROADMAP.md`*.

Sizes: **S** under half a day, **M** a day or two. Nothing larger is listed: an L item is split
first, or waits for a design note. **Contract changes are never in a first-time issue:** a change to
`lib.rs` alters the deployed behaviour and needs a redeploy, so those wait for a design note and the
owner. Issues that touch the contract's tests, docs or tooling only are safe to pick up.

## Counts

| Phase | Issues ready | Held back (and why) |
|---|---|---|
| 0 Hackathon submission | 0 | owner-only and time-bound; touches the final deployment |
| 1 Repository health | 10 | |
| 2 Contract hardening | 8 | storage-expiry design (2.1) and role replacement (2.9) need a design note; the independent review (2.10) is the owner's to commission |
| 3 The app | 8 | wallet mode (3.1) needs a design note; the restore step (3.3) waits on 2.1 |
| 4 Operations | 4 | the deploy workflow (4.1) needs the owner to choose the host; the mainnet checklist (4.6) waits on the review |
| 5 Validation | 5 | deciding whether a real user has appeared (5.6) is the owner's |
| 6 Release | 0 | owner-only |
| **Total** | **35** | |

---

## Phase 1: Repository health (10)

**P1-01 Add a "Contributing" section to the README** (S, 1.1). Where: `README.md`. Steps: how to run the contract tests, the app and the scenarios (copy from "Check it"), the toolchain versions, and "update `ROADMAP.md` in the same pull request". Done when: a stranger can follow it from a clean clone.

**P1-02 Add `CONTRIBUTING.md`** (S, 1.2). Where: new file at the root. Steps: how to pick an issue, one-purpose commits, no secrets, the checks from `CLAUDE.md`, the ROADMAP rule. Done when: the README links to it.

**P1-03 Add a pull request template** (S, 1.2). Where: `.github/pull_request_template.md`. Steps: "What changed", "How to check", checkboxes for tests, docs and "`ROADMAP.md` updated (or: touches no item)". Done when: a new pull request shows it.

**P1-04 Add bug and feature issue templates** (S, 1.3). Where: `.github/ISSUE_TEMPLATE/bug.yml` and `feature.yml`. Steps: fields for what happened, expected, steps, and a warning never to paste a secret key. Done when: "New issue" offers both.

**P1-05 Add `SECURITY.md`** (S, 1.4). Where: new file. Steps: say the contract is unaudited and testnet only; say how to report a vulnerability privately (GitHub's private reporting); say what is in scope. Done when: GitHub shows a "Security policy" tab. Not: claiming a bounty or an audit.

**P1-06 Add Dependabot** (S, 1.5). Where: `.github/dependabot.yml`. Steps: weekly updates for `cargo` (`/`), `npm` (`/app` and `/scripts/scenarios`) and `github-actions`. Done when: the file validates and the first update pull requests appear.

**P1-07 Add a dependency check for the contract** (S, 1.6). Where: new `deny.toml`, `.github/workflows/ci.yml`. Steps: add a `cargo-deny` configuration that checks advisories and licences; add a CI step pinned to a version; report-only first. Done when: it runs on main and its output is in the pull request.

**P1-08 Add `.editorconfig` and tool versions to the README** (S, 1.7). Where: new `.editorconfig`, `README.md`. Steps: indentation and line endings matching the existing files; list Rust, `stellar-cli 30` and Node 22 under "Check it". Done when: the existing files are unchanged by an editor following the config.

**P1-09 Write `docs/EVENTS.md`** (S, 1.8). Where: new file, reading `contracts/landed/src/events.rs`. Steps: for each of the 15 events, list its topics, its fields and the function that emits it; cite the line. Done when: every event in `events.rs` is listed and each statement is checked against the code.

**P1-10 Document the Windows and WSL build route** (S, 1.9). Where: new `docs/BUILD_WINDOWS.md`. Steps: why native `cargo test` can fail to link, the WSL route, the separate target folder, running scripts through a login shell. Done when: every command was run on a clean machine or the file says which were not.

## Phase 2: Contract hardening (8) — tests, tooling and docs only

**P2-01 Report an entry's remaining life after each function** (S, 2.2). Where: `contracts/landed/src/test.rs`. Steps: write a test that creates an order, then for each function that touches it reads the entry's remaining life and asserts the value; list the results in a comment. Done when: the test passes and states what extends what. Not: changing the contract.

**P2-02 Write a token with a transfer fee and test the contract with it** (M, 2.3). Where: `contracts/landed/src/test.rs`. Steps: a small test-only token that keeps a fee on each transfer; run create, accept and withdraw with it; write down what happens to the conservation invariant. Done when: the test documents the outcome (even if it shows a limitation). Not: changing the contract.

**P2-03 Write a token that reverts for a frozen account and test it** (M, 2.3). Where: `contracts/landed/src/test.rs`. Steps: a test-only token that refuses transfers to a flagged address; confirm the supplier's payment is set aside and collectable later; confirm the buyer's reclaim is not blocked. Done when: the test passes and mutation-checks if possible.

**P2-04 Measure an order at its limits** (M, 2.4). Where: `contracts/landed/src/test.rs`. Steps: build an order with 20 lines and drive it to 40 counts and 10 claims in a test; record the budget the test environment reports; write the numbers in `docs/LIMITS.md`. Done when: the numbers and the machine are written down. Not: running it on testnet.

**P2-05 Table every `require_auth` and its refusal test** (S, 2.5). Where: `contracts/landed/src/lib.rs`, `test.rs`, new `docs/AUTH.md`. Steps: list each state-changing function, the role it requires, and the test that proves another role is refused; add the missing tests. Done when: every function has a row and a test.

**P2-06 Table every error code and its test** (S, 2.6). Where: `contracts/landed/src/error.rs`, `test.rs`, new `docs/ERRORS.md`. Steps: list the 29 codes, the situation that raises each, and the test that triggers it; list any no test reaches. Done when: every code has a row, and unreachable ones are named.

**P2-07 Add mutations for the time boundaries** (M, 2.7). Where: `scripts/mutation_check.py`. Steps: read how existing mutations are written; add one per time boundary (dispute, settle, accept-by, deadline, reclaim, ruling, claim windows) that changes `<` to `<=` or the reverse; run them. Done when: every new mutation is caught, or the pull request names the test that is missing.

**P2-08 Add test vectors for the money maths** (S, 2.8). Where: `contracts/landed/src/math.rs`. Steps: add a table of hand-checked cases (quantity, ordered, price, expected) including rounding edges, a one-base-unit line, the maximums and an advance; each row with the arithmetic in a comment. Done when: the table passes and one row deliberately wrong makes it fail (shown in the pull request).

## Phase 3: The app (8)

**P3-01 Give every contract error a plain message** (S, 3.6). Where: `app/src/chain.ts` (`refusals`), `app/src/bindings/landed.ts`, a new test. Steps: list every error name in the generated bindings; write a plain sentence for each one missing; add a test that fails when an error has no message. Done when: the test passes and fails when a message is removed.

**P3-02 Show a clear message when testnet services are unreachable** (S, 3.7). Where: `app/src/chain.ts`, `app/src/pages/`. Steps: find where friendbot, the RPC and the faucet are called; show a plain message and a retry button when each fails. Done when: each failure was simulated in the browser and the message is quoted in the pull request.

**P3-03 Mobile check at 375 px** (S, 3.8). Where: `app/src/styles.css`, `app/src/pages/`. Steps: open every page at 375 px; list anything that overflows or cannot be tapped; fix it. Done when: screenshots before and after are in the pull request.

**P3-04 Accessibility pass** (S, 3.9). Where: `app/src/pages/`. Steps: run an automated scan (axe) on each page, fix labels, focus order and contrast issues it finds, and use the keyboard only to place an order. Done when: the scan's list is empty or the remainder is explained.

**P3-05 Show the contract and token addresses on every order page** (S, 3.10). Where: `app/src/pages/OrderPage.tsx`, `app/src/chain.ts` (the links already exist). Steps: add a small footer with both addresses, shortened, each a link to the explorer. Done when: the links open the right pages.

**P3-06 A "copy link to this order" button** (S, 3.11). Where: `app/src/pages/OrderPage.tsx`. Steps: a button that copies the page's address and says "Copied"; works with the keyboard. Done when: pasting the link in another tab opens the same order.

**P3-07 Optional evidence fingerprint on a count** (M, 3.5). Where: `app/src/pages/OrderPage.tsx`, `app/src/chain.ts` (the `evidence` argument is currently always unset), a new `app/src/hash.ts` with a test. Steps: a file picker on the count form; hash the file in the browser with SHA-256; pass the hash as `evidence`; show it in the timeline. Done when: the hash of a known file matches a command-line SHA-256 and the file never leaves the browser.

**P3-08 Allow up to five lines in a new order** (M, 3.2). Where: `app/src/pages/NewOrder.tsx`, `app/src/chain.ts`, `app/src/actions.ts`. Steps: an "add a line" button; each line has item, quantity, price; the total is computed from exact integers; send all lines in `create_order`. Done when: an order with three lines places on testnet and the order page shows three lines. Not: the order page's per-line controls beyond what already exists.

## Phase 4: Operations (4)

**P4-01 A check that the generated bindings match the contract** (M, 4.2). Where: `.github/workflows/ci.yml`, a small script in `scripts/`. Steps: build the wasm, regenerate the bindings into a temporary folder, compare with `app/src/bindings/` and `scripts/scenarios/bindings/`; fail with a clear message on any difference. Done when: it passes on main and fails when a binding file is edited by hand.

**P4-02 A check that `deployments/testnet.json` names real addresses** (M, 4.3). Where: a script in `scripts/`, `.github/workflows/ci.yml`. Steps: read the file; ask the testnet RPC whether each contract exists and whether its wasm hash is the one recorded. Done when: it passes today and fails when an address is changed.

**P4-03 A manual workflow that re-runs the ten scenarios** (S, 4.4). Where: new `.github/workflows/scenarios.yml`. Steps: `workflow_dispatch` only; run `npm run scenarios`; upload `deployments/scenarios.json` as an artifact; never commit from the workflow. Done when: a manual run produces the artifact.

**P4-04 Write the redeploy procedure** (S, 4.5). Where: new `docs/REDEPLOY.md`. Steps: the four things that change together (`deployments/testnet.json`, both bindings folders, the README's addresses, a fresh scenario run), in order, with the exact commands. Done when: every command in it was run.

## Phase 5: Validation (5)

**P5-01 Collect public evidence** (M, 5.1). Where: new `docs/EVIDENCE.md`. Steps: find public written sources about paying foreign suppliers in stablecoins and about delivery disputes in import trade; for each give the link, the date and a one-line summary in your own words. Done when: at least five dated sources are listed, or the file says plainly that fewer were found and what was searched.

**P5-02 Test with Circle's testnet USDC** (M, 5.2). Where: `scripts/scenarios/`, new `docs/CIRCLE_USDC.md`. Steps: get testnet USDC from Circle's faucet; run scenarios A and J against it; record the transactions and anything that behaved differently. Done when: the result is written down, including failure.

**P5-03 Find which anchors serve naira on Stellar** (M, 5.3). Where: new `docs/RAMPS.md`. Steps: for each candidate anchor, record its published support for naira and Stellar USDC, with a link and a date; mark anything not confirmed as not confirmed. Done when: every claim has a source, and the README still claims nothing it cannot back.

**P5-04 Write "choosing a receiver"** (S, 5.4). Where: new `docs/CHOOSING_A_RECEIVER.md`. Steps: who a receiver can be, what each option means for the supplier's trust, when the buyer must not be their own receiver, and what the arbiter's role is. Done when: it matches the README's trust model and adds nothing the contract does not enforce.

**P5-05 Write the glossary** (S, 5.5). Where: new `docs/GLOSSARY.md`. Steps: order, count, claim, dispute, ruling, advance, settle, withdraw, held, set aside, in one or two sentences each, in the app's words. Done when: each term matches the wording in `app/src/pages/`.

---

## Held back, and what they need

| Item | Needs |
|---|---|
| Storage expiry (2.1) and the restore step (3.3) | a design note: extend function or app-side restore; a contract change and redeploy |
| Role replacement (2.9) | a design note on what stays trustless |
| Independent review (2.10) | the owner commissions it |
| Wallet mode (3.1) | a design note on the wallet kit and how demo mode coexists |
| History beyond the RPC's retention (3.4) | a design note on reading state versus indexing |
| Deploy to hosting (4.1) | the owner chooses the host |
| Mainnet checklist (4.6) | the review first |
| Everything in Phases 0 and 6 | the owner |
