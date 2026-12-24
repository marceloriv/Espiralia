import { VISTAS, abrirVista, expect, test, type Vista } from './base';

const ANCHO = 320;
/** Defectos conocidos. Al corregir uno, la prueba falla hasta quitarlo de aquí. */
const PENDIENTES: Partial<Record<Vista, string[]>> = {
  // Los siete días de Hábitos no caben: el domingo queda casi fuera.
  planner: ['BUTTON «Caminar: domingo»'],
  // La pestaña recibe el foco con el centro fuera de la fila desplazable.
  todo: ['BUTTON «Área Universidad»'],
};

for (const vista of VISTAS) {
  test(`${vista}: Tab no deja ningún control tapado a ${ANCHO}px`, async ({ page }) => {
    await abrirVista(page, vista, { ancho: ANCHO });

    const tapados: string[] = [];
    let recorridos = 0;
    for (; recorridos < 200; recorridos += 1) {
      await page.keyboard.press('Tab');
      const estado = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body || el.hasAttribute('data-e2e-visto')) return { fin: true, tapado: '' };
        el.setAttribute('data-e2e-visto', '');
        const caja = el.getBoundingClientRect();
        const encima = document.elementFromPoint(caja.x + caja.width / 2, caja.y + caja.height / 2);
        // Una casilla dibujada por su etiqueta cuenta como visible.
        const etiquetas = el instanceof HTMLInputElement ? [...(el.labels ?? [])] : [];
        const visible = encima !== null && [el, ...etiquetas].some(n => n.contains(encima));
        const nombre = el.getAttribute('aria-label') ?? el.textContent.trim().slice(0, 40);
        return { fin: false, tapado: visible ? '' : `${el.tagName} «${nombre}»` };
      });
      if (estado.fin) break;
      if (estado.tapado) tapados.push(estado.tapado);
    }

    expect(recorridos, 'controles recorridos').toBeGreaterThan(10);
    expect(tapados).toEqual(PENDIENTES[vista] ?? []);
  });
}

for (const opcion of ['Acción Rápida', 'Ajustes & PIN', 'Bóveda Offline']) {
  test(`Escape cierra «${opcion}» y devuelve el foco a «Más»`, async ({ page }) => {
    await abrirVista(page, 'dashboard', { ancho: ANCHO });
    const mas = page.getByRole('button', { name: 'Más', exact: true });

    await mas.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('menuitem', { name: opcion }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.locator('[role="dialog"]:focus-within')).toHaveCount(1);
    await page.keyboard.press('Escape');

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(mas).toBeFocused();
  });
}

test('Escape cierra «Nueva Nota» y devuelve el foco a su botón', async ({ page }) => {
  await abrirVista(page, 'dashboard', { ancho: ANCHO });
  const nueva = page.getByRole('button', { name: '+ Nueva Nota' });

  await nueva.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(nueva).toBeFocused();
});
