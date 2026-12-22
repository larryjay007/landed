import { Keypair } from '@stellar/stellar-sdk'
import { describe, expect, it } from 'vitest'
import { type Parties, buyerCountsOwnGoods, partiesProblem, span, walletTimings, readLine } from './terms'

const [buyer, supplier, receiver, arbiter] = [0, 1, 2, 3].map(() => Keypair.random().publicKey()) as [string, string, string, string]
const good: Parties = { buyer, supplier, receiver, arbiter }
const problem = (change: Partial<Parties>) => partiesProblem({ ...good, ...change })

describe('who may be who on an order', () => {
  it('takes four different accounts', () => {
    expect(partiesProblem(good)).toBe('')
  })

  // The same five combinations the contract refuses with BadRoles (create_order in lib.rs).
  it('refuses everything the contract refuses', () => {
    expect(problem({ supplier: buyer })).not.toBe('')
    expect(problem({ receiver: supplier })).not.toBe('')
    expect(problem({ arbiter: buyer })).not.toBe('')
    expect(problem({ arbiter: supplier })).not.toBe('')
    expect(problem({ arbiter: receiver })).not.toBe('')
  })

  it('allows a buyer to count their own goods, and knows to warn about it', () => {
    expect(problem({ receiver: buyer })).toBe('')
    expect(buyerCountsOwnGoods({ buyer, receiver: buyer })).toBe(true)
    expect(buyerCountsOwnGoods(good)).toBe(false)
  })

  it('asks for a real account address', () => {
    expect(problem({ supplier: '' })).toBe('Add the supplier’s address.')
    expect(problem({ receiver: 'GABC' })).toContain('store keeper’s address is not a Stellar account')
    expect(problem({ arbiter: arbiter.slice(0, -1) + (arbiter.endsWith('A') ? 'B' : 'A') })).toContain('not a Stellar account')
  })
})

describe('time limits', () => {
  it('always leaves time to deliver after the last moment to accept', () => {
    for (const t of Object.values(walletTimings)) expect(t.acceptIn).toBeLessThanOrEqual(t.deadlineIn / 2)
  })

  it('reads as days, hours, minutes or seconds', () => {
    expect([span(90 * 86400), span(3 * 3600), span(15 * 60), span(45)]).toEqual(['90 days', '3 hours', '15 minutes', '45 seconds'])
  })
})

describe('what is being bought', () => {
  it('accepts a line the contract accepts, up to its limits', () => {
    expect(readLine('Solar panel', '100', '100').problem).toBe('')
    expect(readLine('x'.repeat(64), '1,000,000,000', '100,000,000,000').problem).toBe('')
  })

  it('refuses what the contract would refuse, before anything is signed', () => {
    expect(readLine(' ', '1', '1').problem).toContain('Say what')
    expect(readLine('x'.repeat(65), '1', '1').problem).toContain('shorter')
    expect(readLine('x', '0', '1').problem).toContain('quantity')
    expect(readLine('x', '-1', '1').problem).toContain('quantity')
    expect(readLine('x', '1000000000.001', '1').problem).toContain('at most 1,000,000,000')
    expect(readLine('x', '1', 'abc').problem).toContain('price')
    expect(readLine('x', '1', '100000000000.0000001').problem).toContain('at most 100,000,000,000')
    expect(readLine('x', '0.001', '0.0000001').problem).toContain('too little')
  })

  it('counts the description in bytes, as the contract does', () => {
    expect(readLine('é'.repeat(33), '1', '1').problem).toContain('shorter')
  })
})
