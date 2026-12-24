/// <reference types="node" />
import { readFileSync } from 'node:fs';
import type { BrowserContext, Page } from '@playwright/test';
import { TITULOS, VISTAS, type Vista, abrirVista, expect, test as base } from './base';
import { abrirSitio } from './servidor';

type Sitio = Awaited<ReturnType<typeof abrirSitio>>;

/** Cada prueba usa su propio sitio: el service worker y sus cachés no se comparten. */
const test = base.extend<{ sitio: Sitio }>({
  // oxlint-disable-next-line no-empty-pattern -- Playwright exige un patrón de objeto aunque la fixture no use ninguna otra.
  sitio: async ({}, usar, info) => {
    const sitio = await abrirSitio(info.outputPath());
    await usar(sitio);
    await sitio.cerrar();
  },
  baseURL: async ({ sitio }, usar) => { await usar(sitio.url); },
});
// La traza guarda copia de toda la app en cada prueba y triplica su duración; queda la captura del fallo.
test.use({ serviceWorkers: 'allow', trace: 'off' });

const enVista = async (page: Page, vista: Vista) => {
  await expect(page).toHaveTitle(`${TITULOS[vista]} · Espiralia`);
  await expect(page.locator('#main-content').getByRole('heading').first()).toBeVisible();
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await expect(page.getByText('Algo salió mal')).toHaveCount(0);
};
const irA = async (page: Page, vista: Vista) => {
  await page.evaluate(v => { location.hash = `#/${v}`; }, vista);
  await enVista(page, vista);
};
/** Primera visita: abre la vista y espera a que la app quede guardada. */
const visitar = async (page: Page, vista: Vista = 'dashboard') => {
  await abrirVista(page, vista, { ancho: 1440 });
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
};
const cachesPropias = (page: Page) => page.evaluate(() => caches.keys());
const aviso = (page: Page) => page.getByText('Hay una versión nueva de Espiralia.');
const buscarVersion = (page: Page) => page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())?.update(); });
const escribirBorrador = async (page: Page, texto: string) => {
  await page.getByRole('button', { name: /editar pliego/i }).click();
  await page.getByLabel(/editar contenido del pliego/i).fill(texto);
};
const borrador = (page: Page) => page.getByLabel(/editar contenido del pliego/i);

/** `setOffline` no corta la revisión de sw.js que hace el navegador: sin servidor no queda nada a lo que llegar. */
const cortarRed = async (context: BrowserContext, sitio: Sitio) => {
  await context.setOffline(true);
  await sitio.cerrar();
};

test('sin red: abre las vistas que no se habían visitado', async ({ page, context, sitio }) => {
  await visitar(page);
  await cortarRed(context, sitio);
  for (const vista of VISTAS) await irA(page, vista);
});

test('sin red: recarga cada vista', async ({ page, context, sitio }) => {
  await visitar(page);
  await cortarRed(context, sitio);
  for (const vista of VISTAS) {
    await irA(page, vista);
    await page.reload();
    await enVista(page, vista);
  }
});

// Técnica: partición de equivalencia (formas de escribir la dirección).
for (const [direccion, vista] of [
  ['?origen=pwa#/notes', 'notes'],
  ['index.html?x=1#/todo', 'todo'],
  ['agenda', 'agenda'],
  ['planner/', 'planner'],
  ['folders/?x=1', 'folders'],
] as const) {
  test(`sin red: abrir «${direccion}» llega a ${TITULOS[vista]}`, async ({ page, context, sitio }) => {
    await visitar(page);
    await cortarRed(context, sitio);
    await page.goto(`./${direccion}`);
    await enVista(page, vista);
  });
}

test('sin red: una tarea nueva se guarda y sigue tras recargar', async ({ page, context, sitio }) => {
  await visitar(page);
  await cortarRed(context, sitio);
  await irA(page, 'todo');
  await page.getByPlaceholder(/¿qué tienes pendiente\?/i).fill('Tarea sin red');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Tarea sin red').first()).toBeVisible();
  await page.reload();
  await enVista(page, 'todo');
  await expect(page.getByText('Tarea sin red').first()).toBeVisible();
});

test('la caché solo tiene los archivos del build', async ({ page, sitio }) => {
  await visitar(page);
  for (const vista of VISTAS) await irA(page, vista);
  const lista = JSON.parse(/const LISTA = (.*);/.exec(readFileSync('dist/sw.js', 'utf8'))?.[1] ?? '[]') as string[][];
  const guardadas = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const nombre of await caches.keys()) for (const peticion of await (await caches.open(nombre)).keys()) urls.push(peticion.url);
    return urls;
  });
  expect(lista.length).toBeGreaterThan(50);
  const esperadas = [...lista.map(([ruta]) => sitio.url + ruta), `${sitio.url}activada`];
  expect(new Set(guardadas)).toEqual(new Set(esperadas));
  expect(guardadas).toHaveLength(esperadas.length);
});

test('versión nueva: avisa, conserva el borrador y solo recarga la pestaña que confirma', async ({ page, context, sitio }) => {
  await visitar(page, 'notes');
  await escribirBorrador(page, 'Borrador de la primera');
  const otra = await context.newPage();
  await otra.goto('./#/notes');
  await enVista(otra, 'notes');
  await escribirBorrador(otra, 'Borrador de la segunda');

  sitio.publicarVersion2();
  await buscarVersion(page);
  await expect(aviso(page)).toBeVisible();
  await expect(aviso(otra)).toBeVisible();
  await expect(borrador(page)).toHaveValue('Borrador de la primera');

  await page.getByRole('button', { name: 'Actualizar' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar' }).click();
  await expect(borrador(page)).toHaveValue('Borrador de la primera');

  await page.getByRole('button', { name: 'Actualizar' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Actualizar' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-version', '2');
  await expect(aviso(page)).toHaveCount(0);

  // La otra pestaña sigue en la versión 1, con su borrador, y aún puede abrir una vista que el sitio ya no tiene.
  await expect(otra.locator('html')).not.toHaveAttribute('data-version');
  await expect(borrador(otra)).toHaveValue('Borrador de la segunda');
  await irA(otra, 'planner');
  await irA(otra, 'notes');
  await expect(borrador(otra)).toHaveValue('Borrador de la segunda');
});

test('«Más tarde» oculta el aviso toda la sesión; al cerrar y volver ya está la versión nueva', async ({ page, context, sitio }) => {
  await visitar(page);
  sitio.publicarVersion2();
  await buscarVersion(page);
  await page.getByRole('button', { name: 'Más tarde' }).click();
  await expect(aviso(page)).toHaveCount(0);
  await page.reload();
  await enVista(page, 'dashboard');
  await expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting))).toBe(true);
  await expect(aviso(page)).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-version');

  await page.close();
  await expect.poll(async () => {
    const nueva = await context.newPage();
    await nueva.goto('./#/inicio');
    const version = await nueva.locator('html').getAttribute('data-version');
    await nueva.close();
    return version;
  }).toBe('2');
});

test('retirada: borra lo propio, conserva los datos y no toca otras cachés', async ({ page, sitio }) => {
  await visitar(page);
  await page.evaluate(() => caches.open('otro-proyecto'));
  sitio.publicarRetirada();
  await page.reload();
  // Chrome decide cuándo revisa sw.js después de cargar: tarda unos 3 s, y más con el equipo ocupado.
  await expect.poll(() => cachesPropias(page), { timeout: 20_000 }).toEqual(['otro-proyecto']);

  await page.reload();
  await enVista(page, 'dashboard');
  await expect.poll(() => page.evaluate(async () => Boolean(await navigator.serviceWorker.getRegistration())), { timeout: 20_000 }).toBe(false);
  expect(await cachesPropias(page)).toEqual(['otro-proyecto']);
  await expect(page.getByText('Revisar contrato').first()).toBeVisible();
});

test.describe('sin service worker', () => {
  test.use({ serviceWorkers: 'block', erroresEsperados: /ERR_FAILED|Failed to fetch dynamically imported module/ });

  test('un archivo caído deja usar las demás vistas y conserva el borrador', async ({ page }) => {
    await page.route(/AgendaView-.*\.js$/, ruta => ruta.abort());
    await abrirVista(page, 'notes', { ancho: 1440 });
    await escribirBorrador(page, 'Borrador a salvo');

    await page.evaluate(() => { location.hash = '#/agenda'; });
    await expect(page.getByRole('alert')).toContainText('Puedes abrir otra vista');
    await page.getByRole('button', { name: 'Dashboard' }).click();
    await enVista(page, 'dashboard');
    await irA(page, 'notes');
    await expect(borrador(page)).toHaveValue('Borrador a salvo');
  });
});
