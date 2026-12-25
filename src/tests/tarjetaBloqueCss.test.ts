/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync('src/components/planner/PlannerBlockCard.module.css', 'utf8');
const regla = (selector: string) => new RegExp(`\\n\\${selector} \\{([^}]*)\\}`).exec(css)?.[1] ?? '';

// jsdom no calcula disposición: se fija el contrato que evita que la papelera se salga de la tarjeta.
describe('pie de la tarjeta de bloque', () => {
  it('envuelve en columnas angostas sin encoger los 44px', () => {
    expect(regla('.bottomRow')).toContain('flex-wrap: wrap');
    expect(regla('.actionsGroup')).toContain('flex-wrap: wrap');
    expect(regla('.actionsGroup')).toContain('margin-left: auto');
    expect(regla('.deleteBtn')).toContain('min-width: 44px');
  });
});
