/// <reference types="node" />
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

// DESIGN.md §7: un mismo componente se ve y se comporta igual en todas las vistas. Este test vigila lo ya migrado:
// los diálogos toman sus primitivos de common/Dialogo.module.css y todo valor sale de un token de src/index.css.
const componentsDir = path.resolve('src/components');
const read = (rel: string) => readFileSync(path.join(componentsDir, rel), 'utf8');
const tokensCss = readFileSync('src/index.css', 'utf8');

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return walk(full);
    return e.name.endsWith('.module.css') ? [full] : [];
  });
const allModules = walk(componentsDir);

// Modales que ya usan los primitivos de diálogo. Habit y Vault conservan su forma de ritual (papel rasgado) y toman solo velo y controles.
const MODALES = [
  'folders/FolderModal',
  'planner/PlannerBlockModal',
  'planner/GoalsDrawer',
  'notes/NoteModal',
  'profile/ProfileSettingsModal',
  'quickAction/QuickActionModal',
  'habits/HabitModal',
  'vault/VaultModal',
];

describe('Primitivos de diálogo (DESIGN.md §7.2)', () => {
  it.each(MODALES)('%s toma sus controles de common/Dialogo.module.css', modal => {
    const css = read(`${modal}.module.css`);
    expect(css).toContain("from '../common/Dialogo.module.css'");
    // Un modal no redefine el radio de sus botones: lo da el primitivo.
    expect(css, 'botón con radio propio').not.toMatch(/\.(btnSave|saveBtn|submitBtn|btnPrimary|btnCancel|cancelBtn|btnSecondary)\s*\{[^}]*border-radius/);
  });

  it('el velo de todo modal sale de --color-scrim y no de un rgba() propio', () => {
    const offenders = allModules
      .filter(f => /rgba\(\s*20\s*,\s*20\s*,\s*19\s*,\s*0\.(45|5)\s*\)/.test(readFileSync(f, 'utf8')))
      .map(f => path.relative(componentsDir, f));
    expect(offenders).toEqual([]);
  });

  it('Dialogo.module.css no tiene colores sueltos ni transition: all', () => {
    const css = read('common/Dialogo.module.css').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/rgba?\(/);
    expect(css).not.toMatch(/transition:\s*all/);
  });

  it('cada var(--token) de Dialogo.module.css existe en src/index.css', () => {
    const css = read('common/Dialogo.module.css');
    const usados = [...new Set([...css.matchAll(/var\(--([a-z0-9-]+)/g)].map(m => m[1]))];
    const faltan = usados.filter(name => !new RegExp(String.raw`--${name}\s*:`).test(tokensCss));
    expect(faltan).toEqual([]);
  });

  // Paso 4 de §7.5: un respaldo en hex congela el color claro y no cambiaría con un tema oscuro.
  it('ningún módulo CSS usa var(--token, color) con un token definido en src/index.css', () => {
    const raiz = new Set([...tokensCss.matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]));
    const offenders: string[] = [];
    for (const file of allModules) {
      for (const m of readFileSync(file, 'utf8').matchAll(/var\((--[\w-]+),\s*(#[0-9a-fA-F]{3,8}|rgba?\()/g)) {
        if (raiz.has(m[1])) offenders.push(`${path.relative(componentsDir, file)} ${m[0]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('cada var(--token) de un módulo CSS está definido en src/index.css, en un módulo o en un estilo en línea', () => {
    const definidos = new Set([...tokensCss.matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]));
    for (const file of allModules) for (const m of readFileSync(file, 'utf8').matchAll(/(--[\w-]+)\s*:/g)) definidos.add(m[1]);
    const tsx = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap(e => {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) return tsx(full);
        return /\.tsx?$/.test(e.name) ? [full] : [];
      });
    const tsxFiles = tsx(componentsDir);
    for (const file of tsxFiles) for (const m of readFileSync(file, 'utf8').matchAll(/['"`](--[\w-]+)['"`]\s*:/g)) definidos.add(m[1]);

    const indefinidos: string[] = [];
    // También los estilos en línea de los .tsx: un var() sin definir se descarta en silencio y el elemento hereda el color del tema claro.
    for (const file of [...allModules, ...tsxFiles]) {
      for (const m of readFileSync(file, 'utf8').matchAll(/var\((--[\w-]+)/g)) {
        if (!definidos.has(m[1])) indefinidos.push(`${path.relative(componentsDir, file)} ${m[1]}`);
      }
    }
    expect([...new Set(indefinidos)]).toEqual([]);
  });

  it('el texto no usa el relleno de marca: color: var(--color-primary|accent) solo en la landing, que siempre es clara', () => {
    // --color-primary es #8E1EA2 en los dos temas (relleno); sobre el canvas oscuro da 2,4:1. El texto magenta es --color-text-primary.
    const offenders = allModules
      .filter(f => !f.includes('Landing'))
      .filter(f => /^\s*color:\s*var\(--color-(primary|accent)\)/m.test(readFileSync(f, 'utf8')))
      .map(f => path.relative(componentsDir, f));
    expect(offenders).toEqual([]);
  });

  it('un rol, un token: ningún módulo usa los alias --color-ink-muted ni --font-headline', () => {
    const offenders = allModules
      .filter(f => /var\(--(color-ink-muted|font-headline)\b/.test(readFileSync(f, 'utf8')))
      .map(f => path.relative(componentsDir, f));
    expect(offenders).toEqual([]);
  });

  // `--color-primary-active` (#C654C3) es un acento claro: con texto blanco da 3,85:1. El relleno de un botón en :hover usa
  // `--color-primary-hover`, más oscuro que el reposo, y el texto blanco conserva AA en ambos temas (el primario no cambia con el tema).
  it('un botón relleno no aclara su fondo en :hover con --color-primary-active', () => {
    const offenders = allModules.filter(f =>
      /:hover[^{]*\{[^}]*background(-color)?:\s*var\(--color-primary-active\)/.test(readFileSync(f, 'utf8')),
    );
    expect(offenders.map(f => path.relative(componentsDir, f))).toEqual([]);
  });

  it('--color-primary-hover con texto blanco cumple AA (4,5:1)', () => {
    const hex = tokensCss.match(/--color-primary-hover:\s*(#[0-9a-fA-F]{6})/)?.[1] ?? '';
    const lum = (h: string) =>
      [1, 3, 5]
        .map(i => parseInt(h.slice(i, i + 2), 16) / 255)
        .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    expect(hex).not.toBe('');
    expect(1.05 / (lum(hex) + 0.05)).toBeGreaterThanOrEqual(4.5);
  });

  it('todo token de src/index.css se usa, salvo los conservados a propósito', () => {
    const declarados = [...new Set([...tokensCss.matchAll(/^\s*(--[a-z0-9-]+)\s*:/gm)].map(m => m[1]))];
    const conservados = (name: string) =>
      // Los lee la librería de avisos, no la app.
      name.startsWith('--sileo-') ||
      // Escala tipográfica completa (DESIGN.md §3): cada tamaño declarado lleva su interlineado y su espaciado.
      (/^--(leading|tracking)-/.test(name) && declarados.includes(name.replace(/^--(leading|tracking)/, '--text'))) ||
      ['--text-display-xl', '--text-nav-link'].includes(name) ||
      // Bloque nocturno del manifiesto: la landing escribe hoy el mismo valor como literal (DESIGN.md §2).
      ['--color-surface-dark', '--color-surface-dark-elevated'].includes(name);
    const fuentes = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .filter(f => /\.(css|tsx?)$/.test(f) && !/^tests[\\/]/.test(f))
      .map(f => readFileSync(path.join('src', f), 'utf8'))
      .join('\n');
    const usados = new Set([...fuentes.matchAll(/var\(\s*(--[a-z0-9-]+)/g)].map(m => m[1]));
    expect(declarados.length).toBeGreaterThan(150);
    expect(declarados.filter(name => !usados.has(name) && !conservados(name))).toEqual([]);
  });

  it('los tokens nuevos de §7.4 existen en src/index.css', () => {
    for (const name of ['color-scrim', 'color-focus', 'color-text-primary', 'duration-fast', 'color-border-control']) {
      expect(tokensCss, name).toMatch(new RegExp(String.raw`--${name}\s*:`));
    }
  });
});
