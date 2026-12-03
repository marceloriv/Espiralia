import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';

const leer = (ruta: string) => readFileSync(ruta, 'utf-8');

describe('SEO público (GitHub Pages en /Espiralia/)', () => {
  it('index.html tiene título descriptivo, URL canónica, Open Graph, Twitter y JSON-LD', () => {
    const html = leer('index.html');
    expect(html).toMatch(/<title>Espiralia · [^<]{10,}<\/title>/);
    expect(html).toContain('<link rel="canonical" href="https://marceloriv.github.io/Espiralia/" />');
    expect(html).toContain('<meta property="og:url" content="https://marceloriv.github.io/Espiralia/" />');
    expect(html).toContain('<meta property="og:locale" content="es_ES" />');
    expect(html).toContain('<meta property="og:image" content="https://marceloriv.github.io/Espiralia/og-image.png" />');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(html).toContain('<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />');

    const jsonLdMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    expect(jsonLdMatch).not.toBeNull();
    const schema = JSON.parse(jsonLdMatch![1]);
    expect(schema['@type']).toBe('WebApplication');
    expect(schema.url).toBe('https://marceloriv.github.io/Espiralia/');
  });

  it('manifest.webmanifest y assets PNG de marca existen en public/', () => {
    const manifest = JSON.parse(leer('public/manifest.webmanifest'));
    const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
    expect(sizes).toEqual(expect.arrayContaining(['any', '192x192', '512x512']));
    for (const file of ['public/icon-192.png', 'public/icon-512.png', 'public/apple-touch-icon.png', 'public/og-image.png']) {
      expect(existsSync(file), file).toBe(true);
    }
  });

  it('sitemap.xml lista solo la landing y robots.txt lo declara', () => {
    const sitemap = leer('public/sitemap.xml');
    expect(sitemap.match(/<loc>/g)).toHaveLength(1);
    expect(sitemap).toContain('<loc>https://marceloriv.github.io/Espiralia/</loc>');
    expect(sitemap.match(/<loc>[^<]*<\/loc>/g)!.join('')).not.toContain('#/');
    expect(leer('public/robots.txt')).toContain('Sitemap: https://marceloriv.github.io/Espiralia/sitemap.xml');
  });
});
