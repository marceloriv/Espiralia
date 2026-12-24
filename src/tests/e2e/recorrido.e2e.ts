import type { Page } from '@playwright/test';
import { VISTAS, abrirVista, expect, test } from './base';

/** Píxeles que el contenido se sale a lo ancho. El área de contenido tiene scroll propio: medir solo la página no lo detecta. */
const sobrante = (page: Page, selector: string) => page.locator(selector).evaluate(el => el.scrollWidth - el.clientWidth);

// Los errores de consola y las peticiones externas los vigila `base.ts` en cada prueba.
for (const tema of ['light', 'dark'] as const) {
  for (const ancho of [320, 375, 1440]) {
    for (const vista of VISTAS) {
      test(`${vista} a ${ancho}px en ${tema} no desborda`, async ({ page }) => {
        await abrirVista(page, vista, { ancho, tema });

        await expect(page.locator('html')).toHaveCSS('color-scheme', tema);
        expect(await sobrante(page, 'html')).toBe(0);
        // Integraciones en móvil tiene un desborde pendiente: lo cubren las pruebas de abajo.
        if (vista !== 'integrations' || ancho === 1440) expect(await sobrante(page, '#main-content')).toBe(0);
      });
    }
  }
}

for (const ancho of [320, 375]) {
  test(`integrations a ${ancho}px: el contenido no se desplaza a lo ancho`, async ({ page }) => {
    test.fail(true, 'Pendiente: la etiqueta «Sin OAuth requerido» se sale de su tarjeta. Al corregirla, unir con el recorrido.');
    await abrirVista(page, 'integrations', { ancho });

    expect(await sobrante(page, '#main-content')).toBe(0);
  });
}
