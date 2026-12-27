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
- [x] **0.6 (S)** Re-run `npm run scenarios` once more from the final commit; commit the output; confirm the README table matches. Done 2026-12-26: all ten ran and `verify` passed; run again only if the contract or the scenarios change.
- [ ] **0.7 (S)** Tag `v0.1.0` and write `CHANGELOG.md`.
- [ ] **0.8 (S)** Feature freeze on 27 December: after that, only fixes found by 0.5.
- [~] **0.9 (S)** Submission text and, if time allows, a two-minute video (scenario B, the transaction on the explorer, the trust model in one sentence). The video uses a labelled synthetic voice. 2026-12-27: video published and linked from the README; submission form not yet sent.
- [ ] **0.10 (S)** Final read of the README against the chain: every address, hash and figure.
- [x] **0.11 (S)** Retake the README's screenshots: they still show the wording from before 24 December. Done 2026-12-24, from order #73 on the live app.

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

- [~] **2.1 (M)** **Storage expiry.** Decide and implement how a long-lived order stays reachable: a public function anyone can call to extend an order's life, or a documented restore step the app performs. Needs a design note in `docs/` first; changes the contract's version and requires a redeploy (see `CLAUDE.md` rule 8). 2026-12-26: measured on testnet. A new entry lives 7 days, not the month the documents said; a call after the first day or so extends it to about 29 days; an expired order is restored by the next transaction (seen with the clerk). Left: try it with a wallet, measure the cost, and decide whether the contract or app needs any change at all.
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

- [x] **3.1 (L)** Connect a real wallet (FR-14). Needs a design note: which wallet kit, how the demo mode and wallet mode coexist, what is signed where. 2026-12-22: built with Varial (`docs/WALLET.md`) and run on testnet with a stand-in wallet. Done 2026-12-24: an order placed, accepted, delivery claimed and answered, settled and collected with the real extension (testnet order 71). The same day, take-back (order 71) and cancel (order 70). 2026-12-26: a count recorded by the store keeper, disputed by the supplier and decided by the arbiter (testnet order 84). Not yet tried with it: a dispute raised by the buyer.
- [ ] **3.2 (M)** Multi-line orders in `NewOrder` (FR-15), up to the contract's 20.
- [ ] **3.3 (M)** Restore an expired order from the app (FR-19), once 2.1 has decided how. 2026-12-26: the network restores an expired order on any transaction; left is to check that a wallet signs it cleanly.
- [ ] **3.4 (M)** Read an order's history from the chain's state when events have expired (FR-18), so the page shows what happened, not only the current state.
- [ ] **3.5 (M)** An optional evidence fingerprint when recording a count: pick a file, hash it in the browser, send the hash, show it in the timeline (FR-10). The file never leaves the browser.
- [x] **3.6 (S)** Plain messages for every contract error (a test that every error name has one). Done 2026-12-22, and a refusal by the token is no longer shown as a contract error with the same number.
- [ ] **3.7 (S)** A clear message and a retry when the public RPC, friendbot or the faucet is unreachable.
- [ ] **3.8 (S)** Mobile check of every page at 375 px, and fixes.
- [ ] **3.9 (S)** An accessibility pass: labels, focus order, contrast, keyboard use.
- [ ] **3.10 (S)** Show the contract and token addresses with explorer links on every order page.
- [x] **3.11 (S)** A "copy link to this order" button. Done 2026-12-22.
- [x] **3.12 (S)** Show no amounts and no buttons for an order that locks a token other than the test dollar, and name the item on every button when an order has several. Done 2026-12-22.
- [x] **3.13 (M)** Write down what can go wrong and what happens, with the evidence (`docs/EDGE_CASES.md`). Done 2026-12-22.
- [x] **3.14 (S)** Plain words for first-time visitors, from the first real wallet test: say which clock is running and for what, explain what each of the four people does, name the money the buyer can take back and when, and make the supplier's backup delivery claim look like a backup. Done 2026-12-24.

### Found by walking through the site (useful, not needed for the demo)

Noticed on 24 December, from the first real wallet test and a walk through the published site. None of these blocks
the demo. Do them after it.

- [ ] **3.15 (S)** Open an order by its number from the home page. Today you need the link, or you edit the address by hand.
- [ ] **3.16 (M)** "My orders": list the orders a connected wallet is part of, with its role and whose turn it is. Needs a way to read past what the events keep (3.4).
- [ ] **3.17 (S)** When it is someone else's turn, or the wallet is not on the order, say which account to switch to, by role and short address.
- [ ] **3.18 (S)** Right after locking the money, tell the buyer to send the link to the other three, and put the copy button there.
- [ ] **3.19 (S)** A cancelled order should end like a finished one: a plain closing line and a button to place another.
- [ ] **3.20 (S)** "No order has this id" offers only "Try again". Add a way back to the home page and to another order.
- [ ] **3.21 (S)** A few steps on the wallet page itself: install Varial, switch to Testnet, make the other accounts.
- [ ] **3.22 (S)** Say what TUSDC is where it first appears on the order page: a test dollar with no value.
- [ ] **3.23 (S)** Show the date as well as the time in an order's history.
- [ ] **3.24 (S)** Put the order number in the browser tab's title, so several tabs can be told apart.
- [x] **3.25 (S)** A tab icon, and a title, description and picture for when the link is shared. Done 2026-12-24: the logo is three cartons and the outline of a fourth, which is not paid for.
- [ ] **3.26 (M)** A simple phone screen for the store keeper who opens an order link: one question ("how many arrived?"), one number, one button.

## Phase 4: Operations

- [x] **4.1 (M)** A deploy workflow for the app to free static hosting. Done 2026-12-22 on GitHub Pages; since 2026-12-27 every push also publishes the app and the clerk together on Vercel, and CI builds them the same way.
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

## Phase 7: From demo to real trade

Goal: close what would stop a real importer and supplier from using Landed, one gap at a time. **Gap** means it follows
from the code or from how trade is commonly paid. **Idea** means it looks useful and nobody has asked for it yet; do
not build one without written evidence of demand. Items 7.1 to 7.4 change the contract, so decide each of them (build
or not) before the independent review (2.10), or the review has to be repeated. Each starts with a design note.

### The order itself

- [ ] **7.1 (M) Gap: late shipments.** Goods that arrive after the deadline plus one dispute window cannot be recorded or claimed, and the buyer can take the money back and keep the goods. Let buyer and supplier move the deadline later, **both signing**. Neither can do it alone, and it can never move earlier.
- [ ] **7.2 (L) Gap: payment at shipment.** Suppliers commonly quote [30% up front and 70% when the goods ship](https://statrys.com/blog/30-70-deposit). Landed offers up to 50% up front and the rest only on arrival, so the supplier carries the whole voyage. Add an optional share released when the buyer, or a shipping inspector the buyer names, confirms shipment with a fingerprint of the bill of lading. This moves risk back to the buyer, so it stays off unless the order asks for it.
- [ ] **7.3 (M) Gap: trade details are public.** Line labels, prices, quantities and addresses are readable by anyone, competitors included. Store a fingerprint of each label and keep the text off chain. Say plainly that amounts and addresses stay visible.
- [ ] **7.4 (M) Idea: pay the people who count and decide.** An optional fee for the receiver, and for the arbiter when they rule, agreed in the order. A clearing agent has no reason to do this for free.

### Around the order

- [~] **7.5 (M) Gap: someone has to be watching.** Do the steps anyone is allowed to do (`settle_receipt`, `withdraw`), and warn each person before their time runs out. No contract change. 2026-12-24: the clerk (7.17) does the first part for the newest 15 orders. Left: the warnings, every open order rather than the newest, and a schedule that runs on time (GitHub's runs were about 4 to 7 hours apart on 24 to 26 December).
- [ ] **7.6 (L) Gap: a wallet and XLM are a lot to ask of a store keeper.** After 3.1: passkey sign-in, with fees paid for them through [OpenZeppelin's Stellar Channels](https://developers.stellar.org/docs/tools/openzeppelin-relayer) (under a fair use policy). It needs an API key, which means a small server: the app has none today.
- [ ] **7.7 (M) Idea: fund an order from another chain.** A buyer holding USDC on Ethereum, Base or Solana brings it over with Circle's [CCTP, live on Stellar](https://stellar.org/blog/foundation-news/circle-cctp-is-live-on-stellar). After 5.2.
- [ ] **7.8 (M) Gap: cash in and out.** Once 5.3 has confirmed a service that turns USDC into naira and back, link the app to it, and only then say so in the README.

- [~] **7.12 (M) Gap: the supplier should see what they are agreeing to.** Before accepting, show the receiver, the arbiter, the deadline and the windows, and warn when the buyer is their own receiver. Decide whether the contract should refuse that (it allows it today). 2026-12-22: the order page shows all of this and warns. Left: the decision on refusing.

### AI as a helper

AI may prepare or explain. It never decides a quantity or moves money on its own authority.

- [x] **7.17 (L) The order clerk.** On the order page: answers questions in six languages, turns "92 came, 8 of them broken" into a "Record 84" button, and settles and pays out when the time is up. The model only sorts messages; the sentences are written in advance (`docs/CLERK.md`). 2026-12-24: built and tried on testnet from a local machine (orders 76 to 80), then hosted and tried on the live site (order 81: 84 counted, 8,400 paid with nothing pressed). Done 2026-12-24, with README screenshots from order #82.
- [ ] **7.18 (S) Have a speaker read each of the clerk's languages.** French, Arabic, Chinese, Yoruba and Nigerian Pidgin were written with AI help and the page says they are unchecked. Done when: each `readBySpeaker` in `app/src/clerk/words/` is true.
- [ ] **7.13 (M) Idea: read the supplier's invoice.** A photo or PDF of a proforma invoice fills in the order. The buyer checks every figure and signs.
- [ ] **7.14 (M) Idea: help the arbiter.** Put a dispute's counts, notes and photos into a short summary. The arbiter decides.
- [ ] **7.15 (L) Idea: a company's buying agent** that places orders up to a limit the company sets and the wallet enforces. Needs 3.1.

### What others could build on it

- [ ] **7.9 (M) Idea: a small client library**, so shipping or stock software can create orders and record counts. Start when someone outside this repository wants to use it.
- [ ] **7.10 (L) Idea: borrow against a locked order.** The money is visibly locked, so a supplier could point their payout at a factory or lender in exchange for working capital. Contract change.
- [ ] **7.11 (M) Idea: a supplier's track record**, from completed and disputed orders. Needs 3.4, and works against 7.3, so decide the two together.
- [ ] **7.16 (M) Idea: a fee, so the project can earn.** Not decided. Charged only on money that reaches a supplier. It changes the contract, so decide it before the independent review (2.10).

### Decided against

- Lending out the locked money to earn interest: it adds a way to lose it.
- A Landed token: the contract works with any Stellar token, and a new one solves nothing here.
- Letting a photo or a model set the quantity: a named person counts, and an arbiter decides disputes.
- An admin key or upgrade switch: nobody, including us, can move an order's money outside its rules.

---

## Change log

Newest first. One line per contribution: date, what changed, which item(s), who or what.

- 2026-12-27: the demo video is public and linked from the README. Item: 0.9 started.
- 2026-12-27: shorter README with a quick path for a visitor and why this is on Stellar; the contract reference and the build notes have their own pages; links point at the new address. Item: 0.5 (the README a stranger follows).
- 2026-12-27: the app is hosted at the same address as the clerk. Item: 4.1 done.
- 2026-12-26: ran the ten scenarios again on testnet and recorded the new transactions. Item: 0.6 done.
- 2026-12-26: the store keeper's count, a dispute and the arbiter's decision clicked through with the real wallet. Item: 3.1.
- 2026-12-26: said how often the clerk's scheduled job really runs. Item: 7.5.
- 2026-12-26: measured storage expiry on testnet and corrected the documents (7 days, not a month; an expired order is restored by the next call). Item: 2.1 started.
- 2026-12-24: retook the README's screenshots so they show the logo and the clerk. Item: 7.17 done.
- 2026-12-24: added a logo, a tab icon and the picture shown when the link is shared. Item: 3.25 done.
- 2026-12-24: the clerk's server is hosted and the live site uses it; README walkthrough updated. Item: 7.17.
- 2026-12-24: the order clerk: questions in six languages, a message turned into a count button, and automatic settling and payout. Items: 7.17 and 7.5 started, 7.18 added.
- 2026-12-24: drew a concept of the finished homepage; two things in it were not listed yet. Items: 3.26 and 7.16 added.
- 2026-12-24: cancel and take-back tried with the real wallet; fixed "Place another" sending a visitor with no wallet to the wallet page; listed what a walk through the site showed to be missing. Items: 0.11 and 3.15 to 3.25 added.
- 2026-12-24: first run with the real Varial wallet; clearer wording on the order page and home page for what it showed to be confusing. Items: 3.1 and 3.14 done.
- 2026-12-22: wallet mode; fixed a token refusal shown as "deadline passed" and another token shown as TUSDC; edge cases written down. Items: 3.1 and 7.12 started; 3.6, 3.11, 3.12, 3.13 done.
- 2026-12-22: added what the supplier must see before accepting, and three AI helper ideas for after the hackathon; README tells suppliers to accept before shipping. Items: 7.12 to 7.15 added.
- 2026-12-22: added Phase 7, the gaps between the demo and real trade and what could be built on top; README states the late-shipment and public-data limits. Items: 7.1 to 7.11 added.
- 2026-12-22: the app is published on GitHub Pages; the README is a full usage guide with screenshots, command-line steps and a contract reference. Items: 0.1, 0.2, 0.3 done, 0.5 started.
- 2026-12-22: testnet rent spike broke every order; added `keep-alive` (fee-bump rent prepayment) and a plain message in the app. Items: 4.7 added and done, 4.8 and 4.9 added.
- 2026-12-22: `npm run verify` re-reads the ten scenarios from testnet and checks the README's figures; its checks are tested in CI. Items: 0.4 done.
- 2026-12-20: CI now fails when a contribution neither updates this file nor gives a reason (`scripts/check_roadmap.py`, with tests). Items: 1.11 added and done; 1.5 gained a note.
- 2026-12-20: PRD, architecture, architecture essentials, project structure, `AGENTS.md`, `CLAUDE.md` and this roadmap written; no code changed. Items: baseline set, all others open.
