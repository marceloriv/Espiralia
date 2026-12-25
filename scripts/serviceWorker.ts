import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { Plugin } from 'vite'

export type EstadoServiceWorker = 'activo' | 'retirado'

/** Archivos del sitio que la app no necesita para funcionar sin red. */
const FUERA = new Set(['404.html', 'icon-512.png', 'og-image.png', 'robots.txt', 'sitemap.xml', 'sw.js'])

const plantilla = (estado: EstadoServiceWorker) => readFileSync(`src/sw/${estado}.js`, 'utf8')

/** Código de `sw.js` para el build que hay en `dist`. */
export const generarServiceWorker = (dist: string, estado: EstadoServiceWorker): string => {
  const codigo = plantilla(estado)
  if (estado === 'retirado') return codigo

  const version = createHash('sha256').update(codigo)
  const lista = readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter(entrada => entrada.isFile())
    .map(entrada => path.relative(dist, path.join(entrada.parentPath, entrada.name)).replaceAll('\\', '/'))
    .filter(ruta => !FUERA.has(ruta))
    .sort((a, b) => (a < b ? -1 : 1))
    .map(ruta => {
      const contenido = readFileSync(path.join(dist, ruta))
      version.update(ruta).update(contenido)
      // Vite pone el hash en el nombre de lo que hay en assets/; el resto necesita comprobar su contenido.
      return ruta.startsWith('assets/') ? [ruta] : [ruta, `sha256-${createHash('sha256').update(contenido).digest('base64')}`]
    })
  return `const VERSION = 'espiralia-${version.digest('hex').slice(0, 12)}';\nconst LISTA = ${JSON.stringify(lista)};\n${codigo}`
}

/** Escribe `sw.js` al terminar el build. En desarrollo entrega el retirado: limpia el que haya dejado `vite preview`. */
export const serviceWorker = (estado: EstadoServiceWorker): Plugin => ({
  name: 'service-worker',
  config: (_, { command }) => ({ define: { __SW_ACTIVO__: JSON.stringify(command === 'build' && estado === 'activo') } }),
  configureServer(server) {
    server.middlewares.use('/sw.js', (_, respuesta) => {
      respuesta.setHeader('Content-Type', 'text/javascript')
      respuesta.end(plantilla('retirado'))
    })
  },
  writeBundle({ dir = 'dist' }) {
    writeFileSync(path.join(dir, 'sw.js'), generarServiceWorker(dir, estado))
  },
})
