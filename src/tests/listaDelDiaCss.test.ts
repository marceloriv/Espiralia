/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync('src/components/AgendaView.module.css', 'utf8');
const regla = (selector: string) => new RegExp(`\\n\\${selector} \\{([^}]*)\\}`).exec(css)?.[1] ?? '';

// jsdom no calcula disposición: se fija el contrato que evita la columna angosta y el texto encimado a 320px.
describe('lista del día de la Agenda', () => {
  it('baja los botones a otra línea cuando no hay ancho y envuelve los datos de la hora', () => {
    expect(regla('.eventItem')).toContain('flex-wrap: wrap');
    expect(regla('.eventInfo')).toContain('flex: 1 1 120px');
    expect(css).toMatch(/@media \(max-width: 768px\) \{\s*\.eventMeta \{\s*flex-wrap: wrap;/);
    expect(regla('.eventActions')).toContain('margin-left: auto');
  });
});

describe('leyenda del almanaque', () => {
  it('baja de línea cuando no hay ancho para las categorías', () => {
    expect(regla('.toolbarLegend')).toContain('flex-wrap: wrap');
    expect(regla('.toolbarLegend')).toContain('gap: 6px 12px');
  });
});
