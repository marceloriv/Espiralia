/// <reference types="node" />
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

const html404 = readFileSync('public/404.html', 'utf8');

describe('public/404.html (GitHub Pages, fuera del hash)', () => {
  it('es una página en español que los buscadores no indexan', () => {
    expect(html404).toMatch(/<html[^>]*\blang="es"/);
    expect(html404).toMatch(/<meta name="robots" content="noindex/);
  });

  it('tiene un único h1 dentro de main', () => {
    expect(html404.match(/<h1\b/g)).toHaveLength(1);
    expect(html404).toMatch(/<main[\s\S]*<h1[\s\S]*<\/main>/);
  });

  it('no pide nada a otro origen: ni scripts, ni hojas de estilo, ni fuentes, ni imágenes', () => {
    expect(html404).not.toMatch(/(?:src|href)\s*=\s*["']?(?:https?:)?\/\//i);
    expect(html404).not.toMatch(/url\(\s*["']?(?:https?:)?\/\//i);
    expect(html404).not.toMatch(/@import/);
  });

  it('el enlace de regreso vale "/" sin JavaScript y se ajusta al prefijo del sitio con él', () => {
    expect(html404).toMatch(/<a [^>]*href="\/"/);
    expect(html404).toMatch(/location\.pathname/);
  });

  // GitHub Pages sirve este archivo en cualquier URL inexistente: la app tiene rutas con hash, así que se redirige a él.
  // La pantalla con el Nautilus es la de la app; esta página solo es el puente (y el respaldo sin JavaScript).
  it('lleva <sitio>/<ruta> a <sitio>/#/<ruta> para que la app decida si existe', () => {
    expect(html404).toMatch(/SITIO = '\/Espiralia\/'/);
    expect(html404).toMatch(/location\.replace\(base \+ '#\/' \+ resto\)/);
  });

  it('en la raíz (desarrollo o dominio propio) también lleva la dirección al hash, incluida /404.html', () => {
    expect(html404).toMatch(/indexOf\(SITIO\) === 0 \? SITIO : '\/'/);
  });

  it('declara CSP restrictivo cuyo hash SHA-256 coincide con el script puente', () => {
    const doc = new DOMParser().parseFromString(html404, 'text/html');
    const scriptBody = doc.querySelector('script')?.textContent ?? '';
    const expectedHash = `sha256-${createHash('sha256').update(scriptBody, 'utf8').digest('base64')}`;
    expect(html404).toContain(`script-src '${expectedHash}'`);
    expect(html404).toContain("default-src 'none'");
  });
});
