/// <reference types="node" />
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { generarServiceWorker } from '../../../scripts/serviceWorker';

const TIPOS: Record<string, string> = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};
const BASE = '/Espiralia/';

/**
 * Sitio como el de GitHub Pages: en una subcarpeta, con `max-age=600` y una versión que se puede cambiar.
 * Playwright no intercepta la actualización de sw.js (microsoft/playwright#14711): hace falta un servidor propio.
 */
export const abrirSitio = async (carpeta: string) => {
  let raiz = path.resolve('dist');
  const servidor = createServer((peticion, respuesta) => {
    const { pathname } = new URL(peticion.url ?? '/', 'http://localhost');
    const ruta = pathname.slice(BASE.length) || 'index.html';
    const archivo = path.join(raiz, ruta);
    if (!pathname.startsWith(BASE) || !archivo.startsWith(raiz) || !existsSync(archivo)) {
      respuesta.writeHead(404).end();
      return;
    }
    respuesta.writeHead(200, { 'Content-Type': TIPOS[path.extname(ruta)] ?? 'application/octet-stream', 'Cache-Control': 'max-age=600' });
    respuesta.end(readFileSync(archivo));
  });
  await new Promise<void>(listo => { servidor.listen(0, '127.0.0.1', listo); });

  return {
    url: `http://127.0.0.1:${(servidor.address() as AddressInfo).port}${BASE}`,
    /** Publica la versión 2: otra portada y sin el archivo de Planner de la versión 1, como tras un deploy. */
    publicarVersion2: () => {
      raiz = path.join(carpeta, 'v2');
      cpSync('dist', raiz, { recursive: true, filter: origen => !/PlannerView-[^/\\]*\.js$/.test(origen) });
      const portada = path.join(raiz, 'index.html');
      writeFileSync(portada, readFileSync(portada, 'utf8').replace('<html ', '<html data-version="2" '));
      writeFileSync(path.join(raiz, 'sw.js'), generarServiceWorker(raiz, 'activo'));
    },
    publicarRetirada: () => {
      raiz = path.join(carpeta, 'retirada');
      cpSync('dist', raiz, { recursive: true });
      writeFileSync(path.join(raiz, 'sw.js'), generarServiceWorker(raiz, 'retirado'));
    },
    cerrar: () => new Promise<void>(listo => {
      servidor.closeAllConnections();
      servidor.close(() => listo());
    }),
  };
};
