/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// jsdom no calcula disposición: un giro fijo en el papel emborrona el texto a escala 100 %.
describe('diálogos de papel derechos', () => {
  it.each([
    ['src/components/vault/VaultModal.module.css', '.modalBox'],
    ['src/components/habits/HabitModal.module.css', '.modal'],
    ['src/components/profile/ProfileSettingsModal.module.css', '.modal'],
  ])('%s: el papel no gira, la cinta sí y la entrada termina sin salto', (archivo, papel) => {
    const css = readFileSync(archivo, 'utf8');
    const regla = (selector: string) => new RegExp(`\\n\\${selector} \\{([^}]*)\\}`).exec(css)?.[1] ?? '';

    expect(regla(papel)).toContain('clip-path');
    expect(regla(papel)).not.toContain('transform');
    expect(regla('.washiTape')).toContain('rotate(');
    expect(css).toMatch(/@keyframes modalEnter \{[\s\S]*?\bto \{[^}]*rotate\(0deg\);\s*\}\s*\}/);
  });
});

describe('Acción Rápida en pantallas bajas', () => {
  it('limita su alto y desplaza el contenido', () => {
    const css = readFileSync('src/components/quickAction/QuickActionModal.module.css', 'utf8');
    const modal = /\n\.modal \{([^}]*)\}/.exec(css)?.[1] ?? '';

    expect(modal).toContain('max-height: 90dvh');
    expect(modal).toContain('overflow: hidden auto');
  });
});
