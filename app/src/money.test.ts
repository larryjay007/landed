import { describe, expect, it } from 'vitest'
import { formatMoney, formatQty, lineValue, parseMoney, parseQty } from './money'

describe('reading what a person typed', () => {
  it('turns dollars into the token’s smallest units exactly', () => {
    expect(parseMoney('100')).toBe(1_000_000_000n)
    expect(parseMoney('0.1')).toBe(1_000_000n)
    expect(parseMoney('19.99')).toBe(199_900_000n)
    expect(parseMoney('1,250.5')).toBe(12_505_000_000n)
    expect(parseMoney('0.0000001')).toBe(1n)
  })

  it('turns a quantity into thousandths exactly', () => {
    expect(parseQty('92')).toBe(92_000n)
    expect(parseQty('92.5')).toBe(92_500n)
    expect(parseQty('0.001')).toBe(1n)
  })

  it('refuses what it cannot represent instead of rounding it', () => {
    expect(parseQty('1.0005')).toBeNull()
    expect(parseMoney('0.00000001')).toBeNull()
    for (const bad of ['', ' ', '-1', 'abc', '1e3', '1.2.3', '.']) {
      expect(parseMoney(bad), bad).toBeNull()
      expect(parseQty(bad), bad).toBeNull()
    }
  })
})

describe('showing figures', () => {
  it('groups thousands and drops trailing zeros', () => {
    expect(formatMoney(100_000_000_000n)).toBe('10,000')
    expect(formatMoney(92_000_000_000n)).toBe('9,200')
    expect(formatMoney(199_900_000n)).toBe('19.99')
    expect(formatMoney(1n)).toBe('0.0000001')
    expect(formatMoney(0n)).toBe('0')
    expect(formatQty(92_500n)).toBe('92.5')
    expect(formatQty(1_234_000n)).toBe('1,234')
  })

  it('does not lose precision on figures too large for a JavaScript number', () => {
    expect(formatMoney(123_456_789_012_345_678_901n)).toBe('12,345,678,901,234.5678901')
  })
})

describe('what a line is worth', () => {
  it('rounds down once, like the contract', () => {
    expect(lineValue(100_000n, 1_000_000_000n)).toBe(100_000_000_000n)
    expect(lineValue(1_500n, 3n)).toBe(4n)
  })
})
