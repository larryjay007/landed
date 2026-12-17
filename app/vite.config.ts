import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // Relative paths, so the built app works from any folder, including GitHub Pages.
  base: './',
  plugins: [react()],
  define: { global: 'globalThis' },
  server: {
    // The app reads contract addresses and the recorded scenarios from ../deployments.
    fs: { allow: ['..'] },
  },
})
