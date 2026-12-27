# Running and building Landed

You need none of this to try Landed: [open the live demo](https://landed-stellar.vercel.app/). This page is for running
the app yourself, building the contract, and what to do when something goes wrong.

- [What you need](#what-you-need)
- [The web app](#the-web-app)
- [The contract](#the-contract)
- [Troubleshooting](#troubleshooting)

## What you need

| To | You need |
|---|---|
| Run the web app and its tests | Node 22 or newer, Git |
| Run the scenarios and `verify` | Node 22 or newer |
| Build and test the contract | Rust with the `wasm32v1-none` target, [`stellar-cli`](https://developers.stellar.org/docs/tools/cli) 30.0.1 or newer |

```sh
git clone https://github.com/larryjay007/landed
cd landed
```

## The web app

```sh
npm --prefix app run demo
```

It installs the app and opens it in your browser. No environment variables, no keys.

## The contract

```sh
rustup target add wasm32v1-none
cargo test --workspace
stellar contract build
```

The first compile takes about ten minutes. 100 tests (96 for Landed, 4 for the faucet).

**The build matches the deployed contract.** On 22 December 2026 a fresh clone built with `stellar-cli 30.0.1`
produced wasm with exactly the hashes recorded in [`deployments/testnet.json`](../deployments/testnet.json), so what you
read here is what runs on testnet. `stellar contract build` prints the hash; compare it yourself.

On Windows, build the contract inside WSL: a native `cargo test` fails to link.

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
