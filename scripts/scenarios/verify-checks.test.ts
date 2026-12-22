import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { compare, moved, readmeTable, show, toUnits, type Movement } from './verify-checks.ts'

const ONE = 10_000_000n

test('amounts become smallest units without floating point', () => {
  assert.equal(toUnits('10,000'), 10_000n * ONE)
  assert.equal(toUnits('9200.0000000'), 9_200n * ONE)
  assert.equal(toUnits('0.0000001'), 1n)
  assert.equal(toUnits('0'), 0n)
})

test('anything that is not an amount is refused, not read as zero', () => {
  for (const bad of ['', '-1', '1.00000001', 'about 9', '1e3']) assert.throws(() => toUnits(bad), /not an amount/)
})

test('smallest units are shown back as people write them', () => {
  assert.equal(show(9_200n * ONE), '9,200')
  assert.equal(show(9_200n * ONE + 5_000_000n), '9,200.5')
})

test("the real README's table is read: ten rows, A to J", () => {
  const rows = readmeTable(readFileSync(new URL('../../README.md', import.meta.url), 'utf8'))
  assert.equal([...rows.keys()].join(''), 'ABCDEFGHIJ')
  assert.deepEqual(rows.get('B'), { supplier: 9_200n * ONE, buyer: 800n * ONE })
})

test('a README without the section, or with a letter twice, is an error', () => {
  assert.throws(() => readmeTable('# nothing here'), /no "## See it on testnet"/)
  assert.throws(() => readmeTable('## See it on testnet\n| A | x | 1 | 0 |\n| A | x | 1 | 0 |\n'), /twice/)
})

const token = { code: 'TUSDC', issuer: 'GISSUER' }
const movement = (over: Partial<Movement>): Movement => ({
  type: 'transfer', asset_code: 'TUSDC', asset_issuer: 'GISSUER', from: 'CLANDED', to: 'GSUPPLIER', amount: '10.0000000', ...over,
})

test('only the right token, moved in the right direction, is counted', () => {
  const all = [
    movement({}),
    movement({ amount: '2.5000000' }),
    movement({ asset_issuer: 'GSOMEONEELSE' }),
    movement({ asset_code: 'USDC' }),
    movement({ from: 'GSUPPLIER', to: 'CLANDED' }),
    movement({ to: 'GBUYER' }),
    movement({ type: 'mint' }),
  ]
  assert.equal(moved(all, token, 'CLANDED', 'GSUPPLIER'), 125_000_000n)
})

const recorded = { id: 'B', locked: '10000', supplierReceived: '9200', buyerGotBack: '800' }
const row = { supplier: 9_200n * ONE, buyer: 800n * ONE }
const chain = { locked: 10_000n * ONE, supplier: 9_200n * ONE, buyer: 800n * ONE }

test('agreement between README, file and chain reports nothing', () => {
  assert.deepEqual(compare(recorded, row, chain), [])
})

test('a changed README figure is reported', () => {
  const problems = compare(recorded, { ...row, supplier: 9_300n * ONE }, chain)
  assert.equal(problems.length, 1)
  assert.match(problems[0]!, /README says the supplier received 9,300/)
})

test('a chain that disagrees with the file is reported, including money left over', () => {
  const problems = compare(recorded, row, { ...chain, buyer: 700n * ONE })
  assert.match(problems.join('\n'), /buyer got back 700 on chain/)
  assert.match(problems.join('\n'), /is not the 10,000 locked/)
})

test('a scenario missing from the README is reported', () => {
  assert.match(compare(recorded, undefined, chain)[0]!, /no row/)
})
