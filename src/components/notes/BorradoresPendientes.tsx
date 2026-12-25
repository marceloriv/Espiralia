import React from 'react';
import type { Note } from '../../types';
import { useNoteDrafts } from './usePliegoDraft';
import styles from './BorradoresPendientes.module.css';

interface Tomo {
  id: string;
  title: string;
  defaultTitle: string;
  defaultContent: string;
}

interface BorradoresPendientesProps {
  tomos: Tomo[];
  notes: Note[];
  tomoDe: (note: Note) => string;
  /** El destino que ya se está viendo no se anuncia. */
  visibleKey: string;
  onIr: (tomoId: string, noteId: string | null) => void;
}

export const BorradoresPendientes: React.FC<BorradoresPendientesProps> = ({ tomos, notes, tomoDe, visibleKey, onIr }) => {
  const { draftOf } = useNoteDrafts();
  // Se recorren los destinos que existen: el borrador de una nota borrada no aparece.
  const destinos = [
    ...tomos.map(t => ({
      key: `nuevo:${t.id}`, tomoId: t.id, noteId: null, etiqueta: `Hoja nueva de ${t.title}`,
      title: t.defaultTitle, content: t.defaultContent,
    })),
    ...notes.map(n => ({ key: n.id, tomoId: tomoDe(n), noteId: n.id, etiqueta: null, title: n.title, content: n.content })),
  ];
  const pendientes = destinos.flatMap(destino => {
    const draft = draftOf(destino.key);
    if (!draft || destino.key === visibleKey) return [];
    if (draft.title === destino.title && draft.content === destino.content) return [];
    return [{ ...destino, etiqueta: destino.etiqueta ?? (draft.title.trim() || destino.title) }];
  });

  if (pendientes.length === 0) return null;

  return (
    <section className={styles.fila} aria-label="Borradores sin guardar">
      <span className={styles.rotulo}>Borradores sin guardar:</span>
      {pendientes.map(p => (
        <button key={p.key} type="button" className={styles.borrador} onClick={() => onIr(p.tomoId, p.noteId)}>
          <span className={styles.nombre}>{p.etiqueta}</span>
        </button>
      ))}
    </section>
  );
};
