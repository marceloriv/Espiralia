import React, { useState } from 'react';
import { useEscapeKey } from '../../utils/useEscapeKey';
import { Lock, Shield, ShieldAlert, ShieldCheck, Trash2, Unlock, X } from 'lucide-react';
import { sileo } from 'sileo';
import type { Profile } from '../../types';
import { PIN_PATTERN, isPinProtected } from '../../services/pinHash';
import { updateProfilePin, removeProfilePin, deleteProfileData, renameProfile } from '../../services/profileOperations';
import { useDialogFocus } from '../../utils/useDialogFocus';
import styles from './ProfileSettingsModal.module.css';

export interface ProfileSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: Profile;
  onProfileUpdated: (updatedProfile: Profile) => void;
  onProfileDeleted?: () => void;
}

const ProfileSettingsModalContent: React.FC<Omit<ProfileSettingsModalProps, 'isOpen'>> = ({
  onClose,
  profile,
  onProfileUpdated,
  onProfileDeleted,
}) => {
  const protectedPin = isPinProtected(profile);

  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [removeCurrentPin, setRemoveCurrentPin] = useState('');
  const [confirmName, setConfirmName] = useState('');
  const [deletePin, setDeletePin] = useState('');
  const [newName, setNewName] = useState(profile.name);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const dialogRef = useDialogFocus();
  useEscapeKey(onClose);

  const handleRename = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const res = renameProfile(profile, newName);
    if (!res.success || !res.updated) {
      sileo.error({ title: res.error || 'No se pudo cambiar el nombre' });
      return;
    }
    sileo.success({ title: 'Nombre del perfil actualizado' });
    onProfileUpdated(res.updated);
  };

  const handleSetOrChangePin = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!PIN_PATTERN.test(newPin)) {
      sileo.error({ title: 'El PIN debe tener entre 4 y 6 dígitos numéricos' });
      return;
    }

    if (newPin !== confirmPin) {
      sileo.error({ title: 'La confirmación del PIN no coincide' });
      return;
    }

    setIsSubmitting(true);
    updateProfilePin(profile, newPin, protectedPin ? currentPin : undefined)
      .then(res => {
        setIsSubmitting(false);
        if (!res.success || !res.updated) {
          sileo.error({ title: res.error || 'Error al procesar el PIN criptográfico' });
          return;
        }

        sileo.success({ title: protectedPin ? 'PIN actualizado con éxito' : 'PIN configurado con éxito' });
        onProfileUpdated(res.updated);
        setCurrentPin('');
        setNewPin('');
        setConfirmPin('');
        onClose();
      })
      .catch(() => {
        setIsSubmitting(false);
        sileo.error({ title: 'Error al procesar el PIN criptográfico' });
      });
  };

  const handleRemovePin = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!removeCurrentPin) {
      sileo.error({ title: 'Ingresa tu PIN actual para confirmar' });
      return;
    }

    setIsSubmitting(true);
    removeProfilePin(profile, removeCurrentPin)
      .then(res => {
        setIsSubmitting(false);
        if (!res.success || !res.updated) {
          sileo.error({ title: res.error || 'Error al remover el PIN' });
          return;
        }

        sileo.success({ title: 'PIN eliminado. Perfil ahora en acceso libre' });
        onProfileUpdated(res.updated);
        setRemoveCurrentPin('');
        onClose();
      })
      .catch(() => {
        setIsSubmitting(false);
        sileo.error({ title: 'Error al remover el PIN' });
      });
  };

  const handleDeleteProfile = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (confirmName.trim() !== profile.name) return;

    setIsSubmitting(true);
    deleteProfileData(profile, deletePin)
      .then(res => {
        setIsSubmitting(false);
        if (!res.success) {
          sileo.error({ title: res.error || 'Error al eliminar el perfil' });
          return;
        }

        sileo.success({ title: 'Perfil eliminado' });
        onProfileDeleted?.();
        onClose();
      })
      .catch(() => {
        setIsSubmitting(false);
        sileo.error({ title: 'Error al eliminar el perfil' });
      });
  };

  return (
    /* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Velo interactivo de modal: role="presentation" evita rol interactivo en el backdrop */
    <div className={styles.backdrop} role="presentation" onClick={e => e.target === e.currentTarget && onClose()}>
      {/* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Contenedor interactivo de modal: role="presentation" evita rol interactivo en el wrapper */}
      <div className={styles.modalWrap} role="presentation" onClick={e => e.target === e.currentTarget && onClose()}>
        <div className={styles.washiTape} aria-hidden="true" />
        {/* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Modal custom con useDialogFocus; excluido de <dialog> nativo en doctor.config.json por compatibilidad jsdom */}
        <div
          ref={dialogRef}
          className={styles.modal}
          role="dialog"
          aria-modal="true"
          aria-labelledby="profile-settings-modal-title"
        >
        <div className={styles.header}>
          <div className={styles.titleGroup}>
            <span className={styles.iconWrap} aria-hidden="true">
              <Shield size={18} />
            </span>
            <h2 id="profile-settings-modal-title" className={styles.title}>
              Ajustes de Perfil & PIN
            </h2>
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Cerrar ventana de ajustes"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.body}>
          <div className={styles.profileCard}>
            <div className={styles.avatar}>{profile.avatar || profile.name.charAt(0).toUpperCase()}</div>
            <div className={styles.profileMeta}>
              <span className={styles.profileName}>{profile.name}</span>
              <span className={`${styles.statusBadge} ${protectedPin ? styles.statusProtected : styles.statusFree}`}>
                {protectedPin ? (
                  <>
                    <ShieldCheck size={14} aria-hidden="true" />
                    <span>Protegido con PIN local</span>
                  </>
                ) : (
                  <>
                    <Unlock size={14} aria-hidden="true" />
                    <span>Acceso libre (sin PIN)</span>
                  </>
                )}
              </span>
            </div>
          </div>

          <section className={styles.section} aria-labelledby="settings-name-form-title">
            <h3 id="settings-name-form-title" className={styles.sectionTitle}>
              Nombre del perfil
            </h3>
            <form onSubmit={handleRename} className={styles.form}>
              <div className={styles.field}>
                <label htmlFor="settings-name" className={styles.label}>
                  Nombre
                </label>
                <input
                  id="settings-name"
                  name="settingsName"
                  type="text"
                  autoComplete="off"
                  className={styles.input}
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className={styles.submitBtn} disabled={newName.trim() === profile.name}>
                <span>Guardar nombre</span>
              </button>
            </form>
          </section>

          <section className={styles.section} aria-labelledby="settings-pin-form-title">
            <h3 id="settings-pin-form-title" className={styles.sectionTitle}>
              {protectedPin ? 'Modificar PIN de acceso' : 'Proteger perfil con PIN'}
            </h3>
            <form onSubmit={handleSetOrChangePin} className={styles.form}>
              {protectedPin && (
                <div className={styles.field}>
                  <label htmlFor="settings-current-pin" className={styles.label}>
                    PIN actual
                  </label>
                  <input
                    id="settings-current-pin"
                    name="settingsCurrentPin"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    className={styles.input}
                    placeholder="••••"
                    value={currentPin}
                    onChange={e => setCurrentPin(e.target.value)}
                    required
                  />
                </div>
              )}

              <div className={styles.field}>
                <label htmlFor="settings-new-pin" className={styles.label}>
                  Nuevo PIN (4 a 6 dígitos)
                </label>
                <input
                  id="settings-new-pin"
                  name="settingsNewPin"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  className={styles.input}
                  placeholder="••••"
                  value={newPin}
                  onChange={e => setNewPin(e.target.value)}
                  required
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="settings-confirm-pin" className={styles.label}>
                  Confirmar nuevo PIN
                </label>
                <input
                  id="settings-confirm-pin"
                  name="settingsConfirmPin"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  className={styles.input}
                  placeholder="••••"
                  value={confirmPin}
                  onChange={e => setConfirmPin(e.target.value)}
                  required
                />
              </div>

              <button type="submit" className={styles.submitBtn} disabled={isSubmitting}>
                <Lock size={16} aria-hidden="true" />
                <span>{protectedPin ? 'Actualizar PIN' : 'Fijar PIN'}</span>
              </button>
            </form>
          </section>

          {protectedPin && (
            <section className={styles.dangerSection} aria-labelledby="settings-danger-title">
              <h3 id="settings-danger-title" className={styles.sectionTitle}>
                Remover protección
              </h3>
              <form onSubmit={handleRemovePin} className={styles.form}>
                <div className={styles.field}>
                  <label htmlFor="settings-remove-pin" className={styles.label}>
                    PIN actual para confirmar
                  </label>
                  <input
                    id="settings-remove-pin"
                    name="settingsRemovePin"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    className={styles.input}
                    placeholder="••••"
                    value={removeCurrentPin}
                    onChange={e => setRemoveCurrentPin(e.target.value)}
                    required
                  />
                </div>
                <button type="submit" className={styles.dangerBtn} disabled={isSubmitting}>
                  <ShieldAlert size={16} aria-hidden="true" />
                  <span>Quitar PIN y dejar acceso libre</span>
                </button>
              </form>
            </section>
          )}

          <section className={styles.dangerSection} aria-labelledby="settings-delete-title">
            <h3 id="settings-delete-title" className={styles.sectionTitle}>
              Eliminar perfil
            </h3>
            <p className={styles.label}>
              Se borran el perfil y todas sus tareas, eventos, bloques, notas y carpetas de este navegador. No se puede
              deshacer. Exporta un respaldo desde Bóveda Offline antes de continuar.
            </p>
            <form onSubmit={handleDeleteProfile} className={styles.form}>
              <div className={styles.field}>
                <label htmlFor="settings-delete-name" className={styles.label}>
                  Escribe el nombre del perfil para confirmar
                </label>
                <input
                  id="settings-delete-name"
                  name="settingsDeleteName"
                  type="text"
                  autoComplete="off"
                  className={styles.input}
                  placeholder={profile.name}
                  value={confirmName}
                  onChange={e => setConfirmName(e.target.value)}
                />
              </div>
              {protectedPin && (
                <div className={styles.field}>
                  <label htmlFor="settings-delete-pin" className={styles.label}>
                    PIN actual para eliminar
                  </label>
                  <input
                    id="settings-delete-pin"
                    name="settingsDeletePin"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    className={styles.input}
                    placeholder="••••"
                    value={deletePin}
                    onChange={e => setDeletePin(e.target.value)}
                    required
                  />
                </div>
              )}
              <button
                type="submit"
                className={styles.dangerBtn}
                disabled={isSubmitting || confirmName.trim() !== profile.name}
              >
                <Trash2 size={16} aria-hidden="true" />
                <span>Eliminar perfil y sus datos</span>
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  </div>
);
};

export const ProfileSettingsModal: React.FC<ProfileSettingsModalProps> = (props) => {
  if (!props.isOpen) return null;
  return <ProfileSettingsModalContent key={`${props.profile.id}:${props.profile.name}`} {...props} />;
};
