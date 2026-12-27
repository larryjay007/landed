/**
 * The page's side of the clerk's server. The server is optional: with no address set, or when it does
 * not answer, the question buttons still work and people press Settle and Collect themselves.
 *
 * VITE_CLERK_URL is the server's address, or `/` when the page and the server share one.
 */
import { type Understanding, readUnderstanding } from './understanding'

const address = (import.meta.env.VITE_CLERK_URL as string | undefined) ?? ''
export const clerkHasServer = address !== ''
const base = address.replace(/\/$/, '')

async function post(path: string, body: unknown, ms: number): Promise<unknown> {
  const response = await fetch(`${base}/api/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(ms),
  })
  if (!response.ok) throw new Error(`the clerk answered ${response.status}`)
  return response.json()
}

/** What a typed message means, or null when it could not be read. */
export async function understand(message: string): Promise<Understanding | null> {
  if (!clerkHasServer) return null
  try {
    return readUnderstanding(await post('understand', { message }, 20_000))
  } catch {
    return null
  }
}

/** Asks the clerk to finish what is due on an order. The page reads the order again to see what happened. */
export async function finish(order: number): Promise<void> {
  await post('finish', { order }, 60_000).catch(() => {})
}
