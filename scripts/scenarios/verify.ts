/**
 * Checks the README's claims against Stellar testnet: `npm run verify`.
 *
 * It reads every transaction recorded in deployments/scenarios.json back from Horizon and adds up what the
 * test token actually did in each scenario: what the buyer locked, what reached the supplier, what came back
 * to the buyer. Those sums must equal the recorded file and the README's table. It changes nothing on chain,
 * needs no keys, and takes about a minute.
 */
import { readFileSync } from 'node:fs'
import { scValToNative, xdr } from '@stellar/stellar-sdk'
import { compare, moved, readmeTable, show, type Movement, type Recorded } from './verify-checks.ts'

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')

interface Scenario extends Recorded {
  title: string
  supplier: string
  steps: { what: string; tx: string }[]
}

const readme = read('README.md')
const deployment = JSON.parse(read('deployments/testnet.json'))
const record = JSON.parse(read('deployments/scenarios.json'))
const horizon = 'https://horizon-testnet.stellar.org'
const token = { code: deployment.token.code as string, issuer: deployment.token.issuer as string }
const landed = deployment.landed.contractId as string

interface Operation {
  type: string
  transaction_successful: boolean
  parameters?: { value: string }[] | null
  asset_balance_changes?: Movement[] | null
}

async function operations(hash: string): Promise<Operation[]> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(`${horizon}/transactions/${hash}/operations`)
      if (response.status === 404) {
        throw new Error(`testnet does not know transaction ${hash}. If testnet has been reset, run "npm run scenarios" again.`)
      }
      if (!response.ok) throw new Error(`Horizon answered ${response.status} for ${hash}`)
      const body = (await response.json()) as { _embedded: { records: Operation[] } }
      return body._embedded.records
    } catch (error) {
      if (attempt === 5 || String(error).includes('does not know')) throw error
      await new Promise((done) => setTimeout(done, 2000 * attempt))
    }
  }
}

const problems: string[] = []

// What the README and the two deployment files say about each other.
if (record.landed !== landed) problems.push(`the scenarios ran against ${record.landed}, but testnet.json names ${landed}`)
if (record.token !== deployment.token.contractId) problems.push('the scenarios used a different token from the one in testnet.json')
for (const [name, id] of [['Landed', landed], ['token', deployment.token.contractId], ['faucet', deployment.faucet.contractId]]) {
  if (!readme.includes(id)) problems.push(`the README does not give the ${name} address ${id}`)
}
const ranOn = new Date(record.ranAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
if (!readme.includes(`on ${ranOn}`)) problems.push(`the recorded scenarios ran on ${ranOn}, and the README does not say so`)

const table = readmeTable(readme)
const scenarios = record.scenarios as Scenario[]
for (const id of table.keys()) {
  if (!scenarios.some((s) => s.id === id)) problems.push(`${id}: in the README's table, but not in scenarios.json`)
}

let checked = 0
for (const scenario of scenarios) {
  const movements: Movement[] = []
  for (const step of scenario.steps) {
    for (const operation of await operations(step.tx)) {
      if (!operation.transaction_successful) problems.push(`${scenario.id}: "${step.what}" failed on chain (${step.tx})`)
      if (operation.type === 'invoke_host_function') {
        const contractId = scValToNative(xdr.ScVal.fromXDR(operation.parameters![0]!.value, 'base64'))
        if (contractId !== landed) problems.push(`${scenario.id}: "${step.what}" did not call Landed (${step.tx})`)
      }
      movements.push(...(operation.asset_balance_changes ?? []))
    }
    checked++
  }
  const chain = {
    locked: moved(movements, token, record.buyer, landed),
    supplier: moved(movements, token, landed, scenario.supplier),
    buyer: moved(movements, token, landed, record.buyer),
  }
  problems.push(...compare(scenario, table.get(scenario.id), chain))
  console.log(`${scenario.id}  locked ${show(chain.locked)}, supplier ${show(chain.supplier)}, buyer back ${show(chain.buyer)}  (${scenario.title})`)
}

if (problems.length > 0) {
  console.error(`\nNOT VERIFIED:\n${problems.map((p) => `  - ${p}`).join('\n')}`)
  process.exit(1)
}
console.log(`\nVerified: ${scenarios.length} scenarios and ${checked} transactions on testnet match the README.`)
