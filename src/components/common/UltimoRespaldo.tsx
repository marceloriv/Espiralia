import React from 'react';
import styles from './UltimoRespaldo.module.css';

const enPalabras = (iso: string) =>
  new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });

/** Cuándo se descargó el último respaldo del perfil y qué se arriesga sin él. */
export const UltimoRespaldo: React.FC<{ fecha: string | null }> = ({ fecha }) => (
  <p className={styles.aviso}>
    {fecha
      ? `Último respaldo descargado: ${enPalabras(fecha)}.`
      : 'Aún no has descargado un respaldo de este perfil en este navegador.'}{' '}
    Si borras los datos del navegador, se pierde todo lo que no esté en un respaldo.
  </p>
);
