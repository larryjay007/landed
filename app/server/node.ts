/** Node's request and response, for the hosting and for running the clerk on your own machine. */
import { Buffer } from 'buffer'
import { handle } from './main'

/** The parts of Node's request and response used here. */
interface Incoming extends AsyncIterable<Uint8Array> {
  method?: string
  url?: string
  headers: Record<string, string | string[] | undefined>
  socket: { remoteAddress?: string }
}
interface Outgoing {
  writeHead: (status: number, headers: Record<string, string>) => unknown
  end: (body: string) => unknown
}

export default async function serve(req: Incoming, res: Outgoing): Promise<void> {
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    // Read no more than the handler would accept; it answers "too long".
    if (size > 10_000) break
    chunks.push(chunk)
  }
  const body = Buffer.concat(chunks).toString('utf8')
  const headers = new Headers()
  for (const [name, value] of Object.entries(req.headers)) if (typeof value === 'string') headers.set(name, value)
  const visitor = headers.get('x-real-ip') ?? req.socket.remoteAddress ?? ''
  const response = await handle(
    new Request(new URL(req.url ?? '/', 'http://clerk'), { method: req.method, headers, body: req.method === 'POST' ? body : undefined }),
    visitor,
  )
  res.writeHead(response.status, Object.fromEntries(response.headers))
  res.end(await response.text())
}
