/**
 * Lays the built app and the built clerk out the way Vercel expects a prebuilt deployment (its Build Output
 * API): the app's files in `static`, and one folder per address of the clerk, each with the same file. Run by
 * `npm run host:build`, after both are built.
 */
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'

const out = new URL('../.vercel/output/', import.meta.url)
rmSync(out, { recursive: true, force: true })
for (const address of ['understand', 'finish', 'sweep']) {
  const folder = new URL(`functions/api/${address}.func/`, out)
  mkdirSync(folder, { recursive: true })
  cpSync(new URL('../dist-clerk/', import.meta.url), folder, { recursive: true })
  writeFileSync(
    new URL('.vc-config.json', folder),
    JSON.stringify({ runtime: 'nodejs24.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, maxDuration: 120 }),
  )
}
cpSync(new URL('../dist/', import.meta.url), new URL('static/', out), { recursive: true })
writeFileSync(new URL('config.json', out), JSON.stringify({ version: 3 }))
