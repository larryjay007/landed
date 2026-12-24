/** The clerk's three addresses, apart from the hosting: a request in, a response out. */
import { MAX_MESSAGE, type Understanding } from '../src/clerk/understanding'
import type { Finished } from './finish'

export interface Clerk {
  understand: (message: string) => Promise<Understanding | null>
  finish: (order: number) => Promise<Finished>
  orderCount: () => Promise<number>
}

/** Requests one visitor may make in a minute. Kept in memory, so it is a brake, not a wall. */
const PER_MINUTE = { understand: 12, finish: 12, sweep: 2 }
/** How many of the newest orders a sweep looks at. */
const SWEEP = 15
const MAX_BODY = 2000

const allowed = (origin: string) => origin === 'https://larryjay007.github.io' || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)

export function makeHandler(clerk: Clerk, now: () => number = Date.now) {
  const seen = new Map<string, number[]>()

  function tooMany(visitor: string, path: keyof typeof PER_MINUTE): boolean {
    const key = `${path} ${visitor}`
    const recent = (seen.get(key) ?? []).filter((at) => at > now() - 60_000)
    if (seen.size > 5000) seen.clear()
    seen.set(key, [...recent, now()])
    return recent.length >= PER_MINUTE[path]
  }

  return async function handle(request: Request, visitor: string): Promise<Response> {
    const origin = request.headers.get('origin') ?? ''
    const headers: Record<string, string> = { 'cache-control': 'no-store', vary: 'origin' }
    if (allowed(origin)) {
      headers['access-control-allow-origin'] = origin
      headers['access-control-allow-headers'] = 'content-type'
      headers['access-control-allow-methods'] = 'POST'
    }
    const say = (status: number, body: unknown) => Response.json(body, { status, headers })

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    const path = new URL(request.url).pathname.replace(/^\/api\//, '')
    if (path !== 'understand' && path !== 'finish' && path !== 'sweep') return say(404, { error: 'not found' })
    if (request.method !== 'POST') return say(405, { error: 'use POST' })
    if (tooMany(visitor, path)) return say(429, { error: 'too many requests, wait a minute' })

    try {
      if (path === 'sweep') {
        const count = await clerk.orderCount()
        const ids = Array.from({ length: Math.min(count, SWEEP) }, (_, i) => count - i)
        const finished: ({ order: number } & Finished)[] = []
        // One at a time: they are all signed by the same account.
        for (const order of ids) {
          const done = await clerk.finish(order).catch(() => null)
          if (done && (done.settled.length > 0 || done.paid)) finished.push({ order, ...done })
        }
        return say(200, { looked: ids.length, finished })
      }

      const text = await request.text()
      if (text.length > MAX_BODY) return say(413, { error: 'too long' })
      let body: Record<string, unknown>
      try {
        body = JSON.parse(text) as Record<string, unknown>
      } catch {
        return say(400, { error: 'send JSON' })
      }
      if (path === 'understand') {
        const message = typeof body?.message === 'string' ? body.message.trim() : ''
        if (!message || message.length > MAX_MESSAGE) return say(400, { error: `send a message of 1 to ${MAX_MESSAGE} characters` })
        const read = await clerk.understand(message)
        return read ? say(200, read) : say(503, { error: 'could not read it now' })
      }
      const order = body?.order
      if (typeof order !== 'number' || !Number.isSafeInteger(order) || order < 1) return say(400, { error: 'send an order number' })
      return say(200, await clerk.finish(order))
    } catch {
      // The reason may hold details of the network or the account, so it is not sent out.
      return say(502, { error: 'Stellar did not answer' })
    }
  }
}
