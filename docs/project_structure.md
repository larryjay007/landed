# Project structure

The repository as it is on 24 December 2026. Update this file in the same change as any file or
folder is added, moved or removed.

```
landed/
  README.md                       what it is, how to try it, what is verified, what you must trust
  AGENTS.md                       the rule every coding agent follows
  CLAUDE.md                       how a coding agent works in this repository
  ROADMAP.md                      the remaining work, by phase; updated by every contribution
  LICENSE                         Apache-2.0
  Cargo.toml  Cargo.lock          Rust workspace (members: contracts/*), release profile for small wasm
  .gitattributes  .gitignore

  contracts/
    landed/                       the product contract
      Cargo.toml
      src/
        lib.rs                    every public function and the storage helpers
        types.rs                  Terms, LineSpec, Line, Order, Receipt, states, limits
        error.rs                  the 29 error codes
        events.rs                 the 15 event types
        math.rs                   all money arithmetic (exact, checked) + its property tests
        test.rs                   contract tests, scenarios, auth tests, boundary tests, a property test
    faucet/                       demo only: gives a test-token balance, one claim per address
      src/lib.rs  src/test.rs

  app/                            the web app (React + TypeScript + Vite) and the clerk's optional server
    package.json  vite.config.ts  tsconfig.json  index.html
    vite.clerk.config.ts  vercel.json   how the app and the clerk's server are built and hosted
    public/                       copied into the site as they are: logo.svg, icon.svg (small sizes),
                                  card.png (shown when the link is shared)
    server/                       the clerk's server: main.ts wires it, handler.ts answers requests,
                                  understand.ts asks the model, finish.ts settles and pays out,
                                  node.ts, local.mjs and pack.mjs run and package it; server.test.ts
    src/
      main.tsx                    mounts the app, hash routes (#/, #/try, #/wallet, orders)
      chain.ts                    ALL contact with Stellar: reads, transactions, events, friendbot, faucet
      actions.ts                  who can do what to an order right now (mirrors the contract)
      money.ts                    exact amount formatting from integers
      errors.ts                   plain words for network and SDK failures
      demo.ts                     four test accounts made in the browser
      wallet.ts                   connecting and signing with the Varial wallet
      terms.ts                    order form checks, wallet time limits, small formatting
      fixtures/                   refusals recorded on testnet, used by errors.test.ts
      clerk/                      the clerk on the order page (docs/CLERK.md)
        Clerk.tsx                 the box people type in
        understanding.ts          what a message can mean, and the checks on what the model returns
        answers.ts                which sentences answer it, from the order's facts
        words/                    those sentences, one file per language
        due.ts                    what can be finished without anyone deciding
        client.ts  useFinishing.ts  asking the server, and going on without it
        understanding.test.ts  answers.test.ts
      bindings/                   generated contract clients (do not edit by hand)
      pages/                      Home.tsx  NewOrder.tsx  WalletOrder.tsx  OrderPage.tsx
                                  Terms.tsx (who is on an order)  Wallet.tsx (connect, prepare an account)
      styles.css
      actions.test.ts  money.test.ts  errors.test.ts  terms.test.ts

  scripts/
    deploy-testnet.sh             deploys the contract, the test token and the faucet; writes deployments/testnet.json
    mutation_check.py             breaks the contract on purpose; every mutation must be caught by a test
    check_roadmap.py              fails when a contribution neither updates ROADMAP.md nor says why
    test_check_roadmap.py         its tests, run against throwaway git repositories
    scenarios/                    runs the ten orders on testnet and records every transaction
      run.ts  bindings/  package.json
      verify.ts                   re-reads the recorded transactions and checks the README (npm run verify)
      verify-checks.ts            the checks verify.ts applies, with no network
      verify-checks.test.ts       their tests (npm test, run in CI)
      keep-alive.ts               pays the deployed contracts' storage rent ahead (npm run keep-alive)
      big-fee.ts, big-fee.test.ts sends a fee too big for an ordinary transaction, as a fee-bump

  deployments/
    testnet.json                  contract ids, wasm hashes, token, source of truth
    scenarios.json                the ten orders with every transaction hash

  docs/
    PRD.md                        what the product is, for whom, what it must do
    images/                       the screenshots the README uses
    ARCHITECTURE.md               the design in full
    ARCHITECTURE_ESSENTIALS.md    the decisions an agent must not break (one page)
    WALLET.md                     design note for using your own wallet
    CLERK.md                      design note for the clerk: what it may and may never do
    EDGE_CASES.md                 what can go wrong, what happens, and the evidence
    CONTRACT.md                   every function, limit, event and error; an order from the command line
    RUNNING.md                    running the app, building the contract, troubleshooting
    project_structure.md          this file
    ISSUE_PLAN.md                 the phase-by-phase plan for contributor issues (none created)

  .github/workflows/ci.yml        roadmap check; fmt, clippy, tests, wasm build; verifier tests; app tests and build
  .github/workflows/clerk.yml     asks the clerk on a schedule to finish what is due
  .github/workflows/pages.yml     builds the app and publishes a second copy on GitHub Pages
```

## Not in Git (by design)

`PLAN.md` (the author's private working plan, excluded locally), `target/`, `node_modules/`,
`app/dist/`, `app/dist-clerk/`, `app/.vercel/`, `test_snapshots/`, `proptest-regressions/` (the property tests write failing inputs
there; they are ignored), `.env*`.

## Where a new thing goes

| Adding | Put it in |
|---|---|
| a contract function | `lib.rs`, its types in `types.rs`, errors in `error.rs`, an event in `events.rs`, tests in `test.rs` including a refusal for every wrong role; any arithmetic in `math.rs` |
| a contract rule that changes behaviour | a new mutation in `scripts/mutation_check.py` that the new tests kill |
| a redeploy | `scripts/deploy-testnet.sh`, then regenerate both bindings folders, then re-run the scenarios |
| a screen | `app/src/pages/`; contact with Stellar only through `chain.ts`; amounts only through `money.ts` |
| a rule the app needs to know | `actions.ts`, with a test |
| a language for the clerk | copy `app/src/clerk/words/en.ts`, translate it, list it in `index.ts`; the tests find anything missing |
| a recorded scenario | `scripts/scenarios/run.ts`, then `deployments/scenarios.json` and the README table |
