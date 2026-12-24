/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync('src/components/IntegrationsView.module.css', 'utf8');

// jsdom no calcula disposición: se fija el contrato que evita que el post-it tape el texto de abajo.
describe('post-it de Integraciones', () => {
  it('va en el flujo, en la misma fila que la cabecera desde 640px', () => {
    expect(css).not.toMatch(/\.sovereigntyPostit \{[^}]*position: absolute/);
    expect(css).not.toContain('calc(100% - 270px)');
    expect(css).toMatch(/@media \(min-width: 640px\) \{\s*\.headerRow \{[^}]*display: grid/);
  });
});
