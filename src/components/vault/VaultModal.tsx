import React, { useEffect, useRef, useState } from 'react';
import { Download, Upload, X, Lock, CheckCircle2, AlertTriangle } from 'lucide-react';
import { sileo } from 'sileo';
import type { Profile } from '../../types';
import { VaultService } from '../../services/vaultService';
import { confirmar } from '../../utils/confirmar';
import { downloadFile } from '../../utils/downloadFile';
import { useDialogFocus } from '../../utils/useDialogFocus';
import { encryptBackup, decryptBackup, isVaultEnvelope, type ProfileBackup, type EncryptedVaultEnvelope } from '../../services/vaultCrypto';
import styles from './VaultModal.module.css';
import { useEscapeKey } from '../../utils/useEscapeKey';

interface VaultModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: Profile;
  onProfileRestored?: (profile: Profile) => void;
}

type TabType = 'export' | 'import';

const VaultModalContent: React.FC<Omit<VaultModalProps, 'isOpen'>> = ({
  onClose,
  profile,
  onProfileRestored,
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('export');

  // Export State
  const [isEncrypted, setIsEncrypted] = useState(false);
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportStats] = useState<ProfileBackup | null>(() => {
    try {
      return VaultService.exportProfile(profile.id);
    } catch {
      return null;
    }
  });

  // Import State
  const [loadedBackup, setLoadedBackup] = useState<ProfileBackup | null>(null);
  const [pendingEnvelope, setPendingEnvelope] = useState<EncryptedVaultEnvelope | null>(null);
  const [decryptPassphrase, setDecryptPassphrase] = useState('');
  const [restoreMode, setRestoreMode] = useState<'overwrite' | 'new_profile'>('new_profile');
  const [isRestoring, setIsRestoring] = useState(false);
  // Respaldo por el que se está preguntando: el aviso sigue visible si se cierra el modal o se cambia la elección.
  const awaitingRef = useRef<ProfileBackup | null>(null);
  useEffect(() => () => {
    awaitingRef.current = null;
  }, []);
  const [importError, setImportError] = useState<string | null>(null);

  const dialogRef = useDialogFocus();
  // Cerrar a media restauración escondería el resultado.
  const close = () => {
    if (!isRestoring) onClose();
  };
  useEscapeKey(close);

  const handleExport = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setExportError(null);
    if (!exportStats) return;

    if (isEncrypted) {
      if (passphrase.length < 6) {
        setExportError('La contraseña debe tener al menos 6 caracteres.');
        return;
      }
      if (passphrase !== confirmPassphrase) {
        setExportError('Las contraseñas no coinciden.');
        return;
      }
    }

    // Los PDF de Carpetas se leen al exportar (IndexedDB es asíncrono); si fallan, el respaldo sale sin ellos y se avisa.
    let backup: ProfileBackup = exportStats;
    try {
      backup = await VaultService.exportProfileWithFiles(profile.id);
    } catch {
      sileo.error({ title: 'No se pudieron incluir los PDF en el respaldo', description: 'El resto de tus datos sí se exporta.' });
    }

    if (isEncrypted) {
      try {
        const envelope = await encryptBackup(backup, passphrase);
        const filename = VaultService.backupFilename(profile.name, 'vault');
        downloadFile(JSON.stringify(envelope, null, 2), filename, 'application/json');
        sileo.success({ title: 'Respaldo cifrado descargado', description: filename });
        onClose();
      } catch (err) {
        setExportError('Error al cifrar el respaldo: ' + (err as Error).message);
      }
    } else {
      const filename = VaultService.backupFilename(profile.name, 'json');
      downloadFile(JSON.stringify(backup, null, 2), filename, 'application/json');
      sileo.success({ title: 'Respaldo plano descargado', description: filename });
      onClose();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    setLoadedBackup(null);
    setPendingEnvelope(null);
    awaitingRef.current = null;

    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);

      if (isVaultEnvelope(parsed)) {
        setPendingEnvelope(parsed);
      } else if (VaultService.validateBackup(parsed)) {
        setLoadedBackup(parsed);
      } else {
        setImportError('El archivo seleccionado no es un respaldo válido de Espiralia.');
      }
    } catch {
      setImportError('No se pudo leer el archivo. Asegúrate de que sea un JSON válido.');
    }
  };

  const handleDecrypt = async () => {
    if (!pendingEnvelope || !decryptPassphrase) return;
    setImportError(null);

    try {
      const decrypted = await decryptBackup(pendingEnvelope, decryptPassphrase);
      if (VaultService.validateBackup(decrypted)) {
        setLoadedBackup(decrypted);
        setPendingEnvelope(null);
        sileo.success({ title: 'Archivo descifrado con éxito' });
      } else {
        setImportError('El archivo descifrado no contiene un esquema de respaldo válido.');
      }
    } catch (err) {
      setImportError((err as Error).message);
    }
  };

  const runRestore = async (backup: ProfileBackup, mode: 'overwrite' | 'new_profile') => {
    setIsRestoring(true);
    setImportError(null);
    try {
      const result = await VaultService.restore(backup, mode, profile.id);
      let pdfNote = '';
      if (result.filesError) pdfNote = ` Los PDF no se pudieron restaurar: ${result.filesError}`;
      else if (backup.files?.length) pdfNote = ` ${result.files} de ${backup.files.length} PDF restaurados.`;
      sileo.success({
        title: 'Restauración completada',
        description: `Se importaron datos para ${result.profile.name}.${pdfNote}`,
      });
      if (mode === 'overwrite') {
        onProfileRestored?.(result.profile);
      }
      onClose();
    } catch (err) {
      setImportError((err as Error).message);
      setIsRestoring(false);
    }
  };

  const handleRestore = () => {
    if (!loadedBackup) return;
    const backup = loadedBackup;
    if (restoreMode === 'new_profile') {
      void runRestore(backup, 'new_profile');
      return;
    }
    awaitingRef.current = backup;
    confirmar(
      `¿Sobrescribir el perfil "${profile.name}" con el respaldo? Se reemplazan su nombre, avatar, PIN, datos y PDF.`,
      () => {
        if (awaitingRef.current === backup) void runRestore(backup, 'overwrite');
      },
      'Sobrescribir',
    );
  };

  // Qué pasa con el PIN al sobrescribir, si cambia.
  const backupPin = loadedBackup?.profile.pinHash || loadedBackup?.profile.pin;
  let pinNotice = '';
  if (backupPin !== (profile.pinHash || profile.pin)) {
    pinNotice = backupPin ? ' El PIN pasará a ser el del respaldo.' : ' El respaldo no trae PIN: el perfil quedará sin PIN.';
  }

  return (
    /* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Velo interactivo de modal: role="presentation" evita rol interactivo en el backdrop */
    <div className={styles.modalOverlay} onClick={close} role="presentation">
      {/* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Contenedor interactivo de modal: role="presentation" evita rol interactivo en el wrapper */}
      <div className={styles.modalWrap} onClick={(e) => e.stopPropagation()} role="presentation">
        <div className={styles.washiTape} aria-hidden="true" />
        {/* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Modal custom con useDialogFocus; excluido de <dialog> nativo en doctor.config.json por compatibilidad jsdom */}
        <div
          ref={dialogRef}
          className={styles.modalBox}
          role="dialog"
          aria-modal="true"
          aria-labelledby="vault-modal-title"
        >
        <div className={styles.modalHeader}>
          <div>
            <h3 id="vault-modal-title" className={styles.modalTitle}>
              Bóveda Offline
            </h3>
            <p className={styles.modalSubtitle}>
              Exportación, restauración y cifrado seguro de datos personales
            </p>
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={close}
            aria-label="Cerrar modal de bóveda"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.tabs} role="tablist">
          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === 'export' ? styles.tabBtnActive : ''}`}
            onClick={() => setActiveTab('export')}
          >
            <Download size={16} aria-hidden="true" />
            <span>Exportar Respaldo</span>
          </button>
          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === 'import' ? styles.tabBtnActive : ''}`}
            onClick={() => setActiveTab('import')}
          >
            <Upload size={16} aria-hidden="true" />
            <span>Restaurar / Importar</span>
          </button>
        </div>

        {activeTab === 'export' ? (
          <form onSubmit={e => { void handleExport(e); }} className={styles.tabContent}>
            <div className={styles.infoCard}>
              <strong>Respaldo de datos de {profile.name}</strong>
              <div className={styles.infoGrid}>
                <span>Eventos: {exportStats?.events.length ?? 0}</span>
                <span>Bloques planner: {exportStats?.planner.length ?? 0}</span>
                <span>Metas semanales: {exportStats?.goals.length ?? 0}</span>
                <span>Tareas To-Do: {exportStats?.todos.length ?? 0}</span>
                <span>Notas & Reflexiones: {exportStats?.notes.length ?? 0}</span>
                <span>Carpetas temáticas: {exportStats?.folders.length ?? 0}</span>
                <span>Vínculos web: {exportStats?.links.length ?? 0}</span>
              </div>
            </div>

            <div className={styles.checkboxGroup}>
              <input
                id="vault-encrypt-toggle"
                type="checkbox"
                className={styles.checkbox}
                checked={isEncrypted}
                onChange={(e) => setIsEncrypted(e.target.checked)}
              />
              <label htmlFor="vault-encrypt-toggle" className={styles.label}>
                Cifrar archivo con contraseña (AES-GCM)
              </label>
            </div>

            {isEncrypted && (
              <>
                <div className={styles.formGroup}>
                  <label htmlFor="vault-passphrase" className={styles.label}>
                    Contraseña de cifrado
                  </label>
                  <input
                    id="vault-passphrase"
                    type="password"
                    className={styles.input}
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    placeholder="Mínimo 6 caracteres..."
                    required
                  />
                </div>

                <div className={styles.formGroup}>
                  <label htmlFor="vault-confirm-passphrase" className={styles.label}>
                    Confirmar contraseña
                  </label>
                  <input
                    id="vault-confirm-passphrase"
                    type="password"
                    className={styles.input}
                    value={confirmPassphrase}
                    onChange={(e) => {
                      setConfirmPassphrase(e.target.value);
                      setExportError(null);
                    }}
                    placeholder="Repite la contraseña..."
                    required
                  />
                </div>
              </>
            )}

            {exportError && (
              <div className={styles.alertBox} role="alert">
                <AlertTriangle size={16} aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 6 }} />
                <span>{exportError}</span>
              </div>
            )}

            <button type="submit" className={styles.btnPrimary}>
              <Download size={16} aria-hidden="true" />
              <span>Descargar Respaldo</span>
            </button>
          </form>
        ) : (
          <div className={styles.tabContent}>
            <div className={styles.formGroup}>
              <label htmlFor="vault-file-input" className={styles.label}>
                Seleccionar archivo de respaldo (.json o .vault)
              </label>
              <input
                id="vault-file-input"
                type="file"
                accept=".json,.vault"
                className={styles.input}
                onChange={e => { void handleFileChange(e); }}
              />
            </div>

            {importError && (
              <div className={styles.alertBox} role="alert">
                <AlertTriangle size={16} aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 6 }} />
                <span>{importError}</span>
              </div>
            )}

            {pendingEnvelope && (
              <div className={styles.infoCard}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                  <Lock size={16} color="var(--color-text-primary)" />
                  <strong>Archivo cifrado detectado</strong>
                </div>
                <p style={{ margin: '0 0 10px', fontSize: '0.8125rem' }}>
                  Este respaldo está protegido con AES-GCM. Ingresa la contraseña con la que fue creado:
                </p>
                <div className={styles.formGroup} style={{ marginBottom: 10 }}>
                  <input
                    type="password"
                    className={styles.input}
                    placeholder="Contraseña del respaldo..."
                    value={decryptPassphrase}
                    onChange={(e) => setDecryptPassphrase(e.target.value)}
                    aria-label="Contraseña del respaldo cifrado"
                  />
                </div>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  style={{ width: '100%' }}
                  onClick={() => { void handleDecrypt(); }}
                >
                  Descifrar y Cargar Datos
                </button>
              </div>
            )}

            {loadedBackup && (
              <div className={styles.infoCard}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                  <CheckCircle2 size={16} color="var(--color-success)" />
                  <strong>Respaldo válido: {loadedBackup.profile.name}</strong>
                </div>
                <div className={styles.infoGrid} style={{ marginBottom: 12 }}>
                  <span>Eventos: {loadedBackup.events.length}</span>
                  <span>Tareas: {loadedBackup.todos.length}</span>
                  <span>Notas: {loadedBackup.notes.length}</span>
                  <span>Carpetas: {loadedBackup.folders.length}</span>
                </div>

                <div className={styles.formGroup} style={{ gap: 8 }}>
                  <span className={styles.label}>Estrategia de restauración:</span>

                  <label className={styles.radioOption}>
                    <input
                      type="radio"
                      name="restore-mode"
                      value="overwrite"
                      checked={restoreMode === 'overwrite'}
                      onChange={() => setRestoreMode('overwrite')}
                    />
                    <span className={styles.radioOptionTitle}>
                      Sobrescribir datos en perfil actual ({profile.name})
                    </span>
                    <span className={styles.radioOptionDesc}>
                      Reemplaza el nombre, el avatar, el PIN, todos los datos y los PDF de este perfil por los del respaldo.
                      {!loadedBackup.files?.length && ' El respaldo no trae PDF: los PDF actuales se borrarán.'}
                      {pinNotice}
                    </span>
                  </label>

                  <label className={styles.radioOption}>
                    <input
                      type="radio"
                      name="restore-mode"
                      value="new_profile"
                      checked={restoreMode === 'new_profile'}
                      onChange={() => {
                        awaitingRef.current = null;
                        setRestoreMode('new_profile');
                      }}
                    />
                    <span className={styles.radioOptionTitle}>
                      Importar como nuevo perfil independiente
                    </span>
                    <span className={styles.radioOptionDesc}>
                      Crea un nuevo perfil en la lista manteniendo el perfil actual intacto.
                    </span>
                  </label>
                </div>

                <button
                  type="button"
                  className={styles.btnPrimary}
                  style={{ width: '100%', marginTop: 12 }}
                  onClick={handleRestore}
                  disabled={isRestoring}
                >
                  Restaurar Datos Ahora
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  </div>
);
};

export const VaultModal: React.FC<VaultModalProps> = (props) => {
  if (!props.isOpen) return null;
  return <VaultModalContent {...props} />;
};
