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
4. **Either side can dispute a count** within an agreed window: the supplier if it is too low, the buyer if it is too
   high. If neither does, anyone can settle it and the supplier is paid. Deliveries pay off the advance first, so the
   supplier's total is the larger of the advance and the value of what arrived, and never more than the order.
5. **If there is a dispute, the arbiter sets the quantity.** They never split money. If they say nothing within the
   agreed time, the receiver's count stands, so a silent arbiter cannot lock anyone's money forever.
6. **If goods arrive and nobody records them, the supplier claims the delivery.** The receiver has a window to answer
   with their count. If they don't, the arbiter decides. If the arbiter doesn't either, nothing is paid: nobody is
   paid on their own word.
7. **The buyer takes back the rest** once the deadline has passed, plus one more window for the supplier to claim a
   late delivery.

If the supplier cannot receive the token at the moment they are paid (no trustline, or frozen by the issuer), their
money waits for them in the contract and anyone can send it on later. It never holds up the buyer's share.

## See it on testnet

These ten orders ran as real transactions on Stellar testnet on 16 December 2026. Each is for 100 panels at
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
| J | 92 arrive, supplier has no trustline that day and collects later | 9,200 | 800 |

Every step of each one, with its transaction hash, is in
[deployments/scenarios.json](deployments/scenarios.json). Put a hash after
`https://stellar.expert/explorer/testnet/tx/` to see it.

| Contract | Testnet address |
|---|---|
| Landed | [`CDGOYZIZ6CV72TPQ67I2OOSQ4KIXQMXXL6AY7VWI2KUXF2OAUTZ7BEXT`](https://stellar.expert/explorer/testnet/contract/CDGOYZIZ6CV72TPQ67I2OOSQ4KIXQMXXL6AY7VWI2KUXF2OAUTZ7BEXT) |
| TUSDC, the test token (not USDC, not Circle's) | [`CBJ6GYFTVJ6QEGPYSSDMUF56GZJSJVUOPWNRM6BLF3YZHU6T6RAQXSXI`](https://stellar.expert/explorer/testnet/contract/CBJ6GYFTVJ6QEGPYSSDMUF56GZJSJVUOPWNRM6BLF3YZHU6T6RAQXSXI) |
| Faucet for the test token | [`CCVLZVAXRVWQOSCK625URKORXIUQ3K6AOWQH44WTXT6VVA3CS2D3BFBU`](https://stellar.expert/explorer/testnet/contract/CCVLZVAXRVWQOSCK625URKORXIUQ3K6AOWQH44WTXT6VVA3CS2D3BFBU) |

## Run it

**The tests** (Rust with the `wasm32v1-none` target):

```sh
cargo test --workspace
```

They cover every scenario above, who must sign each call, the exact second each time limit starts and ends, and a
property test that money is conserved over random sequences of deliveries, disputes and rulings.

**The ten scenarios, yourself, on testnet** (Node 22 or newer, about twenty minutes, no keys or setup):

```sh
cd scripts/scenarios
npm install
npm run scenarios
```

It makes fresh accounts, runs all ten, checks every balance against the chain and rewrites
`deployments/scenarios.json` with your transactions.

**Your own deployment** (stellar-cli 30): `bash scripts/deploy-testnet.sh`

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

Started 15 December 2026. Done: the contract, its tests, and the testnet deployment and scenarios above. Next: the
web app.

## Licence

Apache-2.0, see [LICENSE](LICENSE).
