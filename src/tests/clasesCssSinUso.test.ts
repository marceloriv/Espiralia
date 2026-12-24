/// <reference types="node" />
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

// Sin uso conocido pero todavía sin aprobación para borrarlas.
const PENDIENTES = ['components/DashboardView.module.css .hero', 'components/NotesView.module.css .badge', 'components/NotesView.module.css .tag'];

const src = path.resolve('src');
const files = readdirSync(src, { recursive: true, encoding: 'utf8' })
  .map(f => f.replaceAll('\\', '/'))
  .filter(f => !f.startsWith('tests/'));
const read = (f: string) => readFileSync(path.join(src, f), 'utf8');
const resolver = (from: string, to: string) => path.posix.join(path.posix.dirname(from), to);

const modulos = new Map(
  files.filter(f => f.endsWith('.module.css')).map(f => [f, read(f).replace(/\/\*[\s\S]*?\*\//g, '')]),
);
const usadas = new Map([...modulos.keys()].map(m => [m, new Set<string>()]));
const dinamicos = new Set<string>();

for (const file of files.filter(f => /\.tsx?$/.test(f))) {
  const code = read(file);
  for (const [, alias, from] of code.matchAll(/import\s+(\w+)\s+from\s+['"](\.[^'"]*\.module\.css)['"]/g)) {
    const modulo = resolver(file, from);
    if (new RegExp(String.raw`(?<![\w.])${alias}\s*\[`).test(code)) dinamicos.add(modulo);
    for (const [, clase] of code.matchAll(new RegExp(String.raw`(?<![\w.])${alias}\??\.(\w+)`, 'g'))) usadas.get(modulo)?.add(clase);
  }
}

for (const [modulo, css] of modulos) {
  for (const [, nombres, from] of css.matchAll(/composes\s*:\s*([^;}]+?)(?:\s+from\s+['"]([^'"]+)['"])?\s*[;}]/g)) {
    const origen = from ? resolver(modulo, from) : modulo;
    for (const clase of nombres.trim().split(/\s+/)) usadas.get(origen)?.add(clase);
  }
}

// Solo los selectores: lo que precede a cada llave, sin cadenas ni reglas @.
const clasesDe = (css: string) =>
  new Set(
    [...css.replace(/(['"])(?:(?!\1).)*\1/g, '').matchAll(/([^{};]+)\{/g)]
      .map(m => m[1].trim())
      .filter(selector => !selector.startsWith('@'))
      .flatMap(selector => [...selector.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map(m => m[1])),
  );

describe('Clases de los módulos CSS', () => {
  it('solo se omiten los módulos con acceso dinámico conocido', () => {
    expect([...dinamicos].sort((a, b) => a.localeCompare(b))).toEqual([
      'components/common/Esqueleto.module.css',
      'components/common/OrigamiNautilus.module.css',
    ]);
  });

  it('cada clase de un módulo tiene uso en producción o por composes', () => {
    const sinUso = [...modulos]
      .filter(([modulo]) => !dinamicos.has(modulo))
      .flatMap(([modulo, css]) => [...clasesDe(css)].filter(c => !usadas.get(modulo)!.has(c)).map(c => `${modulo} .${c}`))
      .sort((a, b) => a.localeCompare(b));
    expect(sinUso).toEqual([...PENDIENTES].sort((a, b) => a.localeCompare(b)));
  });
});
