# Landed

**Lock USDC for an order. Your supplier is paid for exactly what arrives, automatically.**

Landed is a Soroban contract on Stellar for buyers who pay suppliers in dollar stablecoins. The buyer locks
the money for a purchase order. As goods arrive, an agreed receiver records what was counted. The contract pays
the supplier the received quantity times the agreed price, never more than was ordered. Whatever never arrives
goes back to the buyer after the deadline.

Example: 100 bags ordered at 100 USDC each, so 10,000 USDC is locked. 92 bags arrive, so 9,200 USDC is paid and
800 USDC is held, then returned to the buyer after the deadline.

Built for [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail).

## Status

Work in progress, started 15 December 2026. Today the repository holds the contract workspace and continuous
checks only. The order logic, the web app and the testnet demo are being built, and this file will say exactly
what runs once they do. Nothing here is audited, and everything targets Stellar testnet.

## Licence

Apache-2.0, see [LICENSE](LICENSE).
