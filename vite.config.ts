import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Base path dinamico per GitHub Pages:
// - VITE_BASE (es. "/") ha la precedenza
// - in GitHub Actions usa "/<nome-repo>/"
// - in locale usa "/"
function resolveBase(): string {
  if (process.env.VITE_BASE) return process.env.VITE_BASE
  const repo = process.env.GITHUB_REPOSITORY?.split('/')[1]
  if (process.env.GITHUB_ACTIONS && repo) {
    return repo.endsWith('.github.io') ? '/' : `/${repo}/`
  }
  return '/'
}

const base = resolveBase()

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt', // niente aggiornamento silenzioso: lo propone <UpdatePrompt> e lo fa l'utente
      includeAssets: ['icons/*.png', 'brand/*.webp'],
      manifest: {
        name: 'Fantavvolo',
        short_name: 'Fantavvolo',
        description: 'Il fantacalcio della tua squadra di pallavolo, sincronizzato su Google Drive.',
        theme_color: '#f9f9ff',
        background_color: '#f9f9ff',
        display: 'standalone',
        orientation: 'portrait',
        lang: 'it',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globIgnores: ['**/node_modules/**/*', 'email/**'], // immagini delle email d'invito: all'app non servono
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webp,woff2}'],
        navigateFallback: `${base}index.html`,
        navigateFallbackDenylist: [/(privacy|info|termini)\.html$/],
        importScripts: ['push-sw.js'],
      },
    }),
  ],
})
