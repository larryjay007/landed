/**
 * Prepays the storage rent of the deployed testnet contracts: `npm run keep-alive`.
 *
 * Landed and the faucet top their own storage up to 500,000 ledgers (about 29 days) whenever a call finds less
 * than 100,000 left, and the caller pays. While testnet's total stored data is above the network's target, that
 * rent is thousands of test XLM: more than a visitor's account can pay, and more than an ordinary transaction
 * can carry. This pays it ahead of time, so a visitor's calls never have to.
 *
 * It uses throwaway friendbot accounts and no keys of yours. Extending storage is open to anyone and changes
 * nothing about the contract. Testnet only: it refuses any other network.
 */
import { readFileSync } from 'node:fs'
import {
  BASE_FEE,
  Contract,
  Keypair,
  Networks,
  Operation,
  SorobanDataBuilder,
  TransactionBuilder,
  rpc,
  xdr,
} from '@stellar/stellar-sdk'
import { paidByFeeBump, xlm } from './big-fee.ts'

const deployment = JSON.parse(readFileSync(new URL('../../deployments/testnet.json', import.meta.url), 'utf8'))
if (deployment.networkPassphrase !== Networks.TESTNET) throw new Error('keep-alive is for testnet only')
const server = new rpc.Server(deployment.rpcUrl)

/** What the contracts themselves extend to. */
const EXTEND_TO = 500_000
/** Leave an entry alone while it has this many ledgers left (about two weeks above the contracts' own threshold). */
const ENOUGH = 350_000

interface Entry {
  name: string
  key: xdr.LedgerKey
}

async function entries(): Promise<Entry[]> {
  const found: Entry[] = []
  for (const name of ['landed', 'faucet', 'token'] as const) {
    const instanceKey = new Contract(deployment[name].contractId).getFootprint()
    found.push({ name: `${name} instance`, key: instanceKey })
    const instance = (await server.getLedgerEntries(instanceKey)).entries[0]
    if (!instance) throw new Error(`${name} is not on testnet. If testnet has been reset, deploy again.`)
    const executable = instance.val.contractData().val().instance().executable()
    // The token is Stellar's built-in asset contract: it has no code of its own to keep.
    if (executable.switch().name !== 'contractExecutableWasm') continue
    found.push({
      name: `${name} code`,
      key: xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: executable.wasmHash() })),
    })
  }
  return found
}

async function ledgersLeft(key: xdr.LedgerKey): Promise<number> {
  const response = await server.getLedgerEntries(key)
  const until = response.entries[0]?.liveUntilLedgerSeq
  return until === undefined ? 0 : until - response.latestLedger
}

async function send(tx: Parameters<rpc.Server['sendTransaction']>[0], what: string) {
  const sent = await server.sendTransaction(tx)
  if (sent.status === 'ERROR') throw new Error(`${what} was refused: ${JSON.stringify(sent.errorResult)}`)
  const done = await server.pollTransaction(sent.hash, { attempts: 40 })
  if (done.status !== 'SUCCESS') throw new Error(`${what} ${sent.hash} ended as ${done.status}`)
  return sent.hash
}

/** An account holding at least `needed` stroops: several friendbot accounts merged into one. */
async function payer(needed: bigint): Promise<Keypair> {
  const main = Keypair.random()
  const fund = async (key: Keypair) => {
    const response = await fetch(`https://friendbot.stellar.org/?addr=${key.publicKey()}`)
    if (!response.ok) throw new Error(`friendbot answered ${response.status}`)
  }
  await fund(main)
  const FRIENDBOT = 100_000_000_000n // 10,000 XLM
  for (let held = FRIENDBOT; held < needed; held += FRIENDBOT) {
    const extra = Keypair.random()
    await fund(extra)
    const tx = new TransactionBuilder(await server.getAccount(extra.publicKey()), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
      .addOperation(Operation.accountMerge({ destination: main.publicKey() }))
      .setTimeout(60)
      .build()
    tx.sign(extra)
    await send(tx, 'merging a friendbot account')
  }
  return main
}

const due: { name: string; data: xdr.SorobanTransactionData; fee: bigint }[] = []
const quote = Keypair.random()
await fetch(`https://friendbot.stellar.org/?addr=${quote.publicKey()}`)
for (const entry of await entries()) {
  const left = await ledgersLeft(entry.key)
  console.log(`${entry.name.padEnd(16)} ${left.toLocaleString('en-US')} ledgers left`)
  if (left >= ENOUGH) continue
  const tx = new TransactionBuilder(await server.getAccount(quote.publicKey()), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.extendFootprintTtl({ extendTo: EXTEND_TO }))
    .setSorobanData(new SorobanDataBuilder().setReadOnly([entry.key]).build())
    .setTimeout(60)
    .build()
  const sim = await server.simulateTransaction(tx)
  if (!rpc.Api.isSimulationSuccess(sim)) throw new Error(`could not price ${entry.name}: ${sim.error}`)
  // Rent can rise between pricing and applying; what is not used is refunded.
  const data = sim.transactionData.build()
  data.resourceFee(new xdr.Int64(0))
  due.push({ name: entry.name, data, fee: (BigInt(sim.minResourceFee) * 105n) / 100n })
}

if (due.length === 0) {
  console.log('\nNothing to do.')
} else {
  const total = due.reduce((sum, d) => sum + d.fee, 0n)
  console.log(`\nExtending ${due.length} entries costs up to ${xlm(total)} test XLM.`)
  const account = await payer(total + 1_000_000_000n)
  for (const item of due) {
    const inner = new TransactionBuilder(await server.getAccount(account.publicKey()), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
      .addOperation(Operation.extendFootprintTtl({ extendTo: EXTEND_TO }))
      .setSorobanData(item.data) // its own fee field is zero here; paidByFeeBump declares the real one
      .setTimeout(120)
      .build()
    const hash = await send(paidByFeeBump(inner, item.fee, account, account), `extending ${item.name}`)
    console.log(`${item.name.padEnd(16)} extended  ${hash}`)
  }
  for (const entry of await entries()) {
    const left = await ledgersLeft(entry.key)
    if (left < ENOUGH) throw new Error(`${entry.name} still has only ${left} ledgers left`)
  }
  console.log('\nDone: every contract entry has at least two weeks to spare above the point where calls pay.')
}
