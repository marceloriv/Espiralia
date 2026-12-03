// Generado por scripts/nautilus-css.mjs: no editar a mano.
import React from 'react';
import styles from './OrigamiNautilus.module.css';

/** Cantidad de caras de papel del Nautilus en CSS (una por polígono de scripts/nautilus-geometria.json). */
export const PIEZAS_NAUTILUS = 67;

/**
 * Nautilus de origami dibujado solo con CSS (clip-path), sin imagen. Decorativo: queda fuera del árbol de accesibilidad.
 */
export const OrigamiNautilus: React.FC<{ className?: string }> = ({ className }) => (
  <div className={className ? `${styles.nautilo} ${className}` : styles.nautilo} aria-hidden="true">
    {Array.from({ length: PIEZAS_NAUTILUS }, (_, k) => (
      <span key={k} className={styles[`p${k}`]} />
    ))}
  </div>
);
