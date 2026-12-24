import type { Page } from '@playwright/test';
import { VISTAS, abrirVista, expect, recorrerConTab, test } from './base';

// El registro se simula: aquí se mide el aviso; el ciclo real está en sinConexion.e2e.ts.
// Sin traza: registra cada pulsación de Tab y alarga el recorrido; queda la captura del fallo.
test.use({ serviceWorkers: 'allow', trace: 'off' });

const simularVersionNueva = (page: Page) =>
  page.addInitScript(() => {
    const registro = Object.assign(new EventTarget(), { active: {}, waiting: {}, installing: null });
    navigator.serviceWorker.register = () => Promise.resolve(registro as unknown as ServiceWorkerRegistration);
  });
const aviso = (page: Page) => page.locator('[data-aviso-version]');

/** Contraste WCAG entre dos colores `rgb()` opacos. */
const contraste = (a: string, b: string) => {
  const luz = (color: string) => {
    const [r, g, z] = (color.match(/[\d.]+/g) ?? []).slice(0, 3).map(n => {
      const v = Number(n) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * z;
  };
  const [clara, oscura] = [luz(a), luz(b)].sort((x, y) => y - x);
  return (clara + 0.05) / (oscura + 0.05);
};

for (const tema of ['light', 'dark'] as const) {
  for (const ancho of [320, 375, 1440]) {
    test(`a ${ancho}px en ${tema}: cabe, no pisa la barra inferior y se lee`, async ({ page }) => {
      await simularVersionNueva(page);
      await abrirVista(page, 'dashboard', { ancho, tema });
      await expect(aviso(page)).toBeVisible();

      const medida = await aviso(page).evaluate(el => {
        const caja = el.getBoundingClientRect();
        const barra = document.querySelector('aside[aria-label="Barra lateral"]')?.getBoundingClientRect();
        const estilo = getComputedStyle(el);
        const botones = [...el.querySelectorAll('button')].map(boton => {
          const { width, height } = boton.getBoundingClientRect();
          const { color, backgroundColor, borderColor } = getComputedStyle(boton);
          return { width, height, color, borde: borderColor, relleno: backgroundColor !== 'rgba(0, 0, 0, 0)', fondo: backgroundColor };
        });
        return {
          dentro: caja.left >= 0 && caja.right <= document.documentElement.clientWidth && caja.bottom <= innerHeight,
          pisaBarra: barra !== undefined && caja.left < barra.right && caja.right > barra.left && caja.top < barra.bottom && caja.bottom > barra.top,
          desborda: el.scrollWidth > el.clientWidth || document.documentElement.scrollWidth > document.documentElement.clientWidth,
          color: estilo.color,
          fondo: estilo.backgroundColor,
          botones,
        };
      });
      expect(medida).toMatchObject({ dentro: true, pisaBarra: false, desborda: false });
      expect(contraste(medida.color, medida.fondo)).toBeGreaterThanOrEqual(4.5);
      expect(medida.botones).toHaveLength(2);
      for (const boton of medida.botones) {
        expect(Math.min(boton.width, boton.height)).toBeGreaterThanOrEqual(44);
        expect(contraste(boton.color, boton.relleno ? boton.fondo : medida.fondo)).toBeGreaterThanOrEqual(4.5);
        // Sin relleno, el borde es lo que muestra que es un botón (WCAG 1.4.11).
        if (!boton.relleno) expect(contraste(boton.borde, medida.fondo)).toBeGreaterThanOrEqual(3);
      }
    });
  }
}

for (const ancho of [320, 375, 1440]) {
  for (const vista of VISTAS) {
    test(`${vista} a ${ancho}px: con el aviso abierto, Tab no deja ningún control tapado`, async ({ page }) => {
      await simularVersionNueva(page);
      await abrirVista(page, vista, { ancho });
      await expect(aviso(page)).toBeVisible();

      const { recorridos, tapados } = await recorrerConTab(page);
      expect(recorridos).toBeGreaterThan(10);
      expect(tapados).toEqual([]);
      await expect(aviso(page)).toBeVisible();
    });
  }
}
