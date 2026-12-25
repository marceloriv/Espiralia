import type { Locator } from '@playwright/test';
import { abrirVista, expect, test } from './base';

/** Pares de textos de elementos distintos que se pisan dentro de `zona`; hasta 4px es el aire propio de cada letra. */
const textosEncimados = (zona: Locator) =>
  zona.evaluate(raiz => {
    const textos: { texto: string; cajas: DOMRect[] }[] = [];
    const nodos = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    while (nodos.nextNode()) {
      const texto = nodos.currentNode.textContent?.trim();
      if (!texto) continue;
      const rango = document.createRange();
      rango.selectNodeContents(nodos.currentNode);
      textos.push({ texto, cajas: [...rango.getClientRects()] });
    }
    const pisa = (a: DOMRect, b: DOMRect) =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4;
    return textos.flatMap((a, i) =>
      textos.slice(i + 1).filter(b => a.cajas.some(x => b.cajas.some(y => pisa(x, y)))).map(b => `${a.texto} / ${b.texto}`),
    );
  });

for (const ancho of [320, 375]) {
  test(`Dashboard a ${ancho}px: las cabeceras de la hoja no pisan sus filas`, async ({ page }) => {
    await abrirVista(page, 'dashboard', { ancho });
    const hoja = page.locator('[class*="_mainLeftCol_"]');

    await expect(hoja.getByText('Llamar al banco')).toBeVisible();
    expect(await textosEncimados(hoja)).toEqual([]);
  });
}

// Técnica: valores límite. 1025px es el primer ancho de escritorio, donde las etiquetas del foco aún bajan de línea.
for (const ancho of [375, 1024, 1025, 1440]) {
  test(`Dashboard a ${ancho}px: las secciones de la hoja caen sobre el rayado`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await abrirVista(page, 'dashboard', { ancho });
    const hoja = page.locator('[class*="_mainLeftCol_"]');

    await expect(hoja.getByText('Alta Prioridad')).toBeVisible();
    const desfases = await hoja.evaluate(el => {
      const renglon = parseFloat(getComputedStyle(el).getPropertyValue('--renglon'));
      const inicio = el.getBoundingClientRect().top + el.clientTop;
      return [...el.children].map(seccion => Math.round(seccion.getBoundingClientRect().top - inicio) % renglon);
    });
    expect(desfases).toEqual([0, 0, 0]);
  });
}

test('Agenda a 320px: la leyenda del almanaque baja de línea', async ({ page }) => {
  await abrirVista(page, 'agenda', { ancho: 320 });
  const leyenda = page.getByRole('group', { name: 'Colores por categoría' });

  await expect(leyenda).toBeVisible();
  expect(await textosEncimados(leyenda)).toEqual([]);
  expect(await leyenda.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
});

for (const ancho of [320, 360, 375]) {
  test(`Planner a ${ancho}px: los siete días de Hábitos caben y miden 44px`, async ({ page }) => {
    await abrirVista(page, 'planner', { ancho });
    const dias = page.getByRole('button', { name: /^Caminar: / });

    await expect(dias).toHaveCount(7);
    const cajas = await dias.evaluateAll(botones =>
      botones.map(boton => {
        const caja = boton.getBoundingClientRect();
        const fila = (boton.parentElement ?? boton).getBoundingClientRect();
        return { mide44: caja.width >= 44 && caja.height >= 44, cabe: caja.left >= fila.left - 0.5 && caja.right <= fila.right + 0.5 };
      }),
    );
    expect(cajas).toEqual(Array(7).fill({ mide44: true, cabe: true }));
  });
}

for (const ancho of [320, 375, 768, 1024, 1440]) {
  test(`Integraciones a ${ancho}px: el post-it no tapa texto`, async ({ page }) => {
    await abrirVista(page, 'integrations', { ancho });
    const postit = page.locator('#main-content aside').filter({ hasText: 'Aforismo' });

    await expect(postit).toBeVisible();
    const tapados = await postit.evaluate(nota => {
      const caja = nota.getBoundingClientRect();
      const nodos = document.createTreeWalker(document.querySelector('#main-content') ?? document.body, NodeFilter.SHOW_TEXT);
      const encontrados: string[] = [];
      while (nodos.nextNode()) {
        const texto = nodos.currentNode.textContent?.trim();
        if (!texto || nota.contains(nodos.currentNode)) continue;
        const rango = document.createRange();
        rango.selectNodeContents(nodos.currentNode);
        if ([...rango.getClientRects()].some(r => r.left < caja.right && r.right > caja.left && r.top < caja.bottom && r.bottom > caja.top)) encontrados.push(texto);
      }
      return encontrados;
    });
    expect(tapados).toEqual([]);
  });
}
