# The contract

Every function, limit, event and error of the Landed contract, and a full order placed from the command line.
How it works inside is in [`ARCHITECTURE.md`](ARCHITECTURE.md). The rules in plain words are in the
[README](../README.md#how-an-order-works).

- [Addresses](#addresses)
- [Functions](#functions)
- [Status, limits and events](#status-limits-and-events)
- [Error codes](#error-codes)
- [A full order from the command line](#a-full-order-from-the-command-line)

## Addresses

Contract source: [`contracts/landed/src`](../contracts/landed/src). All on Stellar testnet.

| Contract | Testnet address |
|---|---|
| Landed | [`CALRU72LEY6IPZD4YKE2O5CA5E6DPBIZMQDWU3CDUF4DMDZFKMJMSD2N`](https://stellar.expert/explorer/testnet/contract/CALRU72LEY6IPZD4YKE2O5CA5E6DPBIZMQDWU3CDUF4DMDZFKMJMSD2N) |
| TUSDC, the test token (not USDC, not Circle's) | [`CCMW6J2TGCJF35T6GPYU5MEOZNLWP2I2X6ABYCWBH65LBB4A7S7IJ5P3`](https://stellar.expert/explorer/testnet/contract/CCMW6J2TGCJF35T6GPYU5MEOZNLWP2I2X6ABYCWBH65LBB4A7S7IJ5P3) |
| Faucet for the test token | [`CDEQ7CKVRV4P4APPZU2YCEHA5FRFBXHHFXAFBNR2UODBFIOJPGFNRN7O`](https://stellar.expert/explorer/testnet/contract/CDEQ7CKVRV4P4APPZU2YCEHA5FRFBXHHFXAFBNR2UODBFIOJPGFNRN7O) |

## Functions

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

## Status, limits and events

**Order status:** `Funded` (waiting for the supplier), `Accepted`, `Closed` (all paid or returned), `Cancelled`.

**Limits:** 20 lines, 64-byte labels, 40 counts and 10 claims per order, dispute and ruling windows of 1 second to 30
days, a deadline at most one year ahead, an advance of at most 50%.

**Events** carry the order id, so a page or an indexer can rebuild an order's history:
`order_created`, `order_accepted`, `order_cancelled`, `receipt_recorded`, `delivery_claimed`, `claim_answered`,
`claim_lapsed`, `receipt_disputed`, `receipt_settled`, `receipt_ruled`, `ruling_lapsed`, `released`,
`payment_waiting`, `refunded`, `order_closed`.

## Error codes

A refused call changes nothing.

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

## A full order from the command line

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
