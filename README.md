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

## How an order works

1. **The buyer locks the money** and names the supplier, the receiver and an arbiter. The order can offer the
   supplier an advance of up to half its value.
2. **The supplier accepts** before the accept-by time, and is paid the advance if there is one. Until then the buyer
   can cancel and take everything back.
3. **The receiver counts what arrives**, in as many loads as it takes.
4. **The supplier can dispute a count** within an agreed window. If they don't, anyone can settle it and the supplier
   is paid. Deliveries pay off the advance first, so the supplier's total is the larger of the advance and the value
   of what arrived, and never more than the order.
5. **If there is a dispute, the arbiter sets the quantity.** They never split money. If they say nothing within the
   agreed time, the receiver's count stands, so a silent arbiter cannot lock anyone's money forever.
6. **After the deadline the buyer takes back the rest.**

## See it on testnet

These six orders ran as real transactions on Stellar testnet on 16 December 2026. Each is for 100 panels at
100 TUSDC (a test token), with synthetic data.

| | What happened | Supplier received | Buyer got back |
|---|---|---:|---:|
| A | All 100 arrive | 10,000 | 0 |
| B | 30% advance on accepting, then 92 arrive | 9,200 | 800 |
| C | 60 arrive, then 40 | 10,000 | 0 |
| D | 90 counted, supplier disputes, arbiter says 95 | 9,500 | 500 |
| E | 105 arrive, 5 more than ordered | 10,000 | 0 |
| F | 90 counted, supplier disputes, arbiter never answers | 9,000 | 1,000 |

Every step of each one, with its transaction hash, is in
[deployments/scenarios.json](deployments/scenarios.json). Put a hash after
`https://stellar.expert/explorer/testnet/tx/` to see it.

| Contract | Testnet address |
|---|---|
| Landed | [`CAJKXHSCHBUQ26C4YBACESZPMHN7EKG6AGTJO277YNEMZZA77KFSHHDX`](https://stellar.expert/explorer/testnet/contract/CAJKXHSCHBUQ26C4YBACESZPMHN7EKG6AGTJO277YNEMZZA77KFSHHDX) |
| TUSDC, the test token (not USDC, not Circle's) | [`CC24YX37OG2BWORVYPSOJTSSQ6Z3LHNB3F2B5URROSLTM6SAY42CHZEP`](https://stellar.expert/explorer/testnet/contract/CC24YX37OG2BWORVYPSOJTSSQ6Z3LHNB3F2B5URROSLTM6SAY42CHZEP) |
| Faucet for the test token | [`CCRXNJI5JYDCRG56B7XRQIQKBK5ZK6F74M7XTS2UQHK4ODIYGHRYVJE2`](https://stellar.expert/explorer/testnet/contract/CCRXNJI5JYDCRG56B7XRQIQKBK5ZK6F74M7XTS2UQHK4ODIYGHRYVJE2) |

## Run it

**The tests** (Rust with the `wasm32v1-none` target):

```sh
cargo test --workspace
```

They cover every scenario above, who must sign each call, the exact second each time limit starts and ends, and a
property test that money is conserved over random sequences of deliveries, disputes and rulings.

**The six scenarios, yourself, on testnet** (Node 22 or newer, about ten minutes, no keys or setup):

```sh
cd scripts/scenarios
npm install
npm run scenarios
```

It makes fresh accounts, runs all six, checks every balance against the chain and rewrites
`deployments/scenarios.json` with your transactions.

**Your own deployment** (stellar-cli 30): `bash scripts/deploy-testnet.sh`

## What you have to trust, and what is not solved

- **The contract cannot see the goods.** It enforces what the receiver records. Choose a receiver both sides trust,
  such as a clearing agent or an inspection company. If the buyer is their own receiver, the supplier is trusting
  the buyer's count.
- **Only the supplier can dispute a count.** If a receiver records more than arrived, the buyer has no way to object
  inside the contract today.
- **A receiver who records nothing** leaves the supplier unpaid, and the buyer can reclaim the money after the
  deadline. There is no way yet for a supplier to claim a delivery the receiver ignores.
- **An advance is at risk.** A supplier who accepts and never ships keeps it. That is the most a buyer can lose this
  way, and it is the buyer who chooses the size.
- **The arbiter is trusted** to rule fairly when they do rule.
- **Quantity only.** Landed does not judge quality. A receiver should count only the goods they accept.
- **Getting dollars in and out** of Stellar from naira or another local currency is outside this project and not
  something we have verified.
- **Testnet only, unaudited.** Do not use it with real money.

## Status

Started 15 December 2026. Done: the contract, its tests, and the testnet deployment and scenarios above. Next: the
web app.

## Licence

Apache-2.0, see [LICENSE](LICENSE).
