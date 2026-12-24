/** Runs the built clerk on your own machine: `npm run clerk`. */
import { createServer } from 'node:http'
import serve from '../dist-clerk/index.mjs'

const port = Number(process.env.PORT ?? 8787)
createServer((req, res) => {
  serve(req, res).catch((error) => {
    console.error(error)
    res.writeHead(500).end()
  })
}).listen(port, '127.0.0.1', () => console.log(`the clerk is on http://127.0.0.1:${port}`))
