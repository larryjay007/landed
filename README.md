<img src="app/public/logo.svg" width="72" height="72" alt="Landed logo: three cartons and the outline of a fourth that has not come">

# Landed

**Lock the money for an order. Your supplier is paid for exactly what arrives.**

[![CI](https://github.com/larryjay007/landed/actions/workflows/ci.yml/badge.svg)](https://github.com/larryjay007/landed/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/demo-live-0f6b45)](https://larryjay007.github.io/landed/)
![Network](https://img.shields.io/badge/network-Stellar%20testnet-blue)
![Licence](https://img.shields.io/badge/licence-Apache--2.0-lightgrey)

**What it does.** A contract on Stellar holds the money for an order of goods. When they arrive, a person both sides
trust counts them. The contract pays the supplier for that count and returns the rest to the buyer.

**Who it is for.** Importers who pay suppliers abroad in dollar stablecoins, the suppliers they buy from, and the
clearing agent or inspector who counts the goods. It suits goods you can count: panels, bags, cartons.

[Live demo](https://larryjay007.github.io/landed/) · [Use your own wallet](#use-your-own-wallet) · [See it on testnet](#see-it-on-testnet) · [Check our claims](#check-our-claims) · [How it is built](#how-it-is-built) · [Roadmap](ROADMAP.md)

> [!IMPORTANT]
> Landed runs on Stellar testnet only and is not audited, so don't use it with real money. The test dollar (TUSDC) is
> not USDC. The contract cannot see the goods: it pays for what the receiver records.

**Why it is useful.**

| | Money sent ahead | With Landed |
|---|---|---|
| **Buyer**, when goods come short | Has to ask the supplier for the difference back | Pays only for what was counted; the rest returns |
| **Supplier**, before shipping | Holds only what has been sent so far | Accepts the order, then ships. From then the buyer cannot cancel or take the money back before the deadline, and payment follows the count without the buyer's approval |

### [Open the live demo](https://larryjay007.github.io/landed/)

There are two ways to use it, both on Stellar testnet with a test token and no real money:

- **The demo**, with no wallet. The page makes four test accounts in your browser and signs for them, so one person
  plays every role in about five minutes.
- **[Your own wallet](#use-your-own-wallet)** (Varial, formerly Freighter). Four people, each on their own device,
  each signing their own steps.

![The demo's home page](docs/images/1-home.jpg)

## Contents

- [The problem](#the-problem)
- [How an order works](#how-an-order-works)
- [Use the demo, step by step](#use-the-demo-step-by-step)
- [Use your own wallet](#use-your-own-wallet)
- [Run it on your machine](#run-it-on-your-machine)
- [How it is built](#how-it-is-built)
- [Use the contract from the command line](#use-the-contract-from-the-command-line)
- [Contract reference](#contract-reference)
- [See it on testnet](#see-it-on-testnet)
- [Check our claims](#check-our-claims)
- [What you have to trust, and what is not solved](#what-you-have-to-trust-and-what-is-not-solved)
- [Where this goes next](#where-this-goes-next)
- [Troubleshooting](#troubleshooting)
- [How the repository is laid out](#how-the-repository-is-laid-out)

## The problem

An importer paying a foreign supplier in dollar stablecoins usually sends the money first and hopes the goods come.
If 92 panels arrive instead of 100, getting the difference back depends on the supplier's goodwill.

> **Example.** 100 solar panels at 100 dollars each, so 10,000 is locked. 92 panels arrive. The supplier is paid
> 9,200 and the buyer gets 800 back.

Built for [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail).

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

## Use the demo, step by step

Open **<https://larryjay007.github.io/landed/>**. You play all four people in one browser tab by switching tabs on the
order page.

### 1. Set it up

Press **Try the demo**, then **Set it up**. The page makes four testnet accounts in your browser and gives the
buyer test dollars (TUSDC, a test token with no value). It takes about twenty seconds. The keys stay in your browser.

### 2. Place the order (you are the buyer)

Keep the defaults or change them, then press **Lock the money**. "Demo: minutes" gives 4 minutes to deliver, 1 minute
to dispute a count and 2 minutes for the arbiter.

![Placing an order](docs/images/2-place-an-order.jpg)

### 3. Accept it (supplier)

The page switches you to the supplier. Press **Accept**.

![The supplier accepts](docs/images/3-supplier-accepts.jpg)

### 4. Count what arrived (store keeper)

Type **92** and press **Record the count**. Or tell the clerk, in the box lower down: "100 arrived but 8 are broken"
gets you a **Record 92** button. Nothing is recorded until you press it.

![The store keeper counts 92](docs/images/4-store-keeper-counts.jpg)

![The clerk offers to record 92](docs/images/4-ask-the-clerk-to-count.jpg)

### 5. The dispute window

For one minute the buyer or the supplier can press **Dispute it**. Do nothing to let the count stand.

![Time to dispute](docs/images/5-time-to-dispute.jpg)

### 6. The supplier is paid

When the minute is up the clerk makes the count final and sends the money. Wait about fifteen seconds and press nothing:
the supplier now has 9,200. If the clerk cannot be reached, the page gives you **Settle** and then **Collect**, which do
the same.

![The supplier has been paid for 92](docs/images/6-paid.jpg)

### 7. Take back the rest (buyer)

When the delivery time and the claim window are over, the buyer presses **Take it back** and receives 800. Every
amount on the page is read from the contract, and each step links to its transaction on the explorer.

![A finished order](docs/images/7-finished.jpg)

### Other things to try

Place another order and pick one.

| Try | How | What you should see |
|---|---|---|
| A dispute | After the store keeper's count, as the supplier or buyer press **Dispute it**, then as the arbiter **Decide** a number | The money follows the arbiter's number |
| A silent arbiter | Dispute, then wait two minutes without deciding | The store keeper's count stands and is paid |
| The clerk | Under **Ask about this order** pick a language and press a question, or type your own | An answer with this order's real figures, in that language |
| Forgotten delivery | As the supplier use **I delivered, and nobody counted it**, then answer as the store keeper | Paid only if someone other than the supplier confirms |
| An advance | Choose 30% up front when placing the order | The supplier is paid 3,000 on accepting; deliveries pay it off first |
| Cancel | Place an order and, before accepting, cancel as the buyer | The buyer gets everything back |

![The clerk answering a typed question](docs/images/8-ask-the-clerk.jpg)

## Use your own wallet

For four real people, or four accounts of your own.

1. Install [Varial](https://varialwallet.com) (called Freighter until October 2026) and switch it to **Testnet**.
2. Collect the other three addresses (they start with `G`): your **supplier**, your **store keeper** and an
   **arbiter**.
3. Open [the app](https://larryjay007.github.io/landed/#/wallet), press **Connect wallet**, and follow the prompts:
   free test XLM for fees, adding the test dollar (TUSDC), and claiming some from the faucet.
4. Fill in the order, choose the time limits, and press **Lock the money**.
5. Press **Copy the link to this order** and send it to the other three. Each opens it, connects their own wallet,
   and sees only their own buttons.

**Before accepting, a supplier should open "Who is on this order"** and check the store keeper, the arbiter and the
deadline. Ship only after accepting.

This mode has been used on testnet with the real Varial extension: on 24 December an order was placed and accepted,
the supplier claimed delivery, the store keeper answered that 92 of 100 had arrived, and the supplier settled and
collected 9,200. The buyer also took the last 800 back, and cancelled a second order that nobody
accepted. On 26 December (order 84) the store keeper recorded 92, the supplier disputed it, the arbiter decided 95 and 9,500 was paid. A dispute raised by the buyer has not been tried with it. Design: [`docs/WALLET.md`](docs/WALLET.md). Every case it handles, and every
one it does not: [`docs/EDGE_CASES.md`](docs/EDGE_CASES.md).

## How it is built

```mermaid
flowchart LR
  A[Web app in the browser] -->|signed calls| R[Stellar testnet RPC]
  R --> C[Landed contract]
  C -->|moves the money| T[TUSDC token]
  F[Faucet contract] -->|test money| T
```

- **The contract is the only authority over money.** It holds it, checks who may act and when, and does all the
  arithmetic in whole numbers. It has no admin key and cannot be upgraded.
- **The app needs no server or database.** It reads everything from the chain, and follows the rules only so that it
  shows the right buttons. If it is wrong or out of date, the contract refuses.
- **The clerk is optional.** It answers questions about an order in six languages with sentences written in advance. A
  small server ([`app/server`](app/server)) lets it also read typed messages with a free AI model, and settle and pay out
  when the time is up. The model only sorts a message: it never writes to people, counts goods or decides anything.
  Design and limits: [`docs/CLERK.md`](docs/CLERK.md).
- **Built with** Rust and `soroban-sdk` for the contract, and React, TypeScript and Vite for the app.

The full design is in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Run it on your machine

### What you need

| To | You need |
|---|---|
| Run the web app and its tests | Node 22 or newer, Git |
| Run the scenarios and `verify` | Node 22 or newer |
| Build and test the contract | Rust with the `wasm32v1-none` target, [`stellar-cli`](https://developers.stellar.org/docs/tools/cli) 30.0.1 or newer |

```sh
git clone https://github.com/larryjay007/landed
cd landed
```

### The web app

```sh
npm --prefix app run demo
```

It installs the app and opens it in your browser. No environment variables, no keys.

### The contract

```sh
rustup target add wasm32v1-none
cargo test --workspace
stellar contract build
```

The first compile takes about ten minutes. 100 tests (96 for Landed, 4 for the faucet).

**The build matches the deployed contract.** On 22 December 2026 a fresh clone built with `stellar-cli 30.0.1`
produced wasm with exactly the hashes recorded in [`deployments/testnet.json`](deployments/testnet.json), so what you
read here is what runs on testnet. `stellar contract build` prints the hash; compare it yourself.

On Windows, build the contract inside WSL: a native `cargo test` fails to link.

## Use the contract from the command line

You do not need the web app. This places one order against the deployed contract with `stellar-cli`. It takes about
seven minutes, most of it waiting for the time limits. The commands use a POSIX shell (Linux, macOS or WSL).

**1. Four accounts, funded by friendbot.**

```sh
for who in buyer supplier keeper arbiter; do
  stellar keys generate $who --network testnet --fund
done

LANDED=CALRU72LEY6IPZD4YKE2O5CA5E6DPBIZMQDWU3CDUF4DMDZFKMJMSD2N
TOKEN=CCMW6J2TGCJF35T6GPYU5MEOZNLWP2I2X6ABYCWBH65LBB4A7S7IJ5P3
FAUCET=CDEQ7CKVRV4P4APPZU2YCEHA5FRFBXHHFXAFBNR2UODBFIOJPGFNRN7O
ASSET=TUSDC:GCFXNO4YBC2U4FYFZRK5KKVK5HUSFLLBZHJAOK3EX7MMT7EZETEWPI7I
```

If you already have keys with these names, use different names. Friendbot is sometimes busy: if a line says
`Unable to fund account`, run `stellar keys fund <name> --network testnet` for that name before going on, or a later
step will say `Account not found`.

**2. Let the buyer and supplier hold the test token, and give the buyer some.**

```sh
stellar tx new change-trust --source-account buyer    --line $ASSET --network testnet
stellar tx new change-trust --source-account supplier --line $ASSET --network testnet
stellar contract invoke --id $FAUCET --source-account buyer --network testnet -- claim --to buyer
```

**3. Lock the money** for 100 panels at 100 TUSDC. Quantities are in thousandths of a unit, so 100 panels is
`100000`. Prices are per whole unit in the token's smallest unit (7 decimals), so 100 TUSDC is `1000000000`.

```sh
DEADLINE=$(($(date +%s) + 300))
ORDER=$(stellar contract invoke --id $LANDED --source-account buyer --network testnet -- create_order \
  --buyer buyer --supplier supplier --receiver keeper --arbiter arbiter --token $TOKEN \
  --lines '[{"label":"Solar panel, 550 W","qty_ordered":"100000","unit_price":"1000000000"}]' \
  --terms "{\"deadline\":$DEADLINE,\"accept_by\":$DEADLINE,\"dispute_window\":60,\"ruling_window\":60,\"advance_bps\":0}" | tr -d '"')
echo "order $ORDER"
```

**4. Accept, count 92, wait out the dispute window, settle and collect.**

```sh
stellar contract invoke --id $LANDED --source-account supplier --network testnet -- accept --order_id $ORDER
RECEIPT=$(stellar contract invoke --id $LANDED --source-account keeper --network testnet -- record_receipt --order_id $ORDER --line 0 --qty 92000)
sleep 75
stellar contract invoke --id $LANDED --source-account keeper --network testnet -- settle_receipt --order_id $ORDER --receipt $RECEIPT
stellar contract invoke --id $LANDED --source-account supplier --network testnet -- withdraw --order_id $ORDER
```

**5. After the deadline and the claim window, take back the rest, and read the order.**

```sh
sleep $((DEADLINE + 75 - $(date +%s)))
stellar contract invoke --id $LANDED --source-account buyer --network testnet -- reclaim --order_id $ORDER
stellar contract invoke --id $LANDED --source-account buyer --network testnet -- get_order --order_id $ORDER
```

The order shows `paid` 9,200 and `refunded` 800 (in smallest units: `92000000000` and `8000000000`).

## Contract reference

Contract source: [`contracts/landed/src`](contracts/landed/src). Addresses:

| Contract | Testnet address |
|---|---|
| Landed | [`CALRU72LEY6IPZD4YKE2O5CA5E6DPBIZMQDWU3CDUF4DMDZFKMJMSD2N`](https://stellar.expert/explorer/testnet/contract/CALRU72LEY6IPZD4YKE2O5CA5E6DPBIZMQDWU3CDUF4DMDZFKMJMSD2N) |
| TUSDC, the test token (not USDC, not Circle's) | [`CCMW6J2TGCJF35T6GPYU5MEOZNLWP2I2X6ABYCWBH65LBB4A7S7IJ5P3`](https://stellar.expert/explorer/testnet/contract/CCMW6J2TGCJF35T6GPYU5MEOZNLWP2I2X6ABYCWBH65LBB4A7S7IJ5P3) |
| Faucet for the test token | [`CDEQ7CKVRV4P4APPZU2YCEHA5FRFBXHHFXAFBNR2UODBFIOJPGFNRN7O`](https://stellar.expert/explorer/testnet/contract/CDEQ7CKVRV4P4APPZU2YCEHA5FRFBXHHFXAFBNR2UODBFIOJPGFNRN7O) |

### Functions

| Function | Who signs | What it does |
|---|---|---|
| `create_order(buyer, supplier, receiver, arbiter, token, lines, terms)` | buyer | Locks the full value and returns the order id |
| `accept(order_id)` | supplier | Accepts the terms; pays the advance if any |
| `cancel(order_id)` | buyer | Before acceptance: returns everything |
| `record_receipt(order_id, line, qty, evidence)` | receiver | Records a count; returns its number |
| `claim_delivery(order_id, line, qty, evidence)` | supplier | Says goods arrived that nobody recorded |
| `answer_claim(order_id, receipt, qty)` | receiver | Answers a claim with their own count |
| `dispute(order_id, receipt, by)` | buyer or supplier | Sends a count to the arbiter |
| `rule(order_id, receipt, qty_final)` | arbiter | Sets the quantity of a disputed count |
| `settle_receipt(order_id, receipt)` | anyone | Makes a count final once its window has passed |
| `withdraw(order_id)` | anyone | Sends the supplier what is waiting for them, and only to them |
| `reclaim(order_id)` | buyer | After the deadline: returns what did not arrive |
| `get_order(order_id)`, `get_receipt(order_id, receipt)`, `order_count()`, `version()` | nobody | Read |

`evidence` is an optional 32-byte fingerprint, for example the SHA-256 of a photo. The file itself stays off chain.

**Order status:** `Funded` (waiting for the supplier), `Accepted`, `Closed` (all paid or returned), `Cancelled`.

**Limits:** 20 lines, 64-byte labels, 40 counts and 10 claims per order, dispute and ruling windows of 1 second to 30
days, a deadline at most one year ahead, an advance of at most 50%.

**Events** carry the order id, so a page or an indexer can rebuild an order's history:
`order_created`, `order_accepted`, `order_cancelled`, `receipt_recorded`, `delivery_claimed`, `claim_answered`,
`claim_lapsed`, `receipt_disputed`, `receipt_settled`, `receipt_ruled`, `ruling_lapsed`, `released`,
`payment_waiting`, `refunded`, `order_closed`.

<details>
<summary><b>All 29 error codes</b> (a refused call changes nothing)</summary>

| Code | Name | Meaning |
|---:|---|---|
| 1 | NoSuchOrder | No order has this id |
| 2 | NoSuchReceipt | The order has no receipt with this number |
| 3 | NoSuchLine | The order has no line with this number |
| 4 | BadRoles | Two roles that must be different people are one address |
| 5 | BadLines | No lines, too many, or a bad label, quantity or price |
| 6 | BadDeadline | Not in the future, or more than a year away |
| 7 | BadDisputeWindow | Shorter than a second or longer than 30 days |
| 8 | BadQuantity | Zero, negative or too large |
| 9 | WrongStatus | The order is not in a state that allows this |
| 10 | DeadlinePassed | Too late |
| 11 | DeadlineNotReached | Too early to reclaim |
| 12 | WrongReceiptState | The receipt is not in a state that allows this |
| 13 | DisputeWindowClosed | Too late to dispute |
| 14 | TooManyReceipts | The order is full |
| 15 | ReceiptsOpen | A count is still open |
| 16 | Overflow | A figure overflowed; refused rather than wrapped |
| 17 | Inconsistent | Stored figures disagree; should never happen |
| 18 | DisputeWindowOpen | Can still be disputed, so cannot be settled yet |
| 19 | BadAcceptBy | Not in the future, or after the deadline |
| 20 | BadAdvance | More than half the order |
| 21 | AcceptByPassed | Too late to accept |
| 22 | BadRulingWindow | Shorter than a second or longer than 30 days |
| 23 | RulingWindowOpen | The arbiter still has time |
| 24 | RulingWindowClosed | The arbiter's time is over |
| 25 | NotAParty | Only the buyer or supplier can dispute |
| 26 | ClaimOpen | This line already has an open claim |
| 27 | ResponseWindowOpen | The receiver still has time to answer |
| 28 | ResponseWindowClosed | The receiver's time to answer is over |
| 29 | TooManyClaims | The order holds as many claims as it can |

</details>

## See it on testnet

These ten orders ran as real transactions on Stellar testnet on 22 December 2026. Each is for 100 panels at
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
[deployments/scenarios.json](deployments/scenarios.json) and on the demo's home page. Put a hash after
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

## Troubleshooting

| You see | What it means | Do this |
|---|---|---|
| "charging unusually high storage fees" | Testnet's storage is over its target, so fees are very high | Try later; the ten recorded orders can still be opened |
| "No wallet found" | Varial is not installed, or not unlocked for this page | Install or unlock it, then reload |
| "Your wallet is on a different network" | The wallet is not set to Testnet | Switch it to Testnet |
| "Your wallet is not one of the four accounts" | You opened someone's order with another account | Switch account in the wallet |
| "testnet faucet is not answering" | Friendbot is busy | Wait a minute and press the button again |
| A button says to wait a few seconds | A time window has not passed on the chain's clock yet | Wait; the chain closes a ledger about every five seconds |
| `verify` says testnet does not know a transaction | Testnet was reset | `npm run scenarios`, then `npm run verify` |
| `cargo test` fails to link on Windows | Native Windows toolchain limit | Build in WSL |
| `soroban-sdk` refuses to build | `stellar-cli` is older than 30.0.1 | Upgrade `stellar-cli` |

**About testnet storage fees.** For part of 22 December 2026 testnet's storage rent rose about two hundred times:
placing an order cost tens of XLM, and publishing new contract code cost thousands. Fees
went back to normal the same day. If it happens again and a fee is too big to send, the page says so, and the deployed
contracts' rent can be paid ahead (no keys, test money only):

```sh
cd scripts/scenarios && npm ci && npm run keep-alive
```

## How the repository is laid out

| Path | What is there |
|---|---|
| [`contracts/landed`](contracts/landed) | The escrow contract and its tests |
| [`contracts/faucet`](contracts/faucet) | Demo-only test-token faucet |
| [`app`](app) | The web app (React, TypeScript, Vite) and the clerk's optional server |
| [`scripts`](scripts) | Deploy, scenarios, `verify`, `keep-alive`, mutation check |
| [`deployments`](deployments) | Contract addresses, wasm hashes, recorded transactions |
| [`docs`](docs) | Design, product and edge-case documents |

**Documentation**

- [`docs/PRD.md`](docs/PRD.md): what Landed is, who it is for, what it must do, and what could break.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and [`docs/ARCHITECTURE_ESSENTIALS.md`](docs/ARCHITECTURE_ESSENTIALS.md): the design, and the one-page list of decisions not to break.
- [`docs/EDGE_CASES.md`](docs/EDGE_CASES.md): what can go wrong, what happens, and the test or check that shows it.
- [`docs/WALLET.md`](docs/WALLET.md): how using your own wallet works.
- [`docs/project_structure.md`](docs/project_structure.md): every folder and where new things go.
- [`ROADMAP.md`](ROADMAP.md): all remaining work, by phase. **Every contribution updates it**: tick what you finished, add what you found, or say why your change touches no item in a commit message (`Roadmap: none - <reason>`). CI checks this.
- [`AGENTS.md`](AGENTS.md) and [`CLAUDE.md`](CLAUDE.md): how a coding agent works in this repository.

## Licence

Apache-2.0, see [LICENSE](LICENSE).
