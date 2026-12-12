import React, { useState } from 'react';
import { sileo } from 'sileo';
import type { LinkItem, Folder } from '../../types';
import { normalizeWebUrl } from '../../services/vaultService';
import styles from './FolderModal.module.css';
import { useDialogFocus } from '../../utils/useDialogFocus';
import { useEscapeKey } from '../../utils/useEscapeKey';

interface LinkModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: { title: string; url: string; description?: string; folderId?: string }) => boolean | void;
  initialLink?: LinkItem | null;
  defaultFolderId?: string;
  folders?: Folder[];
}

const LinkModalContent: React.FC<Omit<LinkModalProps, 'isOpen'>> = ({
  onClose,
  onSave,
  initialLink,
  defaultFolderId,
  folders = [],
}) => {
  const [title, setTitle] = useState(() => initialLink?.title || '');
  const [url, setUrl] = useState(() => initialLink?.url || '');
  const [description, setDescription] = useState(() => initialLink?.description || '');
  const [folderId, setFolderId] = useState<string>(
    () => initialLink?.folderId || defaultFolderId || ''
  );

  const dialogRef = useDialogFocus();
  useEscapeKey(onClose);

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!title.trim() || !url.trim()) return;

    const sanitizedUrl = normalizeWebUrl(url);
    if (!sanitizedUrl) {
      sileo.error({ title: 'Solo se permiten enlaces web http o https' });
      return;
    }

    const ok = onSave({
      title: title.trim(),
      url: sanitizedUrl,
      description: description.trim() || undefined,
      folderId: folderId || undefined,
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
        aria-labelledby="link-modal-title"
      >
        <h3 id="link-modal-title" className={styles.modalTitle}>
          {initialLink ? 'Editar Vínculo' : 'Nuevo Vínculo o Documento Web'}
        </h3>

        <form onSubmit={handleSubmit}>
          <div className={styles.formGroup}>
            <label htmlFor="link-title" className={styles.label}>
              Título del enlace
            </label>
            <input
              id="link-title"
              type="text"
              className={styles.input}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej: Portal de la universidad, Recursos de estudio..."
              required
              autoFocus
            />
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="link-url" className={styles.label}>
              Dirección URL
            </label>
            <input
              id="link-url"
              type="text"
              className={styles.input}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://ejemplo.cl"
              required
            />
          </div>

          {folders.length > 0 && (
            <div className={styles.formGroup}>
              <label htmlFor="link-folder" className={styles.label}>
                Carpeta asociada
              </label>
              <select
                id="link-folder"
                className={styles.input}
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
            <label htmlFor="link-desc" className={styles.label}>
              Descripción (opcional)
            </label>
            <input
              id="link-desc"
              type="text"
              className={styles.input}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detalles sobre el uso o contenido de este link..."
            />
          </div>

          <div className={styles.modalActions}>
            <button type="button" className={styles.btnCancel} onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className={styles.btnSave}>
              Guardar Vínculo
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const LinkModal: React.FC<LinkModalProps> = (props) => {
  if (!props.isOpen) return null;
  return <LinkModalContent key={props.initialLink?.id || 'new'} {...props} />;
};
