import { describe, expect, it } from 'vitest'
import { type OrderView, type ReceiptView, actionsFor, nextStep } from './actions'

const DEADLINE = 1000
const WINDOW = 60
const RULING = 90

function order(over: Partial<OrderView> = {}): OrderView {
  return {
    status: 'Accepted',
    acceptBy: DEADLINE,
    deadline: DEADLINE,
    disputeWindow: WINDOW,
    rulingWindow: RULING,
    unpaid: 0n,
    openReceipts: 0,
    lines: [{ claimOpen: false }],
    ...over,
  }
}

function receipt(over: Partial<ReceiptView> = {}): ReceiptView {
  return { number: 0, line: 0, state: 'Pending', recordedAt: 500, disputedAt: 0, qtyFinal: 0n, ...over }
}

const kinds = (...args: Parameters<typeof actionsFor>) => actionsFor(...args).map((a) => a.kind)

describe('before the supplier accepts', () => {
  const funded = order({ status: 'Funded' })

  it('lets the supplier accept up to the accept-by time', () => {
    expect(kinds('supplier', funded, [], DEADLINE)).toContain('accept')
    expect(kinds('supplier', funded, [], DEADLINE + 1)).not.toContain('accept')
  })

  it('lets the buyer cancel', () => {
    expect(kinds('buyer', funded, [], 100)).toEqual(['cancel'])
  })

  it('gives the store keeper and the arbiter nothing to do', () => {
    expect(kinds('receiver', funded, [], 100)).toEqual([])
    expect(kinds('arbiter', funded, [], 100)).toEqual([])
  })
})

describe('counting', () => {
  it('is open to the store keeper up to and including the deadline', () => {
    expect(kinds('receiver', order(), [], DEADLINE)).toContain('record')
    expect(kinds('receiver', order(), [], DEADLINE + 1)).not.toContain('record')
  })

  it('is closed on a line with an open claim: the claim has to be answered instead', () => {
    const o = order({ openReceipts: 1, lines: [{ claimOpen: true }] })
    const claimed = [receipt({ state: 'Claimed' })]
    expect(kinds('receiver', o, claimed, 510)).toEqual(['answer'])
  })
})

describe('a count that can still be disputed', () => {
  const o = order({ openReceipts: 1 })
  const rs = [receipt()]

  it('can be disputed by the buyer and by the supplier until the window ends', () => {
    expect(kinds('buyer', o, rs, 559)).toContain('dispute')
    expect(kinds('supplier', o, rs, 559)).toContain('dispute')
    expect(kinds('buyer', o, rs, 560)).not.toContain('dispute')
    expect(kinds('supplier', o, rs, 560)).not.toContain('dispute')
  })

  it('cannot be disputed by the store keeper or the arbiter', () => {
    expect(kinds('receiver', o, rs, 510)).not.toContain('dispute')
    expect(kinds('arbiter', o, rs, 510)).not.toContain('dispute')
  })

  it('can be settled by anyone, but only once the window is over', () => {
    for (const role of ['buyer', 'supplier', 'receiver', 'arbiter'] as const) {
      expect(kinds(role, o, rs, 559)).not.toContain('settle')
      expect(kinds(role, o, rs, 560)).toContain('settle')
    }
  })
})

describe('a disputed count', () => {
  const o = order({ openReceipts: 1 })
  const rs = [receipt({ state: 'Disputed', disputedAt: 520 })]

  it('is for the arbiter to decide until their time ends', () => {
    expect(kinds('arbiter', o, rs, 609)).toEqual(['rule'])
    expect(kinds('arbiter', o, rs, 610)).not.toContain('rule')
  })

  it('can be settled by anyone once the arbiter has run out of time', () => {
    expect(kinds('buyer', o, rs, 609)).not.toContain('settle')
    expect(kinds('buyer', o, rs, 610)).toContain('settle')
  })
})

describe('a delivery the supplier claims', () => {
  const o = order({ openReceipts: 1, lines: [{ claimOpen: true }] })
  const rs = [receipt({ state: 'Claimed' })]

  it('can be claimed up to one dispute window after the deadline', () => {
    expect(kinds('supplier', order(), [], DEADLINE + WINDOW)).toContain('claim')
    expect(kinds('supplier', order(), [], DEADLINE + WINDOW + 1)).not.toContain('claim')
  })

  it('cannot be claimed twice on the same line', () => {
    expect(kinds('supplier', o, rs, 510)).not.toContain('claim')
  })

  it('is answered by the store keeper first, then decided by the arbiter', () => {
    expect(kinds('receiver', o, rs, 559)).toContain('answer')
    expect(kinds('arbiter', o, rs, 559)).not.toContain('rule')
    expect(kinds('receiver', o, rs, 560)).not.toContain('answer')
    expect(kinds('arbiter', o, rs, 560)).toContain('rule')
    expect(kinds('arbiter', o, rs, 649)).toContain('rule')
    expect(kinds('arbiter', o, rs, 650)).not.toContain('rule')
  })

  it('can be settled, for nothing, only after both of them have run out of time', () => {
    expect(kinds('buyer', o, rs, 649)).not.toContain('settle')
    expect(kinds('buyer', o, rs, 650)).toContain('settle')
  })
})

describe('the money at the end', () => {
  it('lets the supplier collect whenever something is waiting, even on a closed order', () => {
    expect(kinds('supplier', order({ status: 'Closed', unpaid: 5n }), [], 9999)).toEqual(['collect'])
    expect(kinds('supplier', order({ status: 'Closed' }), [], 9999)).toEqual([])
    expect(kinds('buyer', order({ status: 'Closed', unpaid: 5n }), [], 9999)).toEqual([])
  })

  it('lets the buyer take back the rest only after the deadline and the claim window', () => {
    expect(kinds('buyer', order(), [], DEADLINE + WINDOW)).not.toContain('reclaim')
    expect(kinds('buyer', order(), [], DEADLINE + WINDOW + 1)).toContain('reclaim')
  })

  it('does not let the buyer take anything back while a count is open', () => {
    const o = order({ openReceipts: 1 })
    expect(kinds('buyer', o, [receipt()], DEADLINE + WINDOW + 1)).not.toContain('reclaim')
  })
})

describe('the next step shown to a visitor', () => {
  it('walks through the usual order', () => {
    expect(nextStep(order({ status: 'Funded' }), [], 100)?.role).toBe('supplier')
    expect(nextStep(order(), [], 100)?.role).toBe('receiver')
    expect(nextStep(order({ openReceipts: 1 }), [receipt()], 510)?.waitUntil).toBe(560)
    expect(nextStep(order({ openReceipts: 1 }), [receipt()], 560)?.text).toMatch(/settle/i)
    expect(nextStep(order({ unpaid: 5n }), [], 600)?.role).toBe('supplier')
  })

  it('points at the arbiter when a count is disputed', () => {
    const rs = [receipt({ state: 'Disputed', disputedAt: 520 })]
    expect(nextStep(order({ openReceipts: 1 }), rs, 530)?.role).toBe('arbiter')
  })

  it('points at the store keeper when a delivery is claimed', () => {
    const o = order({ openReceipts: 1, lines: [{ claimOpen: true }] })
    expect(nextStep(o, [receipt({ state: 'Claimed' })], 510)?.role).toBe('receiver')
  })

  it('sends the buyer to take back the rest at the end', () => {
    expect(nextStep(order(), [], DEADLINE + WINDOW + 1)?.role).toBe('buyer')
  })

  it('does not say the goods are on their way once some have arrived and been paid for', () => {
    const settled = [receipt({ state: 'Settled', qtyFinal: 92_000n })]
    const step = nextStep(order(), settled, 700)
    expect(step?.text).not.toMatch(/on their way/)
    expect(step?.text).toMatch(/has been paid for what arrived/)
    expect(nextStep(order(), settled, 700, '800 TUSDC')?.text).toMatch(/take back 800 TUSDC in$/)
    expect(step?.role).toBe('buyer')
    expect(step?.waitUntil).toBe(DEADLINE + WINDOW + 1)
  })

  it('still says they are on their way if the only thing settled counted for nothing', () => {
    const lapsed = [receipt({ state: 'Settled', qtyFinal: 0n })]
    expect(nextStep(order(), lapsed, 700)?.text).toMatch(/on their way/)
  })

  it('says why all the money is coming back when the time ran out before anything was counted', () => {
    const step = nextStep(order(), [], DEADLINE + WINDOW + 1)
    expect(step?.text).toMatch(/ran out before any goods were counted/)
  })

  it('names the money the buyer can take back once the time is over', () => {
    const settled = [receipt({ state: 'Settled', qtyFinal: 92_000n })]
    expect(nextStep(order(), settled, DEADLINE + WINDOW + 1, '800 TUSDC')?.text).toMatch(/can now take back 800 TUSDC/)
  })

  it('has nothing to say once everything is done', () => {
    expect(nextStep(order({ status: 'Closed' }), [], 9999)).toBeNull()
    expect(nextStep(order({ status: 'Cancelled' }), [], 9999)).toBeNull()
  })
})
