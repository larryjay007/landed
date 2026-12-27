<p align="center">
  <img src="app/public/logo.svg" width="88" height="88" alt="Landed logo: three cartons and the outline of a fourth that has not come">
</p>

<h1 align="center">Landed</h1>

<p align="center"><b>Lock the money for an order. Your supplier is paid for exactly what arrives.</b></p>

<p align="center">
  <a href="https://github.com/larryjay007/landed/actions/workflows/ci.yml"><img src="https://github.com/larryjay007/landed/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://landed-stellar.vercel.app/"><img src="https://img.shields.io/badge/demo-live-0f6b45" alt="Live demo"></a>
  <img src="https://img.shields.io/badge/network-Stellar%20testnet-blue" alt="Network: Stellar testnet">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-Apache--2.0-lightgrey" alt="Licence: Apache-2.0"></a>
</p>

<p align="center">
  <b><a href="https://landed-stellar.vercel.app/">Open the live demo</a></b> ·
  <b><a href="https://youtu.be/iNFO6nCMXwo">Watch the 2-minute video</a></b> ·
  <a href="#how-an-order-works">How it works</a> ·
  <a href="#see-it-on-testnet">Proof on testnet</a> ·
  <a href="#documentation">Documentation</a> ·
  <a href="ROADMAP.md">Roadmap</a>
</p>

![The home page: 100 panels ordered, 92 delivered, the supplier gets 9,200 and the buyer gets 800 back](docs/images/1-home.jpg)

## In one minute

**The problem.** An importer paying a foreign supplier in dollar stablecoins usually sends the money first and hopes
the goods come. If 92 panels arrive instead of 100, getting the difference back depends on the supplier's goodwill.

**What Landed does.** A contract on Stellar holds the money for the order. When the goods arrive, a person both sides
trust counts them. The contract pays the supplier for that count and returns the rest to the buyer.

> **Example.** 100 solar panels at 100 dollars each, so 10,000 is locked. 92 arrive.
> The supplier is paid **9,200** and the buyer gets **800** back.

**Who it is for.** Importers who pay suppliers abroad in dollar stablecoins, the suppliers they buy from, and the
clearing agent or inspector who counts the goods. It suits goods you can count: panels, bags, cartons.

| | Money sent ahead | With Landed |
|---|---|---|
| **Buyer**, when goods come short | Has to ask the supplier for the difference back | Pays only for what was counted; the rest returns |
| **Supplier**, before shipping | Holds only what has been sent so far | Sees the full amount locked, accepts, then ships. From then the buyer cannot cancel or take the money back before the deadline, and payment follows the count without the buyer's approval |

> [!IMPORTANT]
> Landed runs on Stellar testnet only and is not audited, so don't use it with real money. The test dollar (TUSDC) is
> not USDC. The contract cannot see the goods: it pays for what the receiver records.

## Start here

| If you have | Do this |
|---|---|
| **1 minute** | Open the [live demo](https://landed-stellar.vercel.app/) and look at the ten orders that already ran, each step linked to its transaction |
| **2 minutes** | Watch the [demo video](https://youtu.be/iNFO6nCMXwo): one order from locked money to refund |
| **5 minutes** | Press **Try the demo** and [play a whole order](#try-it-step-by-step). No wallet, no sign-up, no install |
| **10 minutes** | [Use your own wallet](#use-your-own-wallet), with four accounts |
| **A terminal** | [Check our claims](#check-our-claims) against the chain with one command, or [place an order from the command line](docs/CONTRACT.md#a-full-order-from-the-command-line) |

## Contents

- [How an order works](#how-an-order-works)
- [Try it, step by step](#try-it-step-by-step)
- [Use your own wallet](#use-your-own-wallet)
- [The clerk: where AI helps, and where it may not](#the-clerk-where-ai-helps-and-where-it-may-not)
- [Why Stellar](#why-stellar)
- [How it is built](#how-it-is-built)
- [See it on testnet](#see-it-on-testnet)
- [Check our claims](#check-our-claims)
- [What you have to trust, and what is not solved](#what-you-have-to-trust-and-what-is-not-solved)
- [Where this goes next](#where-this-goes-next)
- [Documentation](#documentation)

## How an order works

There are four people in an order.

| Who | In the demo | What they do |
|---|---|---|
| **Buyer** | Buyer | Locks the money, may dispute a count that is too high, takes back what did not arrive |
| **Supplier** | Supplier | Accepts, may dispute a count that is too low, claims an unrecorded delivery, collects |
| **Receiver** | Store keeper | Counts what arrived. A clearing agent, an inspector, a warehouse |
| **Arbiter** | Arbiter | Decides a disputed quantity. Cannot move or split money |

```mermaid
flowchart TD
    A[Buyer locks the money] --> B{Supplier accepts in time?}
    B -- no --> C[Buyer cancels and takes it all back]
    B -- yes --> D[Receiver counts what arrives]
    D --> E{Disputed within the window?}
    E -- no --> F[Count is settled]
    E -- yes --> G[Arbiter sets the quantity]
    G -- silent --> H[The receiver's count stands]
    G --> F
    H --> F
    F --> I[Supplier collects quantity x price]
    I --> J[After the deadline, buyer takes back the rest]
```

The rules that matter:

1. **The buyer locks the money** and names the supplier, the receiver and the arbiter. The order can offer an advance
   of up to half its value.
2. **The supplier accepts** before the accept-by time, and is paid the advance if there is one. Until then the buyer
   can cancel and take everything back.
3. **The receiver counts what arrives**, in as many loads as it takes.
4. **Either side can dispute a count** within an agreed window. If neither does, anyone can settle it. Deliveries pay
   off the advance first, so the supplier's total is the larger of the advance and the value of what arrived, and
   never more than the order.
5. **If there is a dispute, the arbiter sets the quantity.** If they say nothing in time, the receiver's count stands,
   so a silent arbiter cannot lock anyone's money forever.
6. **If goods arrive and nobody records them, the supplier claims the delivery.** The receiver has a window to answer.
   If they don't, the arbiter decides. If the arbiter doesn't either, nothing is paid: nobody is paid on their own
   word.
7. **The buyer takes back the rest** once the deadline has passed, plus one more window for a late claim.
8. **Settling and collecting are separate.** Finalising a count never depends on whether the supplier's account can
   receive money that day. The supplier collects with one call, which anyone may press but which pays only the
   supplier.

Every function, limit, event and error code: [`docs/CONTRACT.md`](docs/CONTRACT.md).

## Try it, step by step

Open **<https://landed-stellar.vercel.app/>**, press **Try the demo**, then **Set it up**. The page makes four testnet
accounts in your browser, which takes about twenty seconds, and you play all four people by switching tabs on the order
page. The keys stay in your browser.

**1. Place the order (buyer).** Keep the defaults and press **Lock the money**. "Demo: minutes" gives 4 minutes to
deliver, 1 minute to dispute a count and 2 minutes for the arbiter.

![Placing an order](docs/images/2-place-an-order.jpg)

**2. Accept it (supplier).** The page switches you to the supplier. Press **Accept**.

**3. Count what arrived (store keeper).** Type **92** and press **Record the count**. Or tell the clerk, in the box
lower down: "100 arrived but 8 are broken" gets you a **Record 92** button. Nothing is recorded until you press it.

![The clerk offers to record 92](docs/images/4-ask-the-clerk-to-count.jpg)

**4. Wait one minute.** The buyer or the supplier can press **Dispute it** in that time. Do nothing to let the count
stand.

**5. The supplier is paid.** About fifteen seconds after the minute is up, with nobody pressing anything, the clerk makes
the count final and the supplier has 9,200. If the clerk cannot be reached, the page gives you **Settle** and then
**Collect**, which do the same.

![The supplier has been paid for 92](docs/images/6-paid.jpg)

**6. Take back the rest (buyer).** When the delivery time and the claim window are over, press **Take it back** and
receive 800. Every amount on the page is read from the contract, and each step links to its transaction.

![A finished order](docs/images/7-finished.jpg)

<details>
<summary><b>The other three screens</b>: accepting, counting by hand, and the dispute window</summary>

![The supplier accepts](docs/images/3-supplier-accepts.jpg)
![The store keeper counts 92](docs/images/4-store-keeper-counts.jpg)
![Time to dispute](docs/images/5-time-to-dispute.jpg)

</details>

### Other things to try

Place another order and pick one:

| Try | How | What you should see |
|---|---|---|
| A dispute | After the store keeper's count, as the supplier or buyer press **Dispute it**, then as the arbiter **Decide** a number | The money follows the arbiter's number |
| A silent arbiter | Dispute, then wait two minutes without deciding | The store keeper's count stands and is paid |
| The clerk | Under **Ask about this order** pick a language and press a question, or type your own | An answer with this order's real figures, in that language |
| Forgotten delivery | As the supplier use **I delivered, and nobody counted it**, then answer as the store keeper | Paid only if someone other than the supplier confirms |
| An advance | Choose 30% up front when placing the order | The supplier is paid 3,000 on accepting; deliveries pay it off first |
| Cancel | Place an order and, before accepting, cancel as the buyer | The buyer gets everything back |

## Use your own wallet

For four real people, or four accounts of your own.

1. Install [Varial](https://varialwallet.com) (called Freighter until October 2026) and switch it to **Testnet**.
2. Collect the other three addresses (they start with `G`): your **supplier**, your **store keeper** and an
   **arbiter**.
3. Open [the app](https://landed-stellar.vercel.app/#/wallet), press **Connect wallet**, and follow the prompts:
   free test XLM for fees, adding the test dollar (TUSDC), and claiming some from the faucet.
4. Fill in the order, choose the time limits, and press **Lock the money**.
5. Press **Copy the link to this order** and send it to the other three. Each opens it, connects their own wallet,
   and sees only their own buttons.

**Before accepting, a supplier should open "Who is on this order"** and check the store keeper, the arbiter and the
deadline. Ship only after accepting.

**What has been tried with the real Varial extension on testnet:**

| Date | Order | What happened |
|---|---|---|
| 24 December 2026 | One order, start to finish | Accepted, the supplier claimed delivery, the store keeper answered 92 of 100, the supplier settled and collected 9,200, and the buyer took the last 800 back |
| 24 December 2026 | An order nobody accepted | The buyer cancelled it |
| 26 December 2026 | Order 84 | The store keeper recorded 92, the supplier disputed it, the arbiter decided 95 and 9,500 was paid |
| 27 December 2026 | Order 96 | Placed from the app's present address: the wallet connected and the buyer locked 10,000 |

A dispute raised by the **buyer** has not been tried with a wallet. The runs before
27 December used the app's earlier address, `larryjay007.github.io/landed`, which still works. Design: [`docs/WALLET.md`](docs/WALLET.md).

## The clerk: where AI helps, and where it may not

Each order page has a clerk. It answers questions about that order in six languages, turns a typed message into a count
to confirm, and settles and pays out when the time is up.

| The AI may | The AI may not |
|---|---|
| Sort a typed message: is this a question, or a count? | Write anything a person reads. Every answer was written in advance and filled with the order's real figures |
| Copy the numbers out of it ("100 arrived but 8 are broken") | Record a count. A person presses the button |
| | Decide a dispute, or decide what is owed |

The clerk's own account can only make the two calls the contract lets anyone make: settle a count whose time is up, and
send the supplier money that is already theirs. It is optional, and the app works without it.
Design and limits: [`docs/CLERK.md`](docs/CLERK.md).

![The clerk answering a typed question](docs/images/8-ask-the-clerk.jpg)

## Why Stellar

- **The contract holds the dollars itself.** A dollar token on Stellar can be locked by a contract and paid out by its
  rules, so neither side, nor we, have to be trusted with the money in between.
- **It costs very little.** All six transactions of scenario B below, from locking 10,000 to the last refund, cost about
  0.02 XLM in fees together on testnet. Mainnet fees can differ.
- **It is quick.** The chain closes a ledger about every five seconds, so a supplier is paid soon after a count is final.
- **Anyone can check it.** Every lock, count, decision and payment is a public transaction, which is how the table below
  can be verified by a stranger.

The contract accepts any token that follows Stellar's token standard. It has not yet been run with Circle's USDC
([roadmap 5.2](ROADMAP.md)).

## How it is built

```mermaid
flowchart TD
  A[Web app in the browser] -->|signed calls| R[Stellar testnet RPC]
  R --> C[Landed contract]
  C -->|moves the money| T[TUSDC token]
  F[Faucet contract] -->|test money| T
  A -.->|typed message, or an order number| K[The clerk, optional]
  K -.->|settle and pay out only| R
```

| Part | Built with | What it is responsible for |
|---|---|---|
| [**Contract**](contracts/landed) | Rust, `soroban-sdk` | The only authority over money. It holds it, checks who may act and when, and does all the arithmetic in whole numbers. No admin key, and it cannot be upgraded |
| [**Web app**](app) | React, TypeScript, Vite | Reads everything from the chain, with no database, and shows each person their own buttons. If it is wrong or out of date, the contract refuses |
| [**Clerk**](app/server) | Three small functions, a free Google AI model | Optional. Sorts typed messages, and finishes what is due |
| [**Checks**](scripts) | TypeScript, Python | Runs the ten orders on testnet, reads them back, and breaks the contract on purpose to prove the tests notice |

| Contract | Testnet address |
|---|---|
| Landed | [`CALRU72LEY6IPZD4YKE2O5CA5E6DPBIZMQDWU3CDUF4DMDZFKMJMSD2N`](https://stellar.expert/explorer/testnet/contract/CALRU72LEY6IPZD4YKE2O5CA5E6DPBIZMQDWU3CDUF4DMDZFKMJMSD2N) |
| TUSDC, the test token (not USDC, not Circle's) | [`CCMW6J2TGCJF35T6GPYU5MEOZNLWP2I2X6ABYCWBH65LBB4A7S7IJ5P3`](https://stellar.expert/explorer/testnet/contract/CCMW6J2TGCJF35T6GPYU5MEOZNLWP2I2X6ABYCWBH65LBB4A7S7IJ5P3) |
| Faucet for the test token | [`CDEQ7CKVRV4P4APPZU2YCEHA5FRFBXHHFXAFBNR2UODBFIOJPGFNRN7O`](https://stellar.expert/explorer/testnet/contract/CDEQ7CKVRV4P4APPZU2YCEHA5FRFBXHHFXAFBNR2UODBFIOJPGFNRN7O) |

Run it yourself: `npm --prefix app run demo` after cloning, or see [`docs/RUNNING.md`](docs/RUNNING.md). The full
design is in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## See it on testnet

These ten orders ran as real transactions on Stellar testnet on 26 December 2026. Each is for 100 panels at
100 TUSDC (a test token), with synthetic data.

| | What happened | Supplier received | Buyer got back |
|---|---|---:|---:|
| A | All 100 arrive | 10,000 | 0 |
| B | 30% advance on accepting, then 92 arrive | 9,200 | 800 |
| C | 60 arrive, then 40 | 10,000 | 0 |
| D | 90 counted, supplier disputes, arbiter says 95 | 9,500 | 500 |
| E | 105 arrive, 5 more than ordered | 10,000 | 0 |
| F | 90 counted, supplier disputes, arbiter never answers | 9,000 | 1,000 |
| G | 100 typed in, only 80 came, buyer disputes, arbiter says 80 | 8,000 | 2,000 |
| H | 100 arrive, receiver records nothing, supplier claims, arbiter confirms | 10,000 | 0 |
| I | Nothing came, supplier claims 100 anyway, nobody confirms | 0 | 10,000 |
| J | 92 arrive, supplier's account is limited to 1 dollar that day, they collect later | 9,200 | 800 |

Every step of each one, with its transaction hash, is in
[deployments/scenarios.json](deployments/scenarios.json) and on the [app's home page](https://landed-stellar.vercel.app/). Put a hash after
`https://stellar.expert/explorer/testnet/tx/` to see it.

## Check our claims

Nothing here asks you to take our word.

| Claim | Check it with | Takes |
|---|---|---|
| The table above is what happened on chain | `cd scripts/scenarios && npm ci && npm run verify` | about a minute |
| The ten scenarios work today | `cd scripts/scenarios && npm ci && npm run scenarios` | about twenty minutes |
| The contract behaves as described | `cargo test --workspace` | ten minutes the first time |
| The tests notice when the contract is broken | `python3 scripts/mutation_check.py` (55 deliberate breakages; fails if any goes unnoticed) | long |
| The app's logic | `cd app && npm ci && npm test` | under a minute |
| The deployed code is this code | `stellar contract build` and compare the wasm hashes | ten minutes |

`verify` reads every recorded transaction back from testnet, adds up what the token actually moved, and fails if the
buyer's lock, the supplier's money or the buyer's refund differs from the table. `scenarios` makes fresh accounts,
runs all ten, checks every balance, and rewrites `deployments/scenarios.json` with your transactions.

CI runs the Rust checks, the app's tests and build, the verifier's tests and a check that the roadmap is kept current.

## What you have to trust, and what is not solved

- **The contract cannot see the goods.** It enforces what the receiver records. Choose a receiver both sides trust,
  such as a clearing agent or an inspection company. If the buyer is their own receiver, the supplier is trusting
  the buyer's count.
- **Someone has to be watching.** The clerk settles and pays out, but it warns nobody, and with no order page open it acts only when a scheduled job runs, which can be hours apart. A wrong count stands if neither side disputes it in time, and a real delivery is
  not paid if the receiver and the arbiter both ignore the supplier's claim. Choose windows long enough for people
  to notice and answer: days, on a real order. The scenarios above use one minute so they finish.
- **An advance is at risk.** A supplier who accepts and never ships keeps it. That is the most a buyer can lose this
  way, and it is the buyer who chooses the size.
- **The arbiter is trusted** to rule fairly when they do rule.
- **The clerk's languages.** French, Arabic, Chinese, Yoruba and Nigerian Pidgin were written with AI help and no speaker
  has checked them yet. What you type to it is read by a free Google AI model, so do not type anything private.
- **Old orders are archived, not lost.** On testnet an order's storage lasts about 7 days from when it is placed. A call
  made on it after the first day or so pushes that to about 29 days. If it runs out the order still opens, and the next
  call brings it back, at the caller's cost. The clerk has done this; it has not been tried with a wallet.
- **Quantity only.** Landed does not judge quality. A receiver should count only the goods they accept.
- **Suppliers: accept first, then ship.** Before you accept, the buyer can cancel and take everything back. Before
  accepting, check the deadline and who the receiver and arbiter are: the contract lets the buyer be their own
  receiver, and it cannot tell whether a receiver or arbiter is the buyer's friend.
- **Late goods are not paid.** After the deadline plus one dispute window nothing more can be recorded or claimed.
  Agree a deadline with plenty of room for shipping delays.
- **Orders are public.** Line labels, prices, quantities and addresses can be read by anyone.
- **Getting dollars in and out** of Stellar from naira or another local currency is outside this project and not
  something we have verified.
- **Testnet only, unaudited.** Do not use it with real money.

**Not built yet:** placing an order with more than one item from the app (the contract supports 20; such orders do
display),
history older than the RPC keeps events (about seven days).
[`ROADMAP.md`](ROADMAP.md) lists everything that is left.

## Where this goes next

The demo shows one rule: pay for what arrived. Closing the gap to real trade means, in order: moving a deadline when
both sides agree, a release when the goods ship, keeping trade details private, and reminders so nobody misses a time
limit. None of these is built. [`ROADMAP.md`](ROADMAP.md#phase-7-from-demo-to-real-trade) has the full list, what each
needs, and what we decided against.

## Documentation

| Read | To learn |
|---|---|
| [`docs/CONTRACT.md`](docs/CONTRACT.md) | Every function, limit, event and error, and a full order from the command line |
| [`docs/RUNNING.md`](docs/RUNNING.md) | How to run the app, build the contract, and fix common problems |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | The design, the money maths and why each decision was made |
| [`docs/ARCHITECTURE_ESSENTIALS.md`](docs/ARCHITECTURE_ESSENTIALS.md) | The same in one page: the decisions not to break |
| [`docs/PRD.md`](docs/PRD.md) | Who Landed is for, what it must do, and what could break |
| [`docs/EDGE_CASES.md`](docs/EDGE_CASES.md) | What can go wrong, what happens, and the test that shows it |
| [`docs/WALLET.md`](docs/WALLET.md) | How using your own wallet works |
| [`docs/CLERK.md`](docs/CLERK.md) | How the clerk works, its limits, and privacy |
| [`docs/project_structure.md`](docs/project_structure.md) | Every folder, and where new things go |
| [`ROADMAP.md`](ROADMAP.md) | All remaining work, by phase |

**Contributing.** Every change updates [`ROADMAP.md`](ROADMAP.md), or says why not in a commit message
(`Roadmap: none - <reason>`). CI checks this. Coding agents start with [`AGENTS.md`](AGENTS.md) and
[`CLAUDE.md`](CLAUDE.md).

Built for [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail).

## Licence

Apache-2.0, see [LICENSE](LICENSE).
