import { defineConfig } from '@playwright/test'

const enCi = Boolean(process.env.CI)
const url = 'http://localhost:4173'

// Pruebas en Chrome real sobre `dist`: hay que correr antes `pnpm build`.
export default defineConfig({
  testDir: 'src/tests/e2e',
  // Vitest solo recoge *.test y *.spec: con *.e2e cada herramienta ve únicamente lo suyo.
  testMatch: '**/*.e2e.ts',
  fullyParallel: true,
  forbidOnly: enCi,
  // Sin reintentos: una prueba intermitente tiene que verse en rojo (AGENTS.md §7).
  retries: 0,
  reporter: enCi ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: url,
    // El Chrome instalado en el equipo o en el runner; no se descarga ningún navegador.
    channel: 'chrome',
    locale: 'es-CL',
    timezoneId: 'America/Santiago',
    contextOptions: { reducedMotion: 'reduce' },
    // Solo sin-conexion.e2e.ts prueba el service worker; en las demás descargaría toda la app en cada prueba.
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'pnpm preview --port 4173 --strictPort',
    url,
    reuseExistingServer: !enCi,
  },
})
