import { defineConfig, type Plugin } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { serviceWorker, type EstadoServiceWorker } from './scripts/serviceWorker.ts'

// Emergencia: con 'retirado', el siguiente deploy borra el service worker y sus cachés de cada navegador (AGENTS.md §13).
const SERVICE_WORKER: EstadoServiceWorker = 'activo'

// En desarrollo el CSP de index.html se quita: el preámbulo de React Refresh es un script en línea y lo bloquearía.
const sinCspEnDesarrollo = (): Plugin => ({
  name: 'sin-csp-en-desarrollo',
  apply: 'serve',
  transformIndexHtml: html => html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\r?\n?/, ''),
})

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react({ compiler: true }), sinCspEnDesarrollo(), serviceWorker(SERVICE_WORKER)],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /[/\\]node_modules[/\\](?:react|react-dom|react-router|@remix-run[/\\]router)[/\\]/,
            },
            {
              name: 'vendor-icons',
              test: /[/\\]node_modules[/\\]lucide-react[/\\]/,
            },
            {
              name: 'vendor-toast',
              test: /[/\\]node_modules[/\\]sileo[/\\]/,
            },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/tests/setup.ts',
    // Las pruebas viven solo en src/tests (AGENTS.md §3); .agents trae scripts de skills con pruebas propias.
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    globals: true,
    testTimeout: 20000,
    coverage: {
      provider: 'v8',
      // Sonar lee coverage/lcov.info (sonar-project.properties); el reporte por defecto de Vitest no lo genera.
      reporter: ['text', 'lcov'],
      thresholds: { lines: 80, branches: 80 },
    },
  },
})
