// Genera el Nautilus de origami del hero del Dashboard en CSS nativo (DESIGN.md §0.5).
// La geometría (scripts/nautilus-geometria.json) se calcó el 2026-11-16 de la ilustración de referencia aprobada por
// la persona dueña, con OpenCV: contornos exactos por color (crema, magenta, ojo, rubor), un corte recto por cada
// pliegue (segmentos detectados con LSD más los marcados a mano) y, por cara, el degradado lineal que mejor sigue su
// luz. El ojo y el rubor se recalcaron a 4x. Cada cara es una pieza con clip-path: polygon() en porcentajes, así
// escala con su contenedor, y lleva encima la fibra de papel (--fibra).
// Uso: node scripts/nautilus-css.mjs  (reescribe src/components/common/OrigamiNautilus.module.css y .tsx)
import { readFileSync, writeFileSync } from 'node:fs';

const { ancho: W, alto: H, piezas } = JSON.parse(readFileSync('scripts/nautilus-geometria.json', 'utf8'));

const pct = (v, total) => `${Math.round((v / total) * 10000) / 100}%`;
const polygon = (pts) => `polygon(${pts.map(([x, y]) => `${pct(x, W)} ${pct(y, H)}`).join(', ')})`;
// Degradado de luz de una cara: el ángulo y las paradas valen para la caja completa, que conserva la proporción del calco.
const degradado = (p) => (p.grad ? ` --g: linear-gradient(${p.grad[0]}deg, ${p.grad[1]} ${p.grad[2]}%, ${p.grad[3]} ${p.grad[4]}%);` : '');

const css = `/* Generado por scripts/nautilus-css.mjs desde scripts/nautilus-geometria.json: no editar a mano.
   Nautilus de origami del hero en CSS nativo (DESIGN.md §0.5): ${piezas.length} caras de papel recortadas con clip-path,
   con la fibra de papel (--fibra) encima. Colores propios de la ilustración, iguales en los dos temas. */
.nautilo {
  position: relative;
  aspect-ratio: ${W} / ${H};
  width: 100%;
}

.nautilo > span {
  position: absolute;
  inset: 0;
  /* --g es el degradado de luz de cada cara; las caras planas no lo definen. */
  background-image: var(--fibra), var(--g, none);
  background-size: 240px 240px, auto;
}

${piezas.map((p, k) => `.p${k} { clip-path: ${polygon(p.puntos)}; background-color: ${p.color};${degradado(p)} }`).join('\n')}

/* Sin recorte (alto contraste), las piezas taparían todo: el Nautilus se oculta. */
@media (forced-colors: active) {
  .nautilo {
    display: none;
  }
}
`;

const tsx = `// Generado por scripts/nautilus-css.mjs: no editar a mano.
import React from 'react';
import styles from './OrigamiNautilus.module.css';

/** Cantidad de caras de papel del Nautilus en CSS (una por polígono de scripts/nautilus-geometria.json). */
export const PIEZAS_NAUTILUS = ${piezas.length};

/**
 * Nautilus de origami dibujado solo con CSS (clip-path), sin imagen. Decorativo: queda fuera del árbol de accesibilidad.
 */
export const OrigamiNautilus: React.FC<{ className?: string }> = ({ className }) => (
  <div className={className ? \`\${styles.nautilo} \${className}\` : styles.nautilo} aria-hidden="true">
    {Array.from({ length: PIEZAS_NAUTILUS }, (_, k) => (
      <span key={k} className={styles[\`p\${k}\`]} />
    ))}
  </div>
);
`;

writeFileSync('src/components/common/OrigamiNautilus.module.css', css);
writeFileSync('src/components/common/OrigamiNautilus.tsx', tsx);
console.log(`${piezas.length} piezas escritas`);
