import { useCallback } from 'react';
import type { Note } from '../../types';
import { confirmar } from '../../utils/confirmar';
import { useSessionFilter } from '../../utils/sessionNavigation';

interface Pliego {
  title: string;
  content: string;
}

/** Lo que se guardaría de un borrador: un título en blanco conserva el que se muestra. */
const conTexto = <T extends Pliego>(shown: T, draft: Pliego | undefined): T =>
  draft ? { ...shown, title: draft.title.trim() || shown.title, content: draft.content } : shown;

/** Borradores de notas de la sesión, por destino. El modal de nota los comparte con el pliego. */
export const useNoteDrafts = () => {
  const [noteDrafts, setNoteDrafts] = useSessionFilter('noteDrafts', () => ({}));
  const draftOf = (key: string): Pliego | undefined => (Object.hasOwn(noteDrafts, key) ? noteDrafts[key] : undefined);

  const dropDraft = useCallback(
    (key: string) => setNoteDrafts(prev => Object.fromEntries(Object.entries(prev).filter(([k]) => k !== key))),
    [setNoteDrafts],
  );
  /** La nota como está quedando: con lo escrito en su borrador, si lo tiene. */
  const conBorrador = (note: Note | null): Note | null => note && conTexto(note, draftOf(note.id));

  return { setNoteDrafts, draftOf, dropDraft, conBorrador };
};

/** Borradores del pliego, uno por destino; "editando" es que exista el del destino visible. */
export const usePliegoDraft = (draftKey: string, shown: Pliego) => {
  const { setNoteDrafts, draftOf, dropDraft } = useNoteDrafts();
  const draft = draftOf(draftKey);

  const editDraft = (patch: Partial<Pliego>) =>
    setNoteDrafts(prev => ({ ...prev, [draftKey]: { ...prev[draftKey], ...patch } }));

  const toggleEdit = () => {
    if (!draft) {
      setNoteDrafts(prev => ({ ...prev, [draftKey]: shown }));
      return;
    }
    if (draft.title === shown.title && draft.content === shown.content) {
      dropDraft(draftKey);
      return;
    }
    confirmar('¿Descartar los cambios sin guardar de este pliego?', () => dropDraft(draftKey), 'Descartar');
  };

  // Lo que guardaría "Guardar Pliego".
  const toSave: Pliego = conTexto(shown, draft);

  return { draft, toSave, editDraft, toggleEdit, dropDraft };
};
