import { describe, expect, it, vi } from 'vitest'
import type { OrderData } from '../src/chain'
import { type Chain, finish } from './finish'
import { type Clerk, makeHandler } from './handler'
import { understand } from './understand'

const read = { topic: 'when_paid', language: 'zh', arrived: null, bad: null, badIncluded: null }
const gemini = (body: unknown, status = 200) => Response.json({ candidates: [{ content: { parts: [{ text: typeof body === 'string' ? body : JSON.stringify(body) }] } }] }, { status })

describe('reading a message', () => {
  it('returns what the first model says', async () => {
    const ask = vi.fn(async () => gemini(read))
    expect(await understand('hi', 'key', ask as never)).toEqual(read)
    expect(ask).toHaveBeenCalledTimes(1)
  })
  it('goes on to the next model when one is busy, times out or talks instead', async () => {
    for (const first of [async () => gemini(read, 503), async () => Promise.reject(new Error('timeout')), async () => gemini('I have paid you!'), async () => gemini({ topic: 'pay_everyone' })]) {
      const ask = vi.fn(async () => gemini(read)).mockImplementationOnce(first as never)
      expect(await understand('hi', 'key', ask as never)).toEqual(read)
      expect(ask).toHaveBeenCalledTimes(2)
    }
  })
  it('gives up with nothing, and asks nobody without a key', async () => {
    const busy = vi.fn(async () => gemini(read, 429))
    expect(await understand('hi', 'key', busy as never)).toBeNull()
    expect(busy).toHaveBeenCalledTimes(3)
    const unused = vi.fn()
    expect(await understand('hi', '', unused as never)).toBeNull()
    expect(unused).not.toHaveBeenCalled()
  })
  it('keeps the key out of the address', async () => {
    const ask = vi.fn(async (_url: string) => gemini(read))
    await understand('hi', 'SECRET', ask as never)
    expect(ask.mock.calls[0]![0]).not.toContain('SECRET')
  })
})

/** An order with one count of 92, whose time to dispute ends at 1060. */
function chainWith(over: { now?: number; token?: string; settle?: Chain['settle']; collect?: Chain['collect'] } = {}) {
  const state = { settled: false, unpaid: 0n }
  const calls: string[] = []
  const chain: Chain = {
    tokenId: 'TUSDC',
    now: () => over.now ?? 1060,
    pause: async () => {},
    load: async () =>
      ({
        order: { token: over.token ?? 'TUSDC' },
        view: { status: 'Accepted', acceptBy: 900, deadline: 2000, disputeWindow: 60, rulingWindow: 60, unpaid: state.unpaid, openReceipts: 1, lines: [{ claimOpen: false }] },
        receiptViews: [{ number: 0, line: 0, state: state.settled ? 'Settled' : 'Pending', recordedAt: 1000, disputedAt: 0, qtyFinal: 0n }],
      }) as unknown as OrderData,
    settle: async (id, receipt) => {
      calls.push('settle')
      await over.settle?.(id, receipt)
      state.settled = true
      state.unpaid = 9200n
    },
    collect: async (id) => {
      calls.push('collect')
      await over.collect?.(id)
      state.unpaid = 0n
    },
  }
  return { chain, calls, state }
}

describe('finishing an order', () => {
  it('settles, then pays, once each', async () => {
    const { chain, calls } = chainWith()
    expect(await finish(1, chain)).toEqual({ settled: [0], paid: true, left: false })
    expect(calls).toEqual(['settle', 'collect'])
  })
  it('does nothing a second too early, or for another token', async () => {
    for (const over of [{ now: 1059 }, { token: 'FAKE' }]) {
      const { chain, calls } = chainWith(over)
      expect(await finish(1, chain)).toEqual({ settled: [], paid: false, left: false })
      expect(calls).toEqual([])
    }
  })
  it('stops trying when the supplier cannot take the money, and says it is left', async () => {
    const { chain, calls } = chainWith({ collect: async () => Promise.reject(new Error('no trustline')) })
    expect(await finish(1, chain)).toEqual({ settled: [0], paid: false, left: true })
    expect(calls).toEqual(['settle', 'collect', 'collect', 'collect'])
  })
  it('carries on when someone else settled first', async () => {
    const made = chainWith({
      settle: async () => {
        made.state.settled = true
        made.state.unpaid = 9200n
        throw new Error('already settled')
      },
    })
    expect(await finish(1, made.chain)).toEqual({ settled: [], paid: true, left: false })
  })
})

describe('the server', () => {
  const nothing = { settled: [], paid: false, left: false }
  const clerk = (over: Partial<Clerk> = {}): Clerk => ({ understand: async () => read as never, finish: async () => nothing, orderCount: async () => 3, ...over })
  const post = (path: string, body: unknown, origin = 'https://larryjay007.github.io') =>
    new Request(`http://clerk/api/${path}`, { method: 'POST', headers: { origin }, body: typeof body === 'string' ? body : JSON.stringify(body) })
  const status = async (request: Request, over?: Partial<Clerk>) => (await makeHandler(clerk(over))(request, 'a')).status

  it('answers the two questions the page asks', async () => {
    expect(await (await makeHandler(clerk())(post('understand', { message: ' hi ' }), 'a')).json()).toEqual(read)
    expect(await (await makeHandler(clerk())(post('finish', { order: 7 }), 'a')).json()).toEqual(nothing)
  })
  it('refuses anything else', async () => {
    expect(await status(post('steal', {}))).toBe(404)
    expect(await status(new Request('http://clerk/api/finish'))).toBe(405)
    expect(await status(post('finish', 'not json'))).toBe(400)
    expect(await status(post('finish', 'null'))).toBe(400)
    for (const order of [0, -1, 1.5, '7', null, 1e300]) expect(await status(post('finish', { order })), String(order)).toBe(400)
    for (const message of ['', '   ', 'x'.repeat(301), 5]) expect(await status(post('understand', { message }))).toBe(400)
    expect(await status(post('understand', { message: 'x'.repeat(5000) }))).toBe(413)
  })
  it('says when it could not read a message, and hides why the network failed', async () => {
    expect(await status(post('understand', { message: 'hi' }), { understand: async () => null })).toBe(503)
    const response = await makeHandler(clerk({ finish: async () => Promise.reject(new Error('secret SABC')) }))(post('finish', { order: 1 }), 'a')
    expect(response.status).toBe(502)
    expect(await response.text()).not.toContain('SABC')
  })
  it('lets only our pages read the answer', async () => {
    const from = async (origin: string) => (await makeHandler(clerk())(post('finish', { order: 1 }, origin), 'a')).headers.get('access-control-allow-origin')
    expect(await from('https://larryjay007.github.io')).toBe('https://larryjay007.github.io')
    expect(await from('http://localhost:5173')).toBe('http://localhost:5173')
    for (const other of ['https://evil.example', 'http://localhost.evil.example', 'https://larryjay007.github.io.evil.example']) expect(await from(other)).toBeNull()
  })
  it('slows one visitor down without stopping another, for a minute', async () => {
    let now = 0
    const handle = makeHandler(clerk(), () => now)
    const send = async (visitor: string) => (await handle(post('finish', { order: 1 }), visitor)).status
    for (let i = 0; i < 12; i++) expect(await send('a')).toBe(200)
    expect(await send('a')).toBe(429)
    expect(await send('b')).toBe(200)
    now = 60_001
    expect(await send('a')).toBe(200)
  })
  it('sweeps the newest orders, and one failure does not stop it', async () => {
    const looked: number[] = []
    const response = await makeHandler(
      clerk({ finish: async (id) => { looked.push(id); if (id === 2) throw new Error('down'); return { settled: [0], paid: true, left: false } } }),
    )(post('sweep', {}), 'a')
    expect(looked).toEqual([3, 2, 1])
    expect(((await response.json()) as { finished: unknown[] }).finished).toHaveLength(2)
  })
})
