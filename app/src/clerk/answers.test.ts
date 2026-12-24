import { describe, expect, it } from 'vitest'
import { type OrderView, type ReceiptView, type Role, actionsFor } from '../actions'
import { type Facts, answer, reportCount } from './answers'
import { dueNow } from './due'
import { topics } from './understanding'
import { buttonTopics, clockTime, languages, lengthOfTime, speak } from './words'

const D = 10_000 // the deadline
const W = 60 // to dispute
const R = 90 // to rule
const unit = 1000n
const usd = 10_000_000n

const view = (over: Partial<OrderView> = {}): OrderView => ({
  status: 'Accepted', acceptBy: 5000, deadline: D, disputeWindow: W, rulingWindow: R, unpaid: 0n, openReceipts: 0, lines: [{ claimOpen: false }], ...over,
})
const receipt = (over: Partial<ReceiptView> = {}): ReceiptView => ({ number: 0, line: 0, state: 'Pending', recordedAt: 6000, disputedAt: 0, qtyFinal: 0n, ...over })
const facts = (over: Partial<Facts> = {}): Facts => ({
  view: view(), receipts: [], counted: [], held: 10_000n * usd, paid: 0n, refunded: 0n, advance: 0n, missing: 100n * unit, now: 5500, ...over,
})
const counted = (r: Partial<ReceiptView>, now: number, more: Partial<Facts> = {}) => facts({ receipts: [receipt(r)], counted: [92n * unit], now, view: view({ openReceipts: r.state === 'Settled' ? 0 : 1 }), ...more })

/** Every kind of moment an order can be in. */
const moments: Record<string, Facts> = {
  'waiting for the supplier': facts({ view: view({ status: 'Funded' }), now: 100 }),
  'not accepted in time': facts({ view: view({ status: 'Funded' }), now: 5001 }),
  'goods on the way': facts(),
  'goods on the way, with an advance': facts({ advance: 3000n * usd, paid: 3000n * usd }),
  'money waiting': facts({ view: view({ unpaid: 9200n * usd }) }),
  'supplier claims a delivery': counted({ state: 'Claimed' }, 6010),
  'claim not answered': counted({ state: 'Claimed' }, 6000 + W),
  'claim ran out': counted({ state: 'Claimed' }, 6000 + W + R),
  'count can be disputed': counted({ state: 'Pending' }, 6010),
  'count can be settled': counted({ state: 'Pending' }, 6000 + W),
  'count disputed': counted({ state: 'Disputed', disputedAt: 6020 }, 6030),
  'arbiter ran out of time': counted({ state: 'Disputed', disputedAt: 6020 }, 6020 + R),
  'some arrived, more may come': counted({ state: 'Settled', qtyFinal: 92n * unit }, 7000),
  'after the deadline': facts({ now: D + 1 }),
  'after the last window': facts({ now: D + W + 1 }),
  'after the last window, count open': counted({ state: 'Disputed', recordedAt: D, disputedAt: D + W - 1 }, D + W + 5),
  finished: facts({ view: view({ status: 'Closed' }), held: 0n, paid: 9200n * usd, refunded: 800n * usd }),
  'finished, money waiting': facts({ view: view({ status: 'Closed', unpaid: 9200n * usd }), held: 0n, paid: 9200n * usd, refunded: 800n * usd }),
  cancelled: facts({ view: view({ status: 'Cancelled' }), held: 0n, refunded: 10_000n * usd }),
}
const everyone: (Role | null)[] = ['buyer', 'supplier', 'receiver', 'arbiter', null]
const keys = (...args: Parameters<typeof answer>) => answer(...args).map((s) => s.key)

describe('every question, from everyone, at every moment, in every language', () => {
  for (const [code, words] of Object.entries(languages))
    it(code, () => {
      for (const [moment, f] of Object.entries(moments))
        for (const topic of topics)
          for (const role of everyone) {
            const says = answer(topic, role, f)
            expect(says.length, `${moment}, ${topic}, ${role}`).toBeGreaterThan(0)
            for (const say of says) expect(speak(words, say, 'TUSDC', f.now)).not.toMatch(/[{}]|undefined|NaN/)
          }
    })
})

describe('what is said about money is true at that moment', () => {
  it('says the buyer can cancel only before acceptance', () => {
    for (const [moment, f] of Object.entries(moments))
      for (const topic of topics)
        for (const role of everyone) if (keys(topic, role, f).includes('can_cancel')) expect(f.view.status, moment).toBe('Funded')
  })
  it('says the supplier can accept only while they can', () => {
    for (const topic of topics) expect(keys(topic, 'supplier', moments['not accepted in time']!)).not.toContain('accept_first')
  })
  it('offers taking money back only when the contract would allow it', () => {
    for (const [moment, f] of Object.entries(moments))
      for (const topic of topics)
        if (keys(topic, 'buyer', f).includes('now_reclaim')) expect(actionsFor('buyer', f.view, f.receipts, f.now).map((a) => a.kind), moment).toContain('reclaim')
  })
  it('never promises a date that has passed', () => {
    for (const [moment, f] of Object.entries(moments))
      for (const topic of topics)
        for (const role of everyone) for (const say of answer(topic, role, f)) if (say.time !== undefined) expect(say.time, `${moment}, ${topic}: ${say.key}`).toBeGreaterThanOrEqual(f.now)
  })
  it('mentions the advance whenever it could mislead not to', () => {
    const f = moments['goods on the way, with an advance']!
    for (const topic of ['money_safe', 'short_delivery', 'nothing_arrived'] as const) expect(keys(topic, 'buyer', f)).toContain('advance')
    expect(keys('money_safe', 'buyer', moments['goods on the way']!)).not.toContain('advance')
  })
  it('gives the amounts the contract holds', () => {
    expect(speak(languages.en!, answer('what_now', 'buyer', moments.finished!)[0]!, 'TUSDC', 0)).toBe('This order is finished. The supplier received 9,200 TUSDC and the buyer got 800 TUSDC back.')
  })
  it('tells only the buyer and the supplier to press Dispute', () => {
    const f = moments['count can be disputed']!
    expect(keys('count_wrong', 'supplier', f)).toContain('can_dispute')
    expect(keys('count_wrong', 'buyer', f)).toContain('can_dispute')
    expect(keys('count_wrong', 'receiver', f)).not.toContain('can_dispute')
    expect(keys('count_wrong', 'buyer', moments['count can be settled']!)).not.toContain('can_dispute')
  })
})

describe('reporting a count', () => {
  const report = (qty: bigint | null, role: Role | null, f: Facts) => reportCount(qty, role, role ? actionsFor(role, f.view, f.receipts, f.now) : [], f)
  const now = moments['goods on the way']!

  it('offers the store keeper a button', () => {
    const r = report(92n * unit, 'receiver', now)
    expect(r.offer).toEqual({ action: { kind: 'record', line: 0 }, qty: 92n * unit })
    expect(r.says.map((s) => s.key)).toEqual(['propose', 'nothing_yet'])
  })
  it('offers it to nobody else', () => {
    for (const role of ['buyer', 'supplier', 'arbiter', null] as const) expect(report(92n * unit, role, now)).toEqual({ says: [{ key: 'only_keeper' }], offer: null })
  })
  it('asks when the number is missing or not a count', () => {
    for (const qty of [null, 0n, -1n]) expect(report(qty, 'receiver', now)).toEqual({ says: [{ key: 'ask_good' }], offer: null })
  })
  it('points out more than was ordered', () => {
    expect(report(105n * unit, 'receiver', now).says.map((s) => s.key)).toContain('over_ordered')
    expect(report(100n * unit, 'receiver', now).says.map((s) => s.key)).not.toContain('over_ordered')
    const after92 = counted({ state: 'Settled', qtyFinal: 92n * unit }, 7000, { missing: 8n * unit })
    expect(report(20n * unit, 'receiver', after92).says).toContainEqual({ key: 'over_ordered', qty: 8n * unit })
  })
  it('answers an open claim, because a new count is refused then', () => {
    const f = counted({ state: 'Claimed' }, 6010, { view: view({ openReceipts: 1, lines: [{ claimOpen: true }] }) })
    expect(report(92n * unit, 'receiver', f).offer!.action).toEqual({ kind: 'answer', receipt: 0, line: 0 })
  })
  it('offers nothing before acceptance, after the deadline, when finished, or with several items', () => {
    for (const f of [moments['waiting for the supplier']!, moments['not accepted in time']!, moments['after the deadline']!, moments.finished!, moments.cancelled!, facts({ view: view({ lines: [{ claimOpen: false }, { claimOpen: false }] }) })])
      expect(report(92n * unit, 'receiver', f).offer).toBeNull()
  })
})

describe('the word lists', () => {
  const gaps = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join()
  const en = languages.en!
  for (const [code, words] of Object.entries(languages))
    it(`${code} has every sentence, with the same gaps as English`, () => {
      for (const part of ['sentences', 'questions', 'roles', 'ui'] as const) {
        expect(Object.keys(words[part]).sort()).toEqual(Object.keys(en[part]).sort())
        for (const [key, text] of Object.entries(words[part])) {
          expect(text.trim(), key).not.toBe('')
          expect(gaps(text), `${code} ${key}`).toBe(gaps((en[part] as Record<string, string>)[key]!))
        }
      }
    })
  it('names the page’s own buttons as the page does', () => {
    for (const words of Object.values(languages)) {
      expect(words.sentences.can_dispute).toContain('Dispute it')
      expect(words.sentences.claim_backup).toContain('Claim delivery')
    }
  })
  it('offers questions that need no model', () => {
    for (const topic of buttonTopics) expect(['report_count', 'other']).not.toContain(topic)
  })
  it('writes digits 0 to 9 in every language', () => {
    for (const words of Object.values(languages)) {
      expect(clockTime(words, 1_798_120_000, 1_798_120_000 - 86_400 * 3)).toMatch(/^[^٠-٩۰-۹]*$/)
      expect(lengthOfTime(words, 3600)).toMatch(/1|ساعة/)
    }
    expect(lengthOfTime(en, 60)).toBe('1 minute')
    expect(lengthOfTime(en, 90)).toBe('90 seconds')
    expect(lengthOfTime(en, 172_800)).toBe('2 days')
  })
})

describe('what is due', () => {
  const due = (moment: string) => dueNow(moments[moment]!.view, moments[moment]!.receipts, moments[moment]!.now).map((d) => d.kind)
  it('is a count whose time is up', () => {
    for (const m of ['count can be settled', 'arbiter ran out of time', 'claim ran out']) expect(due(m), m).toEqual(['settle'])
  })
  it('is money waiting, even on a finished order', () => {
    expect(due('money waiting')).toEqual(['collect'])
    expect(due('finished, money waiting')).toEqual(['collect'])
  })
  it('is nothing while a person can still act', () => {
    for (const m of ['waiting for the supplier', 'not accepted in time', 'goods on the way', 'count can be disputed', 'count disputed', 'supplier claims a delivery', 'claim not answered', 'after the last window', 'finished', 'cancelled'])
      expect(due(m), m).toEqual([])
  })
})

describe('one answer', () => {
  it('never says the same sentence twice', () => {
    for (const [moment, f] of Object.entries(moments))
      for (const topic of topics)
        for (const role of everyone) {
          const said = keys(topic, role, f)
          expect(new Set(said).size, `${moment}, ${topic}, ${role}: ${said}`).toBe(said.length)
        }
  })
})
