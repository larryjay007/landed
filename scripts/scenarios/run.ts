/**
 * Runs Landed's ten demo scenarios as real transactions on Stellar testnet, checks every figure
 * against the chain, and writes the transaction hashes to deployments/scenarios.json.
 *
 * The same order each time, 100 solar panels at 100 TUSDC (SYNTHETIC), with a different story:
 *   A  all 100 arrive                          supplier 10,000   buyer gets back     0
 *   B  30% advance, then 92 arrive             supplier  9,200   buyer gets back   800
 *   C  60 arrive, then 40                      supplier 10,000   buyer gets back     0
 *   D  90 counted, disputed, arbiter says 95   supplier  9,500   buyer gets back   500
 *   E  105 arrive                              supplier 10,000   buyer gets back     0
 *   F  90 counted, disputed, arbiter silent    supplier  9,000   buyer gets back 1,000
 *   G  100 typed, buyer disputes, 80 came      supplier  8,000   buyer gets back 2,000
 *   H  100 arrive, nothing recorded, claimed   supplier 10,000   buyer gets back     0
 *   I  nothing arrives, supplier claims 100    supplier      0   buyer gets back 10,000
 *   J  92 arrive, supplier's limit is too low  supplier  9,200   buyer gets back   800
 *
 * When a count becomes final the money is set aside for the supplier, who then collects it.
 * Every account is made fresh, in memory, and funded by friendbot. Nothing secret is saved.
 * Takes about twenty minutes, most of it waiting for real dispute windows and deadlines to pass.
 *
 * Usage:  npm install && npm run scenarios
 */
import { readFileSync, writeFileSync } from 'node:fs'
import {
  Account,
  Asset,
  BASE_FEE,
  Contract,
  Keypair,
  Operation,
  TransactionBuilder,
  contract,
  nativeToScVal,
  rpc,
  scValToNative,
} from '@stellar/stellar-sdk'
import { Client as Faucet } from './bindings/faucet.ts'
import { Client as Landed } from './bindings/landed.ts'

const deployment = JSON.parse(readFileSync(new URL('../../deployments/testnet.json', import.meta.url), 'utf8'))
const rpcUrl: string = deployment.rpcUrl
const networkPassphrase: string = deployment.networkPassphrase
const landedId: string = deployment.landed.contractId
const tokenId: string = deployment.token.contractId
const asset = new Asset(deployment.token.code, deployment.token.issuer)
const server = new rpc.Server(rpcUrl)

/** One whole TUSDC in the token's smallest units. */
const ONE = 10_000_000n
const PRICE = 100n * ONE
/** Panels are counted in thousandths, like every quantity in the contract. */
const panels = (n: number) => BigInt(n) * 1000n
const DISPUTE_WINDOW = 60n
const RULING_WINDOW = 60n
/** The arbiter in H really has to answer, so give them room for slow ledgers. */
const RULING_WINDOW_H = 240n

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms))
const log = (text: string) => console.log(`${new Date().toISOString().slice(11, 19)}  ${text}`)

function check(what: string, actual: unknown, expected: unknown) {
  if (actual !== expected) throw new Error(`${what}: expected ${expected}, the chain says ${actual}`)
}

/** Close time of the newest ledger, in seconds: the clock the contract sees. */
async function chainTime(): Promise<bigint> {
  // Asked many times over twenty minutes, so one dropped request must not end the run.
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch('https://horizon-testnet.stellar.org/ledgers?order=desc&limit=1')
      if (!response.ok) throw new Error(`Horizon answered ${response.status}`)
      const body = (await response.json()) as { _embedded: { records: { closed_at: string }[] } }
      return BigInt(Math.floor(Date.parse(body._embedded.records[0]!.closed_at) / 1000))
    } catch (error) {
      if (attempt === 10) throw error
      await sleep(5000)
    }
  }
}

async function waitFor(moment: bigint, why: string) {
  for (let announced = false; ; announced = true) {
    const now = await chainTime()
    if (now > moment + 5n) return
    if (!announced) log(`waiting about ${moment + 5n - now}s for ${why}`)
    await sleep(5000)
  }
}

async function fund(key: Keypair) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(`https://friendbot.stellar.org/?addr=${key.publicKey()}`)
    if (response.ok) return
    if (attempt === 5) throw new Error(`friendbot answered ${response.status}`)
    await sleep(3000)
  }
}

/** Open the account's trustline for TUSDC, or set how much it may hold. */
async function trust(key: Keypair, limit?: string) {
  const tx = new TransactionBuilder(await server.getAccount(key.publicKey()), { fee: BASE_FEE, networkPassphrase })
    .addOperation(Operation.changeTrust({ asset, limit }))
    .setTimeout(60)
    .build()
  tx.sign(key)
  const sent = await server.sendTransaction(tx)
  if (sent.status === 'ERROR') throw new Error(`trustline refused: ${JSON.stringify(sent.errorResult)}`)
  const done = await server.pollTransaction(sent.hash, { attempts: 30 })
  if (done.status !== 'SUCCESS') throw new Error(`trustline transaction ${sent.hash} ended as ${done.status}`)
  return sent.hash
}

/** TUSDC balance of an account or contract, in smallest units, read by simulation. */
async function balance(address: string): Promise<bigint> {
  const tx = new TransactionBuilder(new Account(Keypair.random().publicKey(), '0'), { fee: BASE_FEE, networkPassphrase })
    .addOperation(new Contract(tokenId).call('balance', nativeToScVal(address, { type: 'address' })))
    .setTimeout(30)
    .build()
  const sim = await server.simulateTransaction(tx)
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result) throw new Error(`could not read the balance of ${address}`)
  return scValToNative(sim.result.retval) as bigint
}

const options = (key: Keypair, contractId: string) => ({
  contractId,
  rpcUrl,
  networkPassphrase,
  publicKey: key.publicKey(),
  ...contract.basicNodeSigner(key, networkPassphrase),
})
const landed = (key: Keypair) => new Landed(options(key, landedId))

interface Step {
  what: string
  by: string
  tx: string
}

/** Sign and send one contract call, make sure it succeeded, and note its hash. */
async function send<T>(
  steps: Step[],
  what: string,
  by: string,
  build: Promise<contract.AssembledTransaction<contract.Result<T>>>,
): Promise<T> {
  const assembled = await build
  const simulated = assembled.result
  if (simulated.isErr()) throw new Error(`${what}: the contract refused with ${simulated.unwrapErr().message}`)
  const sent = await assembled.signAndSend()
  const hash = sent.sendTransactionResponse?.hash
  if (!hash || sent.getTransactionResponse?.status !== 'SUCCESS') throw new Error(`${what}: transaction did not succeed`)
  steps.push({ what, by, tx: hash })
  log(`  ${what}  (${hash.slice(0, 8)})`)
  return sent.result.unwrap()
}

/**
 * Orders are numbered in sequence, so if anyone else places one in the same few seconds, ours was
 * prepared for a number that is now taken and fails on chain. Preparing it again is safe.
 */
async function retrying<T>(attemptOnce: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await attemptOnce()
    } catch (error) {
      if (attempt === 5 || !String(error).includes('transaction did not succeed')) throw error
      log('  another order landed at the same moment; preparing this one again')
      await sleep(2000 + Math.random() * 3000)
    }
  }
}

async function main() {
  const startedAt = new Date().toISOString()
  log('making accounts')
  const buyer = Keypair.random()
  const receiver = Keypair.random()
  const arbiter = Keypair.random()
  const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'] as const
  type Name = (typeof names)[number]
  const suppliers = Object.fromEntries(names.map((n) => [n, Keypair.random()])) as Record<Name, Keypair>
  const everyone = [buyer, receiver, arbiter, ...Object.values(suppliers)]
  await Promise.all(everyone.map(fund))
  await Promise.all([buyer, ...Object.values(suppliers)].map((key) => trust(key)))

  log('claiming test dollars for the buyer')
  const faucet = new Faucet(options(buyer, deployment.faucet.contractId))
  const claim = await (await faucet.claim({ to: buyer.publicKey() })).signAndSend()
  const claimed = claim.result.unwrap()
  check('buyer balance after the claim', await balance(buyer.publicKey()), claimed)
  const lockedBefore = await balance(landedId)

  const titles: Record<Name, string> = {
    A: 'Everything arrives',
    B: '30% advance, then 92 of 100 arrive',
    C: 'It arrives in two loads',
    D: 'The supplier disputes the count and the arbiter decides',
    E: 'More arrives than was ordered',
    F: 'The supplier disputes the count and the arbiter never answers',
    G: 'The store keeper counts too many and the buyer disputes',
    H: 'The goods arrive, nobody records them, and the supplier claims the delivery',
    I: 'The supplier claims goods that never came',
    J: 'The supplier cannot receive money on the day',
  }
  const steps = Object.fromEntries(names.map((n) => [n, [] as Step[]])) as Record<Name, Step[]>
  const ids = {} as Record<Name, bigint>
  const paidTo = async (n: Name, whole: bigint) =>
    check(`${n}: supplier's balance`, await balance(suppliers[n].publicKey()), whole * ONE)

  const reclaimable: Name[] = ['B', 'D', 'F', 'G', 'I', 'J']
  const start = await chainTime()
  const reclaimDeadline = start + 900n

  for (const n of names) {
    log(`${n}: ${titles[n]}`)
    const deadline = reclaimable.includes(n) ? reclaimDeadline : start + 7200n
    ids[n] = await retrying(() => send(steps[n], 'buyer locks 10,000 TUSDC for 100 solar panels', 'buyer',
      landed(buyer).create_order({
        buyer: buyer.publicKey(),
        supplier: suppliers[n].publicKey(),
        receiver: receiver.publicKey(),
        arbiter: arbiter.publicKey(),
        token: tokenId,
        lines: [{ label: 'Solar panel, 550 W (SYNTHETIC)', qty_ordered: panels(100), unit_price: PRICE }],
        terms: {
          deadline,
          accept_by: deadline,
          dispute_window: DISPUTE_WINDOW,
          ruling_window: n === 'H' ? RULING_WINDOW_H : RULING_WINDOW,
          advance_bps: n === 'B' ? 3000 : 0,
        },
      })))
    await send(steps[n], n === 'B' ? 'supplier accepts and is paid the 3,000 advance' : 'supplier accepts', 'supplier',
      landed(suppliers[n]).accept({ order_id: ids[n] }))
    await paidTo(n, n === 'B' ? 3000n : 0n)
  }

  const count = (n: Name, qty: number) =>
    send(steps[n], `receiver counts ${qty} panels`, 'receiver',
      landed(receiver).record_receipt({ order_id: ids[n], line: 0, qty: panels(qty), evidence: undefined }))
  const dispute = (n: Name, who: 'buyer' | 'supplier') => {
    const key = who === 'buyer' ? buyer : suppliers[n]
    return send(steps[n], `${who} disputes the count`, who,
      landed(key).dispute({ order_id: ids[n], receipt: 0, by: key.publicKey() }))
  }
  const claimDelivery = (n: Name) =>
    send(steps[n], 'supplier claims that 100 panels were delivered', 'supplier',
      landed(suppliers[n]).claim_delivery({ order_id: ids[n], line: 0, qty: panels(100), evidence: undefined }))
  const settle = (n: Name, receipt: number, what: string) =>
    send(steps[n], what, 'anyone', landed(receiver).settle_receipt({ order_id: ids[n], receipt }))
  const collect = (n: Name, amount: string) =>
    send(steps[n], `supplier collects ${amount}`, 'supplier', landed(suppliers[n]).withdraw({ order_id: ids[n] }))

  log('counting deliveries')
  await count('D', 90)
  await dispute('D', 'supplier')
  await send(steps.D, 'arbiter rules that 95 arrived: 9,500 is the supplier\'s', 'arbiter',
    landed(arbiter).rule({ order_id: ids.D, receipt: 0, qty_final: panels(95) }))
  await collect('D', '9,500')
  await paidTo('D', 9500n)

  await count('F', 90)
  await dispute('F', 'supplier')

  await count('G', 100)
  await dispute('G', 'buyer')
  await send(steps.G, 'arbiter rules that 80 arrived: 8,000 is the supplier\'s', 'arbiter',
    landed(arbiter).rule({ order_id: ids.G, receipt: 0, qty_final: panels(80) }))
  await collect('G', '8,000')
  await paidTo('G', 8000n)

  await count('A', 100)
  await count('B', 92)
  await count('C', 60)
  await count('E', 105)
  await count('J', 92)
  steps.J.push({ what: 'supplier limits their account to 1 TUSDC, so it cannot take the payment', by: 'supplier', tx: await trust(suppliers.J, '1') })
  await claimDelivery('I')
  await claimDelivery('H')
  await paidTo('H', 0n)

  await waitFor((await chainTime()) + DISPUTE_WINDOW, 'the dispute windows and the receiver\'s time to answer to end')
  await send(steps.H, 'the receiver never answered; arbiter confirms 100 arrived: 10,000 is the supplier\'s', 'arbiter',
    landed(arbiter).rule({ order_id: ids.H, receipt: 0, qty_final: panels(100) }))
  await collect('H', '10,000')
  await paidTo('H', 10000n)
  await settle('J', 0, 'no dispute in time: the order settles anyway, and 9,200 waits for the supplier')
  const waiting = (await landed(buyer).get_order({ order_id: ids.J })).result.unwrap()
  check('J: money waiting for the supplier', waiting.unpaid, 9200n * ONE)
  await settle('A', 0, 'no dispute in time: 10,000 is the supplier\'s')
  await collect('A', '10,000')
  await paidTo('A', 10000n)
  await settle('B', 0, 'no dispute in time: 6,200 more is the supplier\'s, 9,200 in total')
  await collect('B', 'the 6,200')
  await paidTo('B', 9200n)
  await settle('C', 0, 'no dispute in time: 6,000 for the first load is the supplier\'s')
  await collect('C', '6,000')
  await paidTo('C', 6000n)
  await settle('E', 0, 'no dispute in time: the supplier has earned the 100 ordered, not the 105')
  await collect('E', '10,000')
  await paidTo('E', 10000n)
  await settle('F', 0, 'the arbiter did not answer in time: the count of 90 stands, 9,000 is the supplier\'s')
  await collect('F', '9,000')
  await paidTo('F', 9000n)

  await count('C', 40)
  await waitFor((await chainTime()) + DISPUTE_WINDOW, "the second load's dispute window to end")
  await settle('C', 1, 'no dispute in time: the last 4,000 is the supplier\'s')
  await collect('C', 'the last 4,000')
  await paidTo('C', 10000n)

  // The buyer waits one dispute window past the deadline: that is the supplier's time to claim.
  await waitFor(reclaimDeadline + DISPUTE_WINDOW, 'the deadline, and the supplier\'s last chance to claim, to pass')
  await settle('I', 0, 'neither the receiver nor the arbiter confirmed the claim: nothing is paid for it')
  await paidTo('I', 0n)
  const refunds: Record<Name, bigint> = { A: 0n, B: 800n, C: 0n, D: 500n, E: 0n, F: 1000n, G: 2000n, H: 0n, I: 10000n, J: 800n }
  for (const n of reclaimable) {
    await send(steps[n], `deadline passed: buyer takes back ${refunds[n].toLocaleString('en-US')} for what did not arrive`, 'buyer',
      landed(buyer).reclaim({ order_id: ids[n] }))
  }

  steps.J.push({ what: 'later, the supplier raises their limit', by: 'supplier', tx: await trust(suppliers.J) })
  await collect('J', '9,200')
  await paidTo('J', 9200n)

  log('checking the final state of every order')
  const paid: Record<Name, bigint> = { A: 10000n, B: 9200n, C: 10000n, D: 9500n, E: 10000n, F: 9000n, G: 8000n, H: 10000n, I: 0n, J: 9200n }
  const scenarios = []
  for (const n of names) {
    const order = (await landed(buyer).get_order({ order_id: ids[n] })).result.unwrap()
    check(`${n}: status`, order.status.tag, 'Closed')
    check(`${n}: paid`, order.paid, paid[n] * ONE)
    check(`${n}: returned`, order.refunded, refunds[n] * ONE)
    check(`${n}: paid + returned`, order.paid + order.refunded, order.funded)
    check(`${n}: nothing still waiting`, order.unpaid, 0n)
    await paidTo(n, paid[n])
    scenarios.push({
      id: n,
      title: titles[n],
      orderId: Number(ids[n]),
      locked: '10000',
      supplierReceived: paid[n].toString(),
      buyerGotBack: refunds[n].toString(),
      supplier: suppliers[n].publicKey(),
      steps: steps[n],
    })
  }
  const totalPaid = Object.values(paid).reduce((a, b) => a + b, 0n)
  check('buyer balance at the end', await balance(buyer.publicKey()), claimed - totalPaid * ONE)
  check('TUSDC left in the contract from these orders', (await balance(landedId)) - lockedBefore, 0n)

  const out = new URL('../../deployments/scenarios.json', import.meta.url)
  writeFileSync(out, JSON.stringify({
    network: 'testnet',
    note: 'SYNTHETIC orders in a test token. Every figure below was checked against the chain by scripts/scenarios/run.ts.',
    ranAt: startedAt,
    explorer: 'https://stellar.expert/explorer/testnet/tx/',
    landed: landedId,
    token: tokenId,
    buyer: buyer.publicKey(),
    receiver: receiver.publicKey(),
    arbiter: arbiter.publicKey(),
    scenarios,
  }, null, 2) + '\n')
  log('all ten scenarios ran and every figure matched. Wrote deployments/scenarios.json')
}

main().catch((error) => {
  console.error(`\nFAILED: ${error instanceof Error ? error.message : error}`)
  process.exit(1)
})
