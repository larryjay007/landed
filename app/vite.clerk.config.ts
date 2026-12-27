import { defineConfig } from 'vite'

/** Packs the clerk's server (server/) into one file with everything it needs. `npm run clerk` runs it; server/pack.mjs lays it out for hosting. */
export default defineConfig({
  publicDir: false,
  build: {
    ssr: 'server/node.ts',
    outDir: 'dist-clerk',
    target: 'node22',
    rollupOptions: { output: { format: 'es', entryFileNames: 'index.mjs', chunkFileNames: '[name]-[hash].mjs' } },
  },
  ssr: { noExternal: true },
})
