import { useCallback } from 'react';
import { confirmar } from '../../utils/confirmar';
import { useSessionFilter } from '../../utils/sessionNavigation';

interface Pliego {
  title: string;
  content: string;
}

/** Borradores del pliego, uno por destino; "editando" es que exista el del destino visible. */
export const usePliegoDraft = (draftKey: string, shown: Pliego) => {
  const [noteDrafts, setNoteDrafts] = useSessionFilter('noteDrafts', () => ({}));
  const draft = Object.hasOwn(noteDrafts, draftKey) ? noteDrafts[draftKey] : undefined;

  const dropDraft = useCallback(
    (key: string) => setNoteDrafts(prev => Object.fromEntries(Object.entries(prev).filter(([k]) => k !== key))),
    [setNoteDrafts],
  );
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

  // Lo que guardaría "Guardar Pliego": un título en blanco conserva el que se muestra.
  const toSave: Pliego = draft ? { title: draft.title.trim() || shown.title, content: draft.content } : shown;

  return { draft, toSave, editDraft, toggleEdit, dropDraft };
};
