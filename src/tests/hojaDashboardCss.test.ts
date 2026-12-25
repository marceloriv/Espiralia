/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync('src/components/DashboardView.module.css', 'utf8');
const regla = (selector: string) => new RegExp(`\\n\\${selector} \\{([^}]*)\\}`).exec(css)?.[1] ?? '';

// jsdom no calcula disposición: se fija el contrato que evita que la cabecera pise las filas al envolver.
describe('hoja de cuaderno del Dashboard', () => {
  it('las cabeceras crecen de a renglones en vez de tener alto fijo', () => {
    const cabecera = regla('.mainLeftCol .distractionHeader');
    expect(cabecera).toContain('min-height: calc(var(--renglon) * 2)');
    expect(cabecera).not.toMatch(/\n\s*height:/);
    expect(cabecera).toContain('row-gap: 0');
    expect(css).toMatch(/\.mainLeftCol \.cardLink \{\s*display: flex;[^}]*min-height: calc\(var\(--renglon\) \* 2\);/);
  });

  it('la etiqueta de fecha mide un renglón y no se parte', () => {
    const etiqueta = regla('.dueTag');
    expect(etiqueta).toContain('padding: 0 6px');
    expect(etiqueta).toContain('line-height: calc(var(--renglon) - 2px)');
    expect(etiqueta).toContain('white-space: nowrap');
    expect(etiqueta).toContain('flex-shrink: 0');
  });

  it('la fila de etiquetas del foco mide renglones enteros en todo ancho', () => {
    expect(regla('.mainLeftCol .focusChipsRow')).toContain('row-gap: 0');
    const insignia = regla('.mainLeftCol .priorityHighBadge');
    expect(insignia).toContain('height: var(--renglon)');
    expect(insignia).toContain('padding-block: 0');
  });
});
