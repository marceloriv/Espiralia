import { test as base, expect, type Page } from '@playwright/test';

/** Jueves 24 de diciembre de 2026, 10:00 en Santiago: los datos de abajo están fechados alrededor de este día. */
const AHORA = new Date('2026-12-24T13:00:00.000Z');
const CREADO = '2026-12-20T12:00:00.000Z';

export const TITULOS = {
  dashboard: 'Dashboard',
  agenda: 'Agenda',
  planner: 'Planner',
  todo: 'To-Do',
  notes: 'Notas',
  folders: 'Carpetas',
  integrations: 'Integraciones',
} as const;
export type Vista = keyof typeof TITULOS;
export const VISTAS = Object.keys(TITULOS) as Vista[];

const P = 'p1';
const perfil = { id: P, name: 'Ana', avatar: 'A', createdAt: CREADO };
const tarea = (id: string, title: string, priority: string, dueDate: string, completed = false) => ({
  id, profileId: P, title, priority, status: completed ? 'completada' : 'pendiente', completed, dueDate, createdAt: CREADO,
});

/** Datos ficticios de un perfil sin PIN con algo que mostrar en cada vista. */
const CUADERNO: Record<string, unknown> = {
  espiralia_profiles: [perfil],
  [`espiralia_${P}_todos`]: [
    tarea('t1', 'Revisar contrato', 'alta', '2026-12-24'),
    tarea('t2', 'Llamar al banco', 'alta', '2026-12-24'),
    tarea('t3', 'Comprar semillas', 'media', '2026-12-25'),
    tarea('t4', 'Entregar informe', 'baja', '2026-12-23', true),
  ],
  [`espiralia_${P}_events`]: [
    { id: 'e1', profileId: P, title: 'Café con Eva', date: '2026-12-24', startTime: '11:00', endTime: '12:00', category: 'personal' },
    { id: 'e2', profileId: P, title: 'Clase', date: '2026-12-25', category: 'universidad' },
  ],
  [`espiralia_${P}_planner`]: [
    { id: 'b1', profileId: P, period: 'semanal', timeSlot: 'mañana', title: 'Escribir', priority: 'alta', completed: false, dayOfWeek: 4, time: '09:00', weekKey: '2026-W52' },
  ],
  [`espiralia_${P}_notes`]: [
    { id: 'n1', profileId: P, title: 'Ideas del taller', content: 'Una nota con texto suficiente.\n- punto uno', tags: ['taller'], folderId: 'f1', createdAt: CREADO, updatedAt: CREADO },
  ],
  // Varias carpetas: su fila tiene que necesitar scroll en móvil.
  [`espiralia_${P}_folders`]: ['Taller', 'Universidad', 'Lecturas', 'Recetas'].map((name, i) => ({ id: `f${i + 1}`, profileId: P, name, color: '#8e1ea2', createdAt: CREADO })),
  [`espiralia_${P}_links`]: [
    { id: 'l1', profileId: P, folderId: 'f1', title: 'Referencia', url: 'https://example.com/', description: 'Un enlace', createdAt: CREADO },
  ],
  [`espiralia_${P}_habits`]: [
    { id: 'h1', profileId: P, name: 'Caminar', daysCompleted: [true, false, true, false, false, false, false], weekKey: '2026-W52' },
  ],
};

/** Escribe los datos una sola vez por contexto: recargar o navegar no pisa lo que haya hecho la app. */
export const sembrar = (page: Page, datos: Record<string, unknown>, textos: Record<string, string> = {}) =>
  page.addInitScript(
    entradas => {
      if (localStorage.getItem('e2e_sembrado')) return;
      for (const [clave, valor] of entradas) localStorage.setItem(clave, valor);
      localStorage.setItem('e2e_sembrado', '1');
    },
    [...Object.entries(datos).map(([clave, valor]) => [clave, JSON.stringify(valor)]), ...Object.entries(textos)],
  );

/** Abre una vista con el cuaderno de prueba y espera a que termine de cargar. */
export const abrirVista = async (page: Page, vista: Vista, { ancho, tema = 'light' }: { ancho: number; tema?: 'light' | 'dark' }) => {
  await page.setViewportSize({ width: ancho, height: 800 });
  await sembrar(page, CUADERNO, { espiralia_active_profile_id: P, espiralia_theme: tema });
  await page.goto(`/#/${vista}`);
  await expect(page).toHaveTitle(`${TITULOS[vista]} · Espiralia`);
  await expect(page.locator('#main-content').getByRole('heading').first()).toBeVisible();
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
};

/** `test` con reloj fijo que falla ante cualquier error de consola o petición fuera del origen local. */
export const test = base.extend<{ vigilancia: undefined }>({
  vigilancia: [
    async ({ context, page, baseURL }, ejecutar) => {
      const externas: string[] = [];
      const errores: string[] = [];
      const local = new URL(baseURL ?? '').origin;

      await context.route(
        url => url.origin !== local && url.protocol !== 'data:' && url.protocol !== 'blob:',
        ruta => {
          externas.push(ruta.request().url());
          return ruta.abort();
        },
      );
      page.on('console', mensaje => {
        if (mensaje.type() === 'error') errores.push(mensaje.text());
      });
      page.on('pageerror', error => errores.push(error.message));
      await page.clock.setFixedTime(AHORA);

      await ejecutar(undefined);

      expect(externas, 'peticiones fuera del origen local').toEqual([]);
      expect(errores, 'errores de consola').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
