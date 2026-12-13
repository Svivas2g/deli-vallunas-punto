import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Se publica en GitHub Pages: https://svivas2g.github.io/deli-vallunas-punto/
export default defineConfig({
  base: '/deli-vallunas-punto/',
  plugins: [react()],
  server: { port: 5180 },
  preview: { port: 4180 },
  build: { chunkSizeWarningLimit: 900 },
})
