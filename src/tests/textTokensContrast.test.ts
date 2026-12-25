/// <reference types="node" />
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

// R-25: el texto necesita 4.5:1 sobre todas las superficies donde puede aparecer.
const tokensCss = readFileSync('src/index.css', 'utf8');

const token = (name: string): string => {
  const match = tokensCss.match(new RegExp(String.raw`--${name}:\s*(#[0-9a-fA-F]{6})`));
  if (!match) throw new Error(`token --${name} no encontrado`);
  return match[1];
};

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const ratio = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const SURFACES = ['color-canvas', 'color-surface-card', 'color-surface-warm', 'color-surface-cream-strong', 'color-surface-bright'].map(token);
const TEXT_TOKENS = ['color-muted', 'color-text-success', 'color-text-teal', 'color-text-amber', 'color-text-primary-active', 'color-text-primary'];

// DESIGN.md §0.4: color-mix(in srgb, <base> N%, <canvas>) interpola los canales sRGB; se resuelve aquí sin navegador.
const mixHex = (base: string, pct: number, over: string): string =>
  '#' + [1, 3, 5].map(i => {
    const a = parseInt(base.slice(i, i + 2), 16);
    const b = parseInt(over.slice(i, i + 2), 16);
    return Math.round(a * (pct / 100) + b * (1 - pct / 100)).toString(16).padStart(2, '0');
  }).join('');

const papelTint = (name: string): string => {
  const m = tokensCss.match(new RegExp(String.raw`--${name}:\s*([^;]+);`));
  if (!m) throw new Error(`token --${name} no encontrado`);
  const mix = m[1].match(/color-mix\(in srgb,\s*var\(--([\w-]+)\)\s+(\d+)%,\s*var\(--([\w-]+)\)\)/);
  if (mix) return mixHex(token(mix[1]), Number(mix[2]), token(mix[3]));
  const alias = m[1].match(/var\(--([\w-]+)\)/);
  if (alias) return token(alias[1]);
  const literal = m[1].trim().match(/^#[0-9a-fA-F]{6}$/);
  if (literal) return literal[0];
  throw new Error(`--${name} no es color-mix, alias ni hex`);
};

const TINTES = ['arena', 'pizarra', 'salvia', 'terracota', 'ambar', 'rosa', 'turquesa'];

const saturation = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  return max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
};

const distance = (a: string, b: string): number =>
  Math.hypot(...[1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)));

describe('Tintes de Papel con contraste AA', () => {
  const textos = ['color-ink', 'color-body'].map(token);

  it.each(TINTES.flatMap(t => [`papel-${t}`, `papel-${t}-fuerte`]))('%s deja leer el texto de tinta y de cuerpo', name => {
    const bg = papelTint(name);
    for (const fg of textos) {
      expect(ratio(fg, bg), `${fg} sobre ${name} (${bg})`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('cada tinte tiene color propio: saturación mínima y ningún par se confunde a simple vista', () => {
    const tintes = TINTES.map(t => ({ t, hex: papelTint(`papel-${t}`) }));
    for (const { t, hex } of tintes) expect(saturation(hex), `${t} (${hex})`).toBeGreaterThanOrEqual(0.3);
    for (const [i, a] of tintes.entries()) {
      for (const b of tintes.slice(i + 1)) {
        expect(distance(a.hex, b.hex), `${a.t} (${a.hex}) contra ${b.t} (${b.hex})`).toBeGreaterThanOrEqual(15);
      }
    }
  });

  // Dentro del Papel, el texto secundario y de estado usa variantes algo más oscuras: sobre los tintes saturados los tokens globales quedan bajo 4.5:1.
  const TEXTOS_DE_PAPEL = {
    'color-muted': 'papel-texto-suave',
    'color-text-success': 'papel-texto-exito',
    'color-text-teal': 'papel-texto-turquesa',
    'color-text-amber': 'papel-texto-ambar',
    'color-text-primary-active': 'papel-texto-magenta',
    'color-text-error': 'papel-texto-error',
  };

  it.each(Object.values(TEXTOS_DE_PAPEL))('%s alcanza 4.5:1 sobre todos los tintes de superficie', name => {
    const fg = token(name);
    for (const t of TINTES) {
      const bg = papelTint(`papel-${t}`);
      expect(ratio(fg, bg), `${name} (${fg}) sobre papel-${t} (${bg})`).toBeGreaterThanOrEqual(4.5);
    }
  });

  // El degradado de esquina de la tarjeta (Papel.module.css) mezcla el tinte fuerte al 58% sobre el tinte: ahí está el fondo más oscuro.
  it.each(Object.values(TEXTOS_DE_PAPEL))('%s alcanza 4.5:1 en la esquina oscura de cada tarjeta', name => {
    const fg = token(name);
    for (const t of TINTES) {
      const bg = mixHex(papelTint(`papel-${t}-fuerte`), 58, papelTint(`papel-${t}`));
      expect(ratio(fg, bg), `${name} (${fg}) sobre la esquina de papel-${t} (${bg})`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('el Papel redefine cada token de texto con su variante oscura', () => {
    const css = readFileSync('src/components/common/Papel.module.css', 'utf8');
    const regla = css.match(/\n\.papel\s*\{[^}]*\}/)?.[0] ?? '';
    for (const [global, local] of Object.entries(TEXTOS_DE_PAPEL)) {
      expect(regla, global).toContain(`--${global}: var(--${local});`);
    }
  });

  it('el tinte fuerte es más intenso que el claro en cada módulo', () => {
    const canvas = token('color-canvas');
    for (const t of TINTES.filter(x => x !== 'arena')) {
      expect(ratio(papelTint(`papel-${t}-fuerte`), canvas), t).toBeGreaterThan(ratio(papelTint(`papel-${t}`), canvas));
    }
  });
});

describe('Tokens de texto con contraste AA', () => {
  it.each(TEXT_TOKENS)('%s alcanza 4.5:1 sobre todas las superficies', name => {
    const fg = token(name);
    for (const bg of SURFACES) {
      expect(ratio(fg, bg), `${name} (${fg}) sobre ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('ningún módulo CSS usa tokens decorativos como color de texto', () => {
    const componentsDir = path.resolve('src/components');
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap(e => {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) return walk(full);
        return e.name.endsWith('.module.css') ? [full] : [];
      });
    // Auditoría 002, hallazgo 23: --color-error (4.01:1 sobre las tarjetas) es para fondos y bordes; el texto rojo usa --color-text-error.
    // Hallazgo 24: --color-hairline es para divisores; un separador «•» escrito como texto quedaba en 1.2:1.
    const decorative = /(^|[;{\s])color:\s*var\(--color-(muted-soft|accent-teal|success|accent-amber|primary-active|tertiary|secondary|error|hairline)\b/m;

    const offenders = walk(componentsDir)
      .filter(f => decorative.test(readFileSync(f, 'utf8')))
      .map(f => path.relative(componentsDir, f));

    expect(offenders).toEqual([]);
  });
});

describe('Texto de ejemplo de los campos (::placeholder)', () => {
  const reglas = (css: string) =>
    [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]*::placeholder[^{}]*)\{([^{}]*)\}/g)].map(m => ({ selector: m[1].trim(), cuerpo: m[2] }));

  it('una regla global lo pinta con --color-muted y sin la atenuación por defecto de Firefox', () => {
    const [regla, ...otras] = reglas(tokensCss);
    expect(otras).toEqual([]);
    expect(regla?.selector).toBe('::placeholder');
    expect(regla.cuerpo).toMatch(/(^|[;\s])color:\s*var\(--color-muted\);/);
    expect(regla.cuerpo).toMatch(/(^|[;\s])opacity:\s*1;/);
  });

  it('ningún módulo lo redefine por su cuenta', () => {
    const conRegla = readdirSync('src/components', { recursive: true, encoding: 'utf8' })
      .filter(f => f.endsWith('.css') && reglas(readFileSync(path.join('src/components', f), 'utf8')).length > 0);
    expect(conRegla).toEqual([]);
  });
});

describe('Superficies planas por módulo (--superficie-*)', () => {
  // Técnica: valores límite. Se miden los dos extremos del degradado (72 % y 40 %) y la grilla de Agenda (35 %);
  // el extremo más oscuro es el peor caso para el texto oscuro.
  const SUPERFICIES = ['pizarra', 'salvia', 'terracota', 'ambar', 'rosa', 'turquesa'];
  const TEXTOS = ['color-ink', 'color-body', 'color-muted', 'color-text-success', 'color-text-teal', 'color-text-amber', 'color-text-primary-active', 'color-text-error'];

  it.each(SUPERFICIES)('el texto global pasa 4.5:1 sobre la superficie %s', tinte => {
    expect(tokensCss).toContain(`--superficie-${tinte}: linear-gradient(145deg, color-mix(in srgb, var(--papel-${tinte}) 72%, var(--bg-card)), color-mix(in srgb, var(--papel-${tinte}) 40%, var(--bg-card)));`);
    const base = papelTint(`papel-${tinte}`);
    for (const pct of [72, 40, 35]) {
      const bg = mixHex(base, pct, token('bg-card'));
      for (const name of TEXTOS) {
        expect(ratio(token(name), bg), `--${name} sobre ${tinte} al ${pct}% (${bg})`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it.each(['rosa', 'turquesa'])('el contenedor %s es un nivel más suave (45 % a 20 %) y el texto global pasa 4.5:1', tinte => {
    expect(tokensCss).toContain(`--contenedor-${tinte}: linear-gradient(145deg, color-mix(in srgb, var(--papel-${tinte}) 45%, var(--bg-card)), color-mix(in srgb, var(--papel-${tinte}) 20%, var(--bg-card)));`);
    const bg = mixHex(papelTint(`papel-${tinte}`), 45, token('bg-card'));
    for (const name of TEXTOS) expect(ratio(token(name), bg), `--${name} sobre contenedor ${tinte}`).toBeGreaterThanOrEqual(4.5);
  });
});

describe('Borde de controles y margen del texto secundario', () => {
  // Valores límite: las superficies más oscuras donde puede caer un control son los tintes al 100 % y la esquina oscura de la tarjeta de Papel.
  const superficies = (): Record<string, string> => {
    const out: Record<string, string> = Object.fromEntries(SURFACES.map((hex, i) => [`superficie ${i + 1} (${hex})`, hex]));
    for (const t of TINTES) {
      const tinte = papelTint(`papel-${t}`);
      out[`papel-${t}`] = tinte;
      out[`papel-${t} al 72 %`] = mixHex(tinte, 72, token('bg-card'));
      out[`esquina de papel-${t}`] = mixHex(papelTint(`papel-${t}-fuerte`), 58, tinte);
    }
    return out;
  };

  it('--color-border-control alcanza 3:1 (WCAG 1.4.11) sobre toda superficie', () => {
    const border = token('color-border-control');
    for (const [name, bg] of Object.entries(superficies())) {
      expect(ratio(border, bg), `${border} sobre ${name} (${bg})`).toBeGreaterThanOrEqual(3);
    }
  });

  it('--color-muted conserva margen: 5.5:1 sobre las superficies y 4.5:1 sobre los tintes', () => {
    const muted = token('color-muted');
    for (const bg of SURFACES) expect(ratio(muted, bg), `${muted} sobre ${bg}`).toBeGreaterThanOrEqual(5.5);
    for (const [name, bg] of Object.entries(superficies())) {
      expect(ratio(muted, bg), `${muted} sobre ${name} (${bg})`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('el texto del Papel nunca es más claro que el texto secundario global', () => {
    expect(luminance(token('papel-texto-suave'))).toBeLessThanOrEqual(luminance(token('color-muted')));
  });

  it('ningún botón, campo ni selector dibuja su borde con --color-hairline (queda para divisores)', () => {
    const componentsDir = path.resolve('src/components');
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap(e => {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) return walk(full);
        return e.name.endsWith('.module.css') && !/landing|LandingView/i.test(e.name) ? [full] : [];
      });
    const control = /btn|button|input|select|field|textarea|search|quick|energy|toggle|trigger|opt|tab|switch|mood|scale|picker|date/i;
    // No son controles: contenedores, divisores y etiquetas de solo lectura.
    const noControl = /moodTrackerCard|docFormatPill|priorityPill|statusPill|dayChip|repeatFieldset|ledgerTableWrapper|distractionBox|moodCard|energyMeterBox|\.actions\b|searchHeader|localDbBadge|searchShortcut|monogram|moreMenu\b|priorityCheckbox|moodSelector|folderTabCount|folderTabTop|chip\b|[Bb]adge/;

    const offenders: string[] = [];
    for (const file of walk(componentsDir)) {
      for (const chunk of readFileSync(file, 'utf8').split('}')) {
        const open = chunk.lastIndexOf('{');
        if (open < 0) continue;
        const selector = chunk.slice(0, open).replace(/\/\*[\s\S]*?\*\//g, '').trim().split('\n').pop()!.trim().replace(/\s+/g, ' ');
        if (!control.test(selector) || noControl.test(selector) || /:(hover|focus|active|disabled|checked)|::|@/.test(selector)) continue;
        const usesHairline = chunk
          .slice(open + 1)
          .split(';')
          .some(l => /^\s*border(-color)?\s*:/.test(l) && /hairline/.test(l) && !/dashed|none/.test(l));
        if (usesHairline) offenders.push(`${path.relative(componentsDir, file)} ${selector}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('Tema oscuro (DESIGN.md §7.4)', () => {
  // El tema oscuro vive en dos bloques de src/index.css: la elección manual (data-theme) y la preferencia del sistema.
  const inicioManual = tokensCss.indexOf(':root[data-theme="dark"]');
  const inicioSistema = tokensCss.indexOf('@media (prefers-color-scheme: dark)');
  const manual = tokensCss.slice(inicioManual, inicioSistema);
  const sistema = tokensCss.slice(inicioSistema, tokensCss.indexOf('*, *::before, *::after {'));
  const declaraciones = (bloque: string) => [...bloque.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(m => `${m[1]}: ${m[2].trim()}`).sort((a, b) => a.localeCompare(b));
  const oscuro = (name: string): string => {
    const m = manual.match(new RegExp(String.raw`--${name}:\s*(#[0-9a-fA-F]{6})`));
    if (!m) throw new Error(`token oscuro --${name} no encontrado`);
    return m[1];
  };

  // Los porcentajes de mezcla salen del propio CSS oscuro: así la prueba mide la superficie que se pinta y no la del tema claro.
  const esquina = Number(manual.match(/--papel-intensidad-esquina:\s*(\d+)%/)![1]);
  const mezclaClara = Number(manual.match(/--superficie-pizarra:[^;]*?var\(--papel-pizarra\) (\d+)%/)![1]);
  const superficies = (): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const n of ['color-canvas', 'bg-card', 'color-surface-soft', 'color-surface-card', 'color-surface-warm', 'color-surface-cream-strong', 'color-surface-bright']) out[n] = oscuro(n);
    for (const t of TINTES) {
      const tinte = oscuro(`papel-${t}`);
      out[`papel-${t}`] = tinte;
      out[`papel-${t} al ${mezclaClara} %`] = mixHex(tinte, mezclaClara, oscuro('bg-card'));
      out[`esquina de papel-${t}`] = mixHex(oscuro(`papel-${t}-fuerte`), esquina, tinte);
    }
    return out;
  };

  it('los dos bloques (elección manual y preferencia del sistema) declaran exactamente lo mismo', () => {
    expect(declaraciones(sistema)).toEqual(declaraciones(manual));
  });

  it('se activa con data-theme="dark" o con el sistema, y data-force-light lo desactiva', () => {
    expect(manual).toMatch(/^:root\[data-theme="dark"\]:not\(\[data-force-light\]\)/);
    expect(sistema).toContain(':root:not([data-theme="light"]):not([data-force-light])');
  });

  it.each(['color-ink', 'color-body', 'color-muted', 'color-text-success', 'color-text-teal', 'color-text-amber', 'color-text-error', 'color-text-primary'])(
    '--%s oscuro alcanza 4.5:1 sobre las superficies y los tintes oscuros',
    name => {
      for (const [superficie, bg] of Object.entries(superficies())) {
        expect(ratio(oscuro(name), bg), `--${name} (${oscuro(name)}) sobre ${superficie} (${bg})`).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  it.each(['papel-texto-suave', 'papel-texto-exito', 'papel-texto-turquesa', 'papel-texto-ambar', 'papel-texto-magenta', 'papel-texto-error'])(
    '--%s oscuro alcanza 4.5:1 sobre los tintes del Papel y su esquina',
    name => {
      for (const t of TINTES) {
        const tinte = oscuro(`papel-${t}`);
        for (const bg of [tinte, mixHex(oscuro(`papel-${t}-fuerte`), esquina, tinte)]) {
          expect(ratio(oscuro(name), bg), `--${name} (${oscuro(name)}) sobre papel-${t} (${bg})`).toBeGreaterThanOrEqual(4.5);
        }
      }
    },
  );

  it('el borde de control y el anillo de foco oscuros alcanzan 3:1 sobre toda superficie', () => {
    for (const [superficie, bg] of Object.entries(superficies())) {
      expect(ratio(oscuro('color-border-control'), bg), `borde sobre ${superficie}`).toBeGreaterThanOrEqual(3);
      expect(ratio(oscuro('color-focus'), bg), `foco sobre ${superficie}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('el relleno magenta de los botones no cambia y su texto blanco sigue en 4.5:1 o más', () => {
    expect(manual).not.toMatch(/--color-primary:/);
    expect(ratio(token('color-on-primary'), token('color-primary'))).toBeGreaterThanOrEqual(4.5);
  });

  // Paleta aprobada del modo oscuro (DESIGN.md §7.4): cada módulo conserva su matiz y no se desliza al marrón o gris.
  const PALETA_OSCURA: Record<string, string> = {
    arena: '#403528', pizarra: '#263F69', salvia: '#214934', terracota: '#5B3029', ambar: '#594314', rosa: '#57304F', turquesa: '#164E52',
  };
  it.each(Object.entries(PALETA_OSCURA))('papel-%s oscuro es %s', (t, hex) => {
    expect(oscuro(`papel-${t}`).toUpperCase()).toBe(hex);
  });

  const hsl = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    let h = 0;
    if (d !== 0) {
      let sector: number;
      if (max === r) sector = ((g - b) / d + 6) % 6;
      else if (max === g) sector = (b - r) / d + 2;
      else sector = (r - g) / d + 4;
      h = sector * 60;
    }
    return { h, s, l };
  };
  it.each(['pizarra', 'salvia', 'terracota', 'ambar', 'rosa', 'turquesa'])(
    'la superficie oscura de %s conserva el cromatismo del módulo (saturación HSL de 25 % o más y su matiz)',
    t => {
      const matiz = hsl(oscuro(`papel-${t}`)).h;
      const mezclaFinal = Number(manual.match(new RegExp(String.raw`--superficie-${t}:[^;]*?var\(--papel-${t}\) \d+%[^;]*?var\(--papel-${t}\) (\d+)%`))![1]);
      for (const [pct, minimo] of [[mezclaClara, 0.25], [mezclaFinal, 0.18]]) {
        const c = hsl(mixHex(oscuro(`papel-${t}`), pct, oscuro('bg-card')));
        expect(c.s, `${t} al ${pct} %`).toBeGreaterThanOrEqual(minimo);
        expect(Math.abs(c.h - matiz), `${t} al ${pct} %: matiz`).toBeLessThanOrEqual(20);
      }
    },
  );
  it('el esquema de superficies oscuras de Arena no es gris: conserva matiz cálido', () => {
    const c = hsl(mixHex(oscuro('papel-arena'), mezclaClara, oscuro('bg-card')));
    expect(c.h).toBeGreaterThanOrEqual(25);
    expect(c.h).toBeLessThanOrEqual(50);
  });

  it('los siete tintes oscuros siguen distinguiéndose entre sí (distancia RGB de 15 o más)', () => {
    const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const tintes = TINTES.map(t => ({ t, rgb: rgb(oscuro(`papel-${t}`)) }));
    for (let i = 0; i < tintes.length; i++) {
      for (const b of tintes.slice(i + 1)) {
        const d = Math.hypot(...tintes[i].rgb.map((c, k) => c - b.rgb[k]));
        expect(d, `${tintes[i].t} contra ${b.t}`).toBeGreaterThanOrEqual(15);
      }
    }
  });
});
