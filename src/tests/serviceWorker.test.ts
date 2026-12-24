/// <reference types="node" />
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { generarServiceWorker } from '../../scripts/serviceWorker';

const ALCANCE = 'https://ejemplo.test/Espiralia/';
const sha = (texto: string) => `sha256-${createHash('sha256').update(texto).digest('base64')}`;

let dist: string;
const escribir = (archivos: Record<string, string>) => {
  for (const [ruta, texto] of Object.entries(archivos)) {
    const destino = path.join(dist, ruta);
    mkdirSync(path.dirname(destino), { recursive: true });
    writeFileSync(destino, texto);
  }
};

beforeEach(() => {
  dist = mkdtempSync(path.join(tmpdir(), 'espiralia-sw-'));
  escribir({ 'index.html': 'portada v1', 'theme-init.js': 'tema', 'assets/app-aaa.js': 'app v1', 'assets/fuente-bbb.woff2': 'fuente' });
});
afterEach(() => rmSync(dist, { recursive: true, force: true }));

/** CacheStorage en memoria: guarda el texto por URL y conserva el orden de creación, como el navegador. */
class Caches {
  todas = new Map<string, Map<string, Response>>();
  keys = () => Promise.resolve([...this.todas.keys()]);
  delete = (nombre: string) => Promise.resolve(this.todas.delete(nombre));
  open = (nombre: string) => {
    const cache = this.todas.get(nombre) ?? new Map<string, Response>();
    this.todas.set(nombre, cache);
    return Promise.resolve({
      match: (url: string | { url: string }) => Promise.resolve(cache.get(typeof url === 'string' ? url : url.url)?.clone()),
      put: (url: string, respuesta: Response) => Promise.resolve(cache.set(url, respuesta)),
    });
  };
  match = async (url: string | { url: string }) => {
    for (const nombre of this.todas.keys()) {
      const hallada = await (await this.open(nombre)).match(url);
      if (hallada) return hallada;
    }
    return undefined;
  };
}

interface Peticion { url: string; method: string; mode: string }

/** Ejecuta un sw.js generado contra un servidor y unas cachés de mentira. */
const arrancar = (codigo: string, caches: Caches, servidor: Record<string, string> | null) => {
  const oyentes = new Map<string, (evento: unknown) => void>();
  const descargas: string[] = [];
  const llamadas: string[] = [];
  const pedir = (peticion: string | Peticion, opciones?: { integrity?: string }) => {
    const url = typeof peticion === 'string' ? peticion : peticion.url;
    descargas.push(url);
    const texto = servidor?.[url.replace(ALCANCE, '')];
    if (!servidor || (opciones?.integrity && texto !== undefined && opciones.integrity !== sha(texto))) return Promise.reject(new TypeError('Failed to fetch'));
    return Promise.resolve(new Response(texto ?? '', { status: texto === undefined ? 404 : 200 }));
  };
  const anotar = (nombre: string) => () => Promise.resolve(llamadas.push(nombre));
  const self = {
    registration: { scope: ALCANCE, unregister: anotar('unregister') },
    clients: { claim: anotar('claim') },
    skipWaiting: anotar('skipWaiting'),
    addEventListener: (tipo: string, oyente: (evento: unknown) => void) => oyentes.set(tipo, oyente),
  };
  // eslint-disable-next-line sonarjs/code-eval -- Ejecuta el sw.js generado en un contexto aislado bajo prueba unitaria.
  vm.runInNewContext(codigo, { self, caches, fetch: pedir, URL, Response, Date, Number, Error, Promise });
  const ciclo = async (tipo: 'install' | 'activate') => {
    let trabajo: unknown;
    oyentes.get(tipo)?.({ waitUntil: (t: unknown) => { trabajo = t; } });
    await trabajo;
  };
  return {
    descargas,
    llamadas,
    instalar: () => ciclo('install'),
    activar: () => ciclo('activate'),
    mensaje: (data: unknown) => oyentes.get('message')?.({ data }),
    /** `null` si el service worker deja pasar la petición. */
    pedir: async (url: string, extra: Partial<Peticion> = {}): Promise<Response | null> => {
      let respuesta: unknown = null;
      oyentes.get('fetch')?.({ request: { url, method: 'GET', mode: 'cors', ...extra }, respondWith: (r: unknown) => { respuesta = r; } });
      return (await respuesta) as Response | null;
    },
  };
};

const V1 = { 'index.html': 'portada v1', 'theme-init.js': 'tema', 'assets/app-aaa.js': 'app v1', 'assets/fuente-bbb.woff2': 'fuente' };
const guardadas = (caches: Caches) => [...caches.todas.keys()];
const nombreDe = (codigo: string) => /espiralia-[0-9a-f]{12}/.exec(codigo)?.[0];
/** Publica otra versión en `dist` y devuelve su sw.js y lo que serviría el sitio. */
const publicar = (n: number) => {
  rmSync(path.join(dist, 'assets'), { recursive: true });
  const sitio = { 'index.html': `portada v${n}`, 'theme-init.js': 'tema', [`assets/app-v${n}.js`]: `app v${n}`, 'assets/fuente-bbb.woff2': 'fuente' };
  escribir(sitio);
  return { codigo: generarServiceWorker(dist, 'activo'), sitio };
};

describe('generación de sw.js', () => {
  it('lista los archivos del build con rutas relativas y deja fuera los que la app no usa', () => {
    escribir({ 'og-image.png': 'x', '404.html': 'x', 'robots.txt': 'x', 'sitemap.xml': 'x', 'icon-512.png': 'x', 'sw.js': 'viejo' });
    const codigo = generarServiceWorker(dist, 'activo');
    for (const ruta of Object.keys(V1)) expect(codigo).toContain(`"${ruta}"`);
    expect(codigo).not.toMatch(/"(?:og-image\.png|404\.html|robots\.txt|sitemap\.xml|icon-512\.png|sw\.js)"/);
  });

  it('la versión cambia solo si cambia el contenido', () => {
    const antes = nombreDe(generarServiceWorker(dist, 'activo'));
    expect(antes).toBeDefined();
    expect(nombreDe(generarServiceWorker(dist, 'activo'))).toBe(antes);
    escribir({ 'theme-init.js': 'otro tema' });
    expect(nombreDe(generarServiceWorker(dist, 'activo'))).not.toBe(antes);
  });
});

describe('sw.js activo', () => {
  const instalado = async () => {
    const caches = new Caches();
    const sw = arrancar(generarServiceWorker(dist, 'activo'), caches, V1);
    await sw.instalar();
    await sw.activar();
    return { caches, sw };
  };

  // Técnica: partición de equivalencia (formas de escribir la dirección).
  it.each(['', '?origen=pwa', 'index.html', 'index.html?x=1'])('la navegación a «%s» entrega la portada guardada', async resto => {
    const { sw } = await instalado();
    const respuesta = await sw.pedir(ALCANCE + resto, { mode: 'navigate' });
    expect(await respuesta?.text()).toBe('portada v1');
  });

  // La portada usa rutas relativas: servida en /agenda/ buscaría /agenda/assets. Se redirige igual que en 404.html.
  it.each([
    ['agenda', '#/agenda'],
    ['agenda/', '#/agenda'],
    ['agenda/?x=1', '#/agenda'],
    ['uno/dos/', '#/uno/dos'],
    ['index.html/', ''],
  ])('la navegación a «%s» lleva a la portada con su vista', async (resto, destino) => {
    const { sw } = await instalado();
    const respuesta = await sw.pedir(ALCANCE + resto, { mode: 'navigate' });
    expect(respuesta?.status).toBe(302);
    expect(respuesta?.headers.get('location')).toBe(ALCANCE + destino);
  });

  it('no toca otros orígenes, otros proyectos del mismo origen ni peticiones que no sean GET', async () => {
    const { sw } = await instalado();
    expect(await sw.pedir('https://otro.test/Espiralia/a.js')).toBeNull();
    expect(await sw.pedir('https://ejemplo.test/otro-proyecto/', { mode: 'navigate' })).toBeNull();
    expect(await sw.pedir(`${ALCANCE}assets/app-aaa.js`, { method: 'POST' })).toBeNull();
  });

  it('entrega lo guardado sin pedirlo a la red y no guarda nada que no esté en la lista', async () => {
    const { caches, sw } = await instalado();
    const antes = sw.descargas.length;
    expect(await (await sw.pedir(`${ALCANCE}assets/app-aaa.js`))?.text()).toBe('app v1');
    expect(sw.descargas).toHaveLength(antes);
    await sw.pedir(`${ALCANCE}og-image.png`);
    const urls = [...caches.todas.values()].flatMap(c => [...c.keys()]);
    expect(urls).not.toContain(`${ALCANCE}og-image.png`);
  });

  it('si el servidor aún entrega una portada anterior, no se instala', async () => {
    const { codigo, sitio } = publicar(2);
    const sw = arrancar(codigo, new Caches(), { ...sitio, 'index.html': 'portada v1' });
    await expect(sw.instalar()).rejects.toThrow('Failed to fetch');
  });

  it('una versión nueva espera la orden, descarga solo lo que cambió y conserva la anterior', async () => {
    const { caches } = await instalado();
    const { codigo, sitio } = publicar(2);
    const v2 = arrancar(codigo, caches, sitio);
    await v2.instalar();
    expect(v2.llamadas).toEqual([]);
    expect(v2.descargas).not.toContain(`${ALCANCE}assets/fuente-bbb.woff2`);
    v2.mensaje('otra cosa');
    expect(v2.llamadas).toEqual([]);
    v2.mensaje('activar');
    expect(v2.llamadas).toEqual(['skipWaiting']);
    await v2.activar();
    expect(await (await v2.pedir(ALCANCE, { mode: 'navigate' }))?.text()).toBe('portada v2');
    // Otra pestaña abierta con la versión 1 aún puede cargar sus vistas.
    expect(await (await v2.pedir(`${ALCANCE}assets/app-aaa.js`))?.text()).toBe('app v1');
  });

  it('al limpiar conserva la versión que estaba en uso, no una que nunca se activó, ni toca otras cachés', async () => {
    const { caches } = await instalado();
    const [v1] = guardadas(caches);
    await caches.open('otro-proyecto');
    const segunda = publicar(2);
    await arrancar(segunda.codigo, caches, segunda.sitio).instalar();
    const tercera = publicar(3);
    const v3 = arrancar(tercera.codigo, caches, tercera.sitio);
    await v3.instalar();
    await v3.activar();
    expect(guardadas(caches)).toEqual([v1, 'otro-proyecto', nombreDe(tercera.codigo)]);
    const cuarta = publicar(4);
    const v4 = arrancar(cuarta.codigo, caches, cuarta.sitio);
    await v4.instalar();
    await v4.activar();
    expect(guardadas(caches)).toEqual(['otro-proyecto', nombreDe(tercera.codigo), nombreDe(cuarta.codigo)]);
  });
});

describe('sw.js retirado', () => {
  it('se activa solo, borra sus cachés, conserva las ajenas y se da de baja sin responder peticiones', async () => {
    const caches = new Caches();
    await arrancar(generarServiceWorker(dist, 'activo'), caches, V1).instalar();
    await caches.open('otro-proyecto');
    const sw = arrancar(generarServiceWorker(dist, 'retirado'), caches, V1);
    await sw.instalar();
    await sw.activar();
    expect(guardadas(caches)).toEqual(['otro-proyecto']);
    expect(sw.llamadas).toEqual(['skipWaiting', 'unregister']);
    expect(await sw.pedir(ALCANCE, { mode: 'navigate' })).toBeNull();
  });
});
