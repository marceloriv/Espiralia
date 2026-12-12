import React, { useState, useRef } from 'react';
import type { Note, Folder } from '../../types';
import { countWords, getCategoryRibbonColor } from '../../utils/bujoFormatter';
import { useDialogFocus } from '../../utils/useDialogFocus';
import styles from './NoteModal.module.css';
import { useEscapeKey } from '../../utils/useEscapeKey';

interface NoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (noteData: {
    title: string;
    content: string;
    isReflection: boolean;
    folderId?: string;
    tags: string[];
  }) => boolean | void;
  initialNote?: Note | null;
  folders?: Folder[];
}

const NoteModalContent: React.FC<Omit<NoteModalProps, 'isOpen'>> = ({
  onClose,
  onSave,
  initialNote,
  folders = [],
}) => {
  const [title, setTitle] = useState(() => initialNote?.title || '');
  const [content, setContent] = useState(() => initialNote?.content || '');
  const [isReflection, setIsReflection] = useState(() => Boolean(initialNote?.isReflection));
  const [folderId, setFolderId] = useState<string>(() => initialNote?.folderId || '');
  const [tagsStr, setTagsStr] = useState(() => (initialNote?.tags || []).join(', '));

  const dialogRef = useDialogFocus();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  useEscapeKey(onClose);

  const tags = tagsStr
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  const ribbonColor = getCategoryRibbonColor(isReflection, tags);
  const wordCount = countWords(content);

  const handleInsertSnippet = (snippet: string) => {
    const textarea = textareaRef.current;
    if (!textarea) {
      setContent((prev) => (prev ? `${prev}${snippet}` : snippet));
      return;
    }

    const isTextareaFocused = document.activeElement === textarea;
    let start = content.length;
    if (isTextareaFocused && textarea.selectionStart !== null) {
      start = textarea.selectionStart;
    } else if (textarea.selectionStart && textarea.selectionStart > 0) {
      start = textarea.selectionStart;
    }
    let end = content.length;
    if (isTextareaFocused && textarea.selectionEnd !== null) {
      end = textarea.selectionEnd;
    } else if (textarea.selectionEnd && textarea.selectionEnd > 0) {
      end = textarea.selectionEnd;
    }

    const next = content.slice(0, start) + snippet + content.slice(end);
    setContent(next);

    const newPos = start + snippet.length;
    setTimeout(() => {
      textarea.focus();
      try {
        textarea.setSelectionRange(newPos, newPos);
      } catch {
        // Ignorar en entornos de test si setSelectionRange no está emulado
      }
    }, 0);
  };

  const handleInsertSection = () => {
    handleInsertSnippet('\n§ Nueva Sección\n');
  };

  const handleInsertBox = () => {
    handleInsertSnippet('\n[caja: Hito / Recuadro | Detalle]\n');
  };

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!title.trim()) return;

    const ok = onSave({
      title: title.trim(),
      content,
      isReflection,
      folderId: folderId || undefined,
      tags,
    });
    if (ok !== false) onClose();
  };

  return (
    /* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Velo interactivo de modal: role="presentation" evita rol interactivo en el backdrop */
    <div className={styles.modalOverlay} onClick={onClose} role="presentation">
      {/* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Modal custom con useDialogFocus; excluido de <dialog> nativo en doctor.config.json por compatibilidad jsdom */}
      <div
        ref={dialogRef}
        className={styles.modalBox}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="note-modal-title"
      >
        <div
          className={styles.ribbon}
          style={{ backgroundColor: ribbonColor }}
          data-testid="bujo-ribbon"
          aria-hidden="true"
        />

        <h3 id="note-modal-title" className={styles.modalTitle}>
          {initialNote ? 'Editar Nota' : 'Nueva Nota o Reflexión'}
        </h3>

        <form onSubmit={handleSubmit}>
          <div className={styles.formGroup}>
            <label htmlFor="note-title" className={styles.label}>
              Título
            </label>
            <input
              id="note-title"
              type="text"
              className={styles.input}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej: Reflexión sobre sesión o apunte de clase..."
              required
              autoFocus
            />
          </div>

          <div className={styles.checkboxGroup}>
            <input
              id="note-is-reflection"
              type="checkbox"
              className={styles.checkbox}
              checked={isReflection}
              onChange={(e) => setIsReflection(e.target.checked)}
            />
            <label htmlFor="note-is-reflection" className={styles.checkboxLabel}>
              Marcar como reflexión de diario (para proceso terapéutico y autorregulación)
            </label>
          </div>

          {folders.length > 0 && (
            <div className={styles.formGroup}>
              <label htmlFor="note-folder" className={styles.label}>
                Carpeta temática (opcional)
              </label>
              <select
                id="note-folder"
                className={styles.select}
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
              >
                <option value="">Sin carpeta</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className={styles.formGroup}>
            <div className={styles.contentHeader}>
              <label htmlFor="note-content" className={styles.label}>
                Contenido
              </label>
              <div className={styles.syntaxHelpers}>
                <button
                  type="button"
                  className={styles.helperBtn}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleInsertSection}
                >
                  + § Sección
                </button>
                <button
                  type="button"
                  className={styles.helperBtn}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleInsertBox}
                >
                  + Caja/Hito
                </button>
              </div>
            </div>
            <textarea
              id="note-content"
              ref={textareaRef}
              className={styles.textarea}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Escribe tus pensamientos, notas de estudio o reflexiones aquí sin límite de longitud..."
            />
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="note-tags" className={styles.label}>
              Etiquetas (opcional, separadas por coma)
            </label>
            <input
              id="note-tags"
              type="text"
              className={styles.input}
              value={tagsStr}
              onChange={(e) => setTagsStr(e.target.value)}
              placeholder="ansiedad, respiración, universidad"
            />
          </div>

          <div className={styles.modalFooter}>
            <div className={styles.modalStatusBar} data-testid="modal-status-bar">
              <span className={styles.wordCounter} data-testid="note-word-count">
                {wordCount} {wordCount === 1 ? 'palabra' : 'palabras'}
              </span>
            </div>

            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.btnCancel}
                onClick={onClose}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className={styles.btnSave}
              >
                Guardar Nota
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export const NoteModal: React.FC<NoteModalProps> = (props) => {
  if (!props.isOpen) return null;
  return <NoteModalContent {...props} key={props.initialNote?.id || 'new'} />;
};
