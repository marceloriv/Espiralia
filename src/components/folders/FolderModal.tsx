import React, { useState } from 'react';
import type { Folder } from '../../types';
import { useDialogFocus } from '../../utils/useDialogFocus';
import styles from './FolderModal.module.css';
import { useEscapeKey } from '../../utils/useEscapeKey';

const DEFAULT_COLORS = ['#7b8c9e', '#5a826d', '#8e1ea2', '#e8a55a', '#9c4a3b', '#8e8b82'];

interface FolderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: { name: string; color?: string }) => boolean | void;
  initialFolder?: Folder | null;
}

const FolderModalContent: React.FC<Omit<FolderModalProps, 'isOpen'>> = ({
  onClose,
  onSave,
  initialFolder,
}) => {
  const [name, setName] = useState(() => initialFolder?.name || '');
  const [color, setColor] = useState(() => initialFolder?.color || DEFAULT_COLORS[0]);

  const dialogRef = useDialogFocus();
  useEscapeKey(onClose);

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!name.trim()) return;
    const ok = onSave({
      name: name.trim(),
      color,
    });
    if (ok !== false) onClose();
  };

  return (
    /* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Velo interactivo de modal: role="presentation" evita rol interactivo en el backdrop */
    <div className={styles.modalOverlay} onClick={e => { if (e.target === e.currentTarget) onClose(); }} role="presentation">
      {/* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Modal custom con useDialogFocus; excluido de <dialog> nativo en doctor.config.json por compatibilidad jsdom */}
      <div
        ref={dialogRef}
        className={styles.modalBox}
        role="dialog"
        aria-modal="true"
        aria-labelledby="folder-modal-title"
      >
        <h3 id="folder-modal-title" className={styles.modalTitle}>
          {initialFolder ? 'Editar Carpeta' : 'Nueva Carpeta'}
        </h3>

        <form onSubmit={handleSubmit}>
          <div className={styles.formGroup}>
            <label htmlFor="folder-name" className={styles.label}>
              Nombre de la carpeta
            </label>
            <input
              id="folder-name"
              type="text"
              className={styles.input}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Proyectos, Universidad..."
              required
              autoFocus
            />
          </div>

          {/* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Selector visual de paleta de colores en modal sin bordes de fieldset */}
          <div className={styles.formGroup} role="group" aria-labelledby="folder-color-label">
            <span id="folder-color-label" className={styles.label}>Color identificador</span>
            <div className={styles.colorPickerRow}>
              {DEFAULT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`${styles.colorOption} ${color === c ? styles.colorOptionSelected : ''}`}
                  style={{ backgroundColor: c }}
                  onClick={() => setColor(c)}
                  aria-label={`Color ${c}`}
                  aria-pressed={color === c}
                />
              ))}
            </div>
          </div>

          <div className={styles.modalActions}>
            <button type="button" className={styles.btnCancel} onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className={styles.btnSave}>
              Guardar Carpeta
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const FolderModal: React.FC<FolderModalProps> = (props) => {
  if (!props.isOpen) return null;
  return <FolderModalContent key={props.initialFolder?.id || 'new'} {...props} />;
};
