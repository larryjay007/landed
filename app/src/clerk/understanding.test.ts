import { describe, expect, it } from 'vitest'
import { type Understanding, goodCount, numbersIn, readUnderstanding } from './understanding'

const said = (arrived: number | null, bad: number | null = null, badIncluded: boolean | null = null): Understanding => ({
  topic: 'report_count',
  language: 'en',
  arrived,
  bad,
  badIncluded,
})

describe('what comes back from the model', () => {
  it('is kept when it is what was asked for', () => {
    expect(readUnderstanding({ topic: 'report_count', language: 'yo', arrived: 92, bad: 8, badIncluded: true })).toEqual({ ...said(92, 8, true), language: 'yo' })
  })
  it('is refused without a topic we know', () => {
    for (const bad of [null, 'hello', [], {}, { topic: 'pay_me' }]) expect(readUnderstanding(bad)).toBeNull()
  })
  it('loses any part that is not the right kind of thing', () => {
    expect(readUnderstanding({ topic: 'other', language: 'English please', arrived: '92', bad: -1, badIncluded: 'yes' })).toEqual({ topic: 'other', language: '', arrived: null, bad: null, badIncluded: null })
    expect(readUnderstanding({ topic: 'other', language: 'en', arrived: Infinity })!.arrived).toBeNull()
  })
  it('never carries a sentence through', () => {
    expect(Object.keys(readUnderstanding({ topic: 'other', reply: 'I have paid you' })!)).not.toContain('reply')
  })
})

describe('numbers in a message', () => {
  it('reads digits in any script', () => {
    expect(numbersIn('92 came, 8 broken')).toEqual([92, 8])
    expect(numbersIn('وصل ٩٢ لوحا')).toEqual([92])
    expect(numbersIn('到了９２件')).toEqual([92])
    expect(numbersIn('९२ आए')).toEqual([92])
  })
  it('tells 1,200 from 92,8', () => {
    expect(numbersIn('1,200 bags')).toEqual([1200])
    expect(numbersIn('92,8')).toEqual([92, 8])
    expect(numbersIn('12.5 tonnes')).toEqual([12.5])
  })
})

describe('how many are good', () => {
  it('takes broken ones off only when they are part of the number', () => {
    expect(goodCount('92 came, 8 of them broken', said(92, 8, true))).toBe(84)
    expect(goodCount('92 good ones and 8 broken', said(92, 8, false))).toBe(92)
  })
  it('does not decide when that is unclear', () => {
    expect(goodCount('92 came 8 broken', said(92, 8, null))).toBeNull()
  })
  it('refuses a number the message does not hold', () => {
    expect(goodCount('92 came', said(100))).toBeNull()
    expect(goodCount('92 came, 8 broken', said(92, 3, true))).toBeNull()
  })
  it('accepts a number written in words', () => {
    expect(goodCount('ninety-two came', said(92))).toBe(92)
  })
  it('gives nothing for no number, none good, or more broken than came', () => {
    expect(goodCount('they came', said(null))).toBeNull()
    expect(goodCount('8 came, 8 broken', said(8, 8, true))).toBeNull()
    expect(goodCount('8 came, 9 broken', said(8, 9, true))).toBeNull()
    expect(goodCount('0 came', said(0))).toBeNull()
  })
})
