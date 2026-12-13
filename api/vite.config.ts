import { cloudflare } from '@cloudflare/vite-plugin'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [cloudflare()],
  server: {
    // Vite trae su propio CORS, que solo acepta localhost, y responde antes que
    // la API. Se apaga para que decida la API (ORIGENES_PERMITIDOS en
    // cloudflare.config.ts), igual que en producción.
    cors: false,
  },
  build: {
    minify: true
  }
})
