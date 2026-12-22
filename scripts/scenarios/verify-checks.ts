/**
 * The checks behind `npm run verify`, kept free of network calls so they can be tested.
 *
 * Amounts are compared in the token's smallest units (7 decimals), as bigints: never as floats.
 */

/** Seven decimals, like every Stellar asset. */
const DECIMALS = 7

/** "10,000", "9200" or "10000.0000000" in whole tokens, to smallest units. Throws on anything else. */
export function toUnits(text: string): bigint {
  const plain = text.replaceAll(',', '').trim()
  const match = /^(\d+)(?:\.(\d{1,7}))?$/.exec(plain)
  if (!match) throw new Error(`not an amount: "${text}"`)
  const fraction = (match[2] ?? '').padEnd(DECIMALS, '0')
  return BigInt(match[1]!) * 10n ** BigInt(DECIMALS) + BigInt(fraction)
}

export interface ReadmeRow {
  supplier: bigint
  buyer: bigint
}

/**
 * The scenario table under "## See it on testnet": one row per letter, the last two cells being what the
 * supplier received and what the buyer got back.
 */
export function readmeTable(readme: string): Map<string, ReadmeRow> {
  const start = readme.indexOf('## See it on testnet')
  if (start < 0) throw new Error('the README has no "## See it on testnet" section')
  const end = readme.indexOf('\n## ', start + 1)
  const section = readme.slice(start, end < 0 ? undefined : end)
  const rows = new Map<string, ReadmeRow>()
  for (const line of section.split('\n')) {
    const cells = line.split('|').map((cell) => cell.trim())
    // "| A | What happened | 10,000 | 0 |" splits into ['', 'A', ..., '10,000', '0', '']
    if (cells.length !== 6 || !/^[A-Z]$/.test(cells[1]!)) continue
    if (rows.has(cells[1]!)) throw new Error(`the README lists scenario ${cells[1]} twice`)
    rows.set(cells[1]!, { supplier: toUnits(cells[3]!), buyer: toUnits(cells[4]!) })
  }
  return rows
}

/** One movement of the test token inside a transaction, as Horizon reports it. */
export interface Movement {
  asset_code?: string
  asset_issuer?: string
  type: string
  from?: string
  to?: string
  amount: string
}

export interface Token {
  code: string
  issuer: string
}

/** Total of `token` moved from `from` to `to` across the given movements. */
export function moved(movements: Movement[], token: Token, from: string, to: string): bigint {
  return movements
    .filter(
      (m) =>
        m.type === 'transfer' &&
        m.asset_code === token.code &&
        m.asset_issuer === token.issuer &&
        m.from === from &&
        m.to === to,
    )
    .reduce((total, m) => total + toUnits(m.amount), 0n)
}

/** What one recorded scenario says, as written in deployments/scenarios.json. */
export interface Recorded {
  id: string
  locked: string
  supplierReceived: string
  buyerGotBack: string
}

/** What the chain says happened in one scenario's transactions. */
export interface OnChain {
  locked: bigint
  supplier: bigint
  buyer: bigint
}

/** Every disagreement between the README, the recorded file and the chain for one scenario. */
export function compare(recorded: Recorded, row: ReadmeRow | undefined, chain: OnChain): string[] {
  const problems: string[] = []
  const id = recorded.id
  const fileLocked = toUnits(recorded.locked)
  const fileSupplier = toUnits(recorded.supplierReceived)
  const fileBuyer = toUnits(recorded.buyerGotBack)
  if (!row) problems.push(`${id}: the README's table has no row for it`)
  else {
    if (row.supplier !== fileSupplier) problems.push(`${id}: README says the supplier received ${show(row.supplier)}, the recorded file says ${show(fileSupplier)}`)
    if (row.buyer !== fileBuyer) problems.push(`${id}: README says the buyer got back ${show(row.buyer)}, the recorded file says ${show(fileBuyer)}`)
  }
  if (chain.locked !== fileLocked) problems.push(`${id}: the buyer locked ${show(chain.locked)} on chain, the recorded file says ${show(fileLocked)}`)
  if (chain.supplier !== fileSupplier) problems.push(`${id}: the supplier received ${show(chain.supplier)} on chain, the recorded file says ${show(fileSupplier)}`)
  if (chain.buyer !== fileBuyer) problems.push(`${id}: the buyer got back ${show(chain.buyer)} on chain, the recorded file says ${show(fileBuyer)}`)
  if (chain.supplier + chain.buyer !== chain.locked) {
    problems.push(`${id}: on chain, ${show(chain.supplier)} to the supplier plus ${show(chain.buyer)} back to the buyer is not the ${show(chain.locked)} locked`)
  }
  return problems
}

/** Smallest units back to "9,200" or "9,200.5" for messages. */
export function show(units: bigint): string {
  const scale = 10n ** BigInt(DECIMALS)
  const whole = (units / scale).toLocaleString('en-US')
  const fraction = (units % scale).toString().padStart(DECIMALS, '0').replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : whole
}
