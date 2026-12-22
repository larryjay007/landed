# Landed

**Lock the money for an order. Your supplier is paid for exactly what arrives.**

Landed is a Soroban contract on Stellar for importers who pay foreign suppliers in dollar stablecoins. Today that
usually means sending the money first and hoping the goods come.

With Landed, the buyer locks the money for the order. As the goods arrive, a receiver both sides agreed on records
what was counted, and the contract pays the supplier that quantity times the agreed price. Whatever never arrives
goes back to the buyer after the deadline.

Example: 100 solar panels at 100 dollars each, so 10,000 is locked. 92 panels arrive. The supplier is paid 9,200
and the buyer gets 800 back.

Built for [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail).

## How to run

With Node 22 or newer, from the root of this repository:

```sh
npm --prefix app run demo
```

It installs the app and opens it in your browser. Press **Try it yourself**: the app makes four testnet accounts for
you (buyer, supplier, store keeper, arbiter), gives the buyer test dollars, and walks you through an order. No wallet,
no keys, no environment variables. A whole order takes about five minutes, most of it waiting for the deadline.

## How an order works

1. **The buyer locks the money** and names the supplier, the receiver and an arbiter. The order can offer the
   supplier an advance of up to half its value.
2. **The supplier accepts** before the accept-by time, and is paid the advance if there is one. Until then the buyer
   can cancel and take everything back.
3. **The receiver counts what arrives**, in as many loads as it takes.
4. **Either side can dispute a count** within an agreed window: the supplier if it is too low, the buyer if it is too
   high. If neither does, anyone can settle it, and the money for that count becomes the supplier's to collect.
   Deliveries pay off the advance first, so the supplier's total is the larger of the advance and the value of what
   arrived, and never more than the order.
5. **If there is a dispute, the arbiter sets the quantity.** They never split money. If they say nothing within the
   agreed time, the receiver's count stands, so a silent arbiter cannot lock anyone's money forever.
6. **If goods arrive and nobody records them, the supplier claims the delivery.** The receiver has a window to answer
   with their count. If they don't, the arbiter decides. If the arbiter doesn't either, nothing is paid: nobody is
   paid on their own word.
7. **The buyer takes back the rest** once the deadline has passed, plus one more window for the supplier to claim a
   late delivery.

The supplier collects what they have earned with one call (anyone can press it for them, it can only go to the
supplier). Settling never sends them money, so a supplier whose account cannot take the payment that day (no
trustline, a low limit, frozen by the issuer) cannot hold up the order or the buyer's share.

## See it on testnet

**Check this table against the chain yourself** (Node 22 or newer, about a minute, no keys):

```sh
cd scripts/scenarios && npm ci && npm run verify
```

It reads every transaction below back from testnet, adds up what the token actually moved, and fails if a figure here
is not what happened.

These ten orders ran as real transactions on Stellar testnet on 17 December 2026. Each is for 100 panels at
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
[deployments/scenarios.json](deployments/scenarios.json). Put a hash after
`https://stellar.expert/explorer/testnet/tx/` to see it.

| Contract | Testnet address |
|---|---|
| Landed | [`CALRU72LEY6IPZD4YKE2O5CA5E6DPBIZMQDWU3CDUF4DMDZFKMJMSD2N`](https://stellar.expert/explorer/testnet/contract/CALRU72LEY6IPZD4YKE2O5CA5E6DPBIZMQDWU3CDUF4DMDZFKMJMSD2N) |
| TUSDC, the test token (not USDC, not Circle's) | [`CCMW6J2TGCJF35T6GPYU5MEOZNLWP2I2X6ABYCWBH65LBB4A7S7IJ5P3`](https://stellar.expert/explorer/testnet/contract/CCMW6J2TGCJF35T6GPYU5MEOZNLWP2I2X6ABYCWBH65LBB4A7S7IJ5P3) |
| Faucet for the test token | [`CDEQ7CKVRV4P4APPZU2YCEHA5FRFBXHHFXAFBNR2UODBFIOJPGFNRN7O`](https://stellar.expert/explorer/testnet/contract/CDEQ7CKVRV4P4APPZU2YCEHA5FRFBXHHFXAFBNR2UODBFIOJPGFNRN7O) |

## Check it

**The contract's tests** (Rust with the `wasm32v1-none` target):

```sh
cargo test --workspace
```

They cover every scenario above, who must sign each call, the exact second each time limit starts and ends, and a
property test that money is conserved over random sequences of deliveries, disputes and rulings.

**The app's tests:**

```sh
cd app
npm install
npm test
```

**The ten scenarios, yourself, on testnet** (Node 22 or newer, about twenty minutes, no keys or setup):

```sh
cd scripts/scenarios
npm install
npm run scenarios
```

It makes fresh accounts, runs all ten, checks every balance against the chain and rewrites
`deployments/scenarios.json` with your transactions.

**Your own deployment** (stellar-cli 30): `bash scripts/deploy-testnet.sh`

**Testnet storage fees.** On 22 December 2026 testnet's total stored data passed the network's 7 GB target and
storage rent rose about two hundred times. The contracts in the table above had their rent paid ahead that day, so the
demo and the scenarios work from any new account. While fees stay this high, `deploy-testnet.sh` may fail: uploading
new code costs more than an ordinary transaction can carry. To top up the deployed contracts (no keys, test money
only):

```sh
cd scripts/scenarios && npm ci && npm run keep-alive
```

## What you have to trust, and what is not solved

- **The contract cannot see the goods.** It enforces what the receiver records. Choose a receiver both sides trust,
  such as a clearing agent or an inspection company. If the buyer is their own receiver, the supplier is trusting
  the buyer's count.
- **Someone has to be watching.** A wrong count stands if neither side disputes it in time, and a real delivery is
  not paid if the receiver and the arbiter both ignore the supplier's claim. Choose windows long enough for people
  to notice and answer: days, on a real order. The scenarios above use one minute so they finish.
- **An advance is at risk.** A supplier who accepts and never ships keeps it. That is the most a buyer can lose this
  way, and it is the buyer who chooses the size.
- **The arbiter is trusted** to rule fairly when they do rule.
- **Quantity only.** Landed does not judge quality. A receiver should count only the goods they accept.
- **Getting dollars in and out** of Stellar from naira or another local currency is outside this project and not
  something we have verified.
- **Testnet only, unaudited.** Do not use it with real money.

## Status

Started 15 December 2026. Done: the contract, its tests, the testnet deployment and scenarios above, and the web app
in demo mode (accounts made in the browser). Not done: connecting your own wallet, and orders with more than one line
in the app (the contract supports them).

## Documentation

- [`ROADMAP.md`](ROADMAP.md): all remaining work, by phase. **Every contribution updates it**: tick what you finished, add what you found, or say why your change touches no item in a commit message (`Roadmap: none - <reason>`). CI checks this.
- [`docs/PRD.md`](docs/PRD.md): what Landed is, who it is for, what it must do, and what could break.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and [`docs/ARCHITECTURE_ESSENTIALS.md`](docs/ARCHITECTURE_ESSENTIALS.md): the design, and the one-page list of decisions not to break.
- [`docs/project_structure.md`](docs/project_structure.md): every folder and where new things go.
- [`AGENTS.md`](AGENTS.md) and [`CLAUDE.md`](CLAUDE.md): how a coding agent works in this repository.

## Licence

Apache-2.0, see [LICENSE](LICENSE).
