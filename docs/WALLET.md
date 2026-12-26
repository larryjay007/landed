# Using your own wallet: design note

Written 22 December 2026, before the code (ROADMAP 3.1).

## What changes

Until now the app only had a demo: it makes four test accounts in the browser and signs for all of them. Wallet mode
lets each person use their own account, on their own device. The demo stays as it is, for anyone without a wallet.

The contract does not change. It already takes any four addresses and checks who signed.

## The wallet

[Varial](https://varialwallet.com) (the wallet called Freighter until 29 October 2026), through the Stellar
Development Foundation's `@stellar/varial-sdk`. The older `@stellar/freighter-api` is marked deprecated, so it is not
used. Other wallets can be added later: the app only needs "what is your address" and "sign this transaction".

## One signer, two sources

`chain.ts` takes a `Signer`: an address and a function that signs a transaction. The demo makes one from a test key;
`wallet.ts` makes one from the wallet. Everything else is shared, so both modes follow the same rules.

## Who you are on an order

The wallet's address is compared with the order's four addresses. You get the buttons for the roles you hold, and
nothing else. An order link can be sent to the other three people. The contract still decides: a wrong button would be
refused on chain.

## Cases the app has to handle

| Case | What the app does |
|---|---|
| Wallet not installed, locked, or the request declined | Says which, sends nothing |
| Wallet set to mainnet or another network | Refuses and says to switch to Testnet |
| Account switched in the wallet between loading the page and pressing a button | Checks the address again first and stops |
| The wallet signs with a different account | The transaction is not sent |
| Account not created on testnet yet | Offers test XLM from friendbot |
| Buyer or supplier has not added the test dollar | Offers to add it; accept and collect wait for it |
| Buyer has too few test dollars | Says so before and after pressing; offers the faucet, once per account |
| A token refusal and a contract refusal share a number | Told apart by which contract raised it |
| Supplier types their own address as store keeper or arbiter | Refused in the form, as the contract would |
| Buyer is their own store keeper | Allowed by the contract; the buyer and the supplier are both warned |
| Supplier accepts at the last second and keeps the advance | The accept-by time is set well before the deadline |
| Supplier agrees without knowing the terms | The order page shows every address and time limit before Accept |
| Two orders created in the same few seconds | Demo retries; wallet mode asks you to press again |

## Not handled

- **Smart-contract wallets** (addresses starting with `C`): the form takes `G` addresses only.
- **An expired order, signed with a wallet.** An order nobody calls is archived after about 7 days on testnet. The next
  transaction restores it, which the clerk has done, but such a call has not been signed with Varial (ROADMAP 2.1).
- **Late goods.** A contract limit, not an app one (ROADMAP 7.1).
- **No list of "my orders".** You keep the link, or the order number.
