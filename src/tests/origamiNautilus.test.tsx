/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { OrigamiNautilus, PIEZAS_NAUTILUS } from '../components/common/OrigamiNautilus';

// DESIGN.md §0.5: el Nautilus del hero es CSS nativo generado por scripts/nautilus-css.mjs desde la geometría calcada
// de la ilustración de referencia (scripts/nautilus-geometria.json).
const css = readFileSync('src/components/common/OrigamiNautilus.module.css', 'utf8');
const geometria = JSON.parse(readFileSync('scripts/nautilus-geometria.json', 'utf8')) as { piezas: unknown[] };

describe('OrigamiNautilus', () => {
  it('dibuja una pieza por figura, sin imagen, fuera del árbol de accesibilidad', () => {
    const { container } = render(<OrigamiNautilus />);
    const raiz = container.firstElementChild as HTMLElement;
    expect(raiz).toHaveAttribute('aria-hidden', 'true');
    expect(raiz.querySelectorAll('span')).toHaveLength(PIEZAS_NAUTILUS);
    expect(container.querySelector('img, svg')).toBeNull();
  });

  it('el CSS está al día con la geometría calcada: una regla con clip-path por cara', () => {
    const reglas = css.match(/\.p\d+ \{ clip-path: polygon\(/g) ?? [];
    expect(reglas).toHaveLength(PIEZAS_NAUTILUS);
    // Si la geometría cambia sin regenerar (node scripts/nautilus-css.mjs), el número de caras deja de coincidir.
    expect(geometria.piezas).toHaveLength(PIEZAS_NAUTILUS);
  });
});
