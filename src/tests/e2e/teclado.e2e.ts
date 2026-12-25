import { VISTAS, abrirVista, expect, recorrerConTab, test } from './base';

const ANCHO = 320;



for (const vista of VISTAS) {
  test(`${vista}: Tab no deja ningún control tapado ni recortado a ${ANCHO}px`, async ({ page }) => {
    await abrirVista(page, vista, { ancho: ANCHO });

    const { recorridos, tapados } = await recorrerConTab(page);

    expect(recorridos, 'controles recorridos').toBeGreaterThan(10);
    expect(tapados).toEqual([]);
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
