import React from 'react';
import type { Profile } from '../../types';
import styles from '../ProfileGateView.module.css';

interface DialogoPinProps {
  dialogRef: React.RefObject<HTMLDivElement | null>;
  inputRef: React.RefObject<HTMLInputElement | null>;
  profile: Profile;
  exporting: boolean;
  /** Queda otro protegido detrás: cerrar solo salta este. */
  hayMas: boolean;
  pinInput: string;
  pinError: boolean;
  busy: boolean;
  onPinChange: (pin: string) => void;
  onSubmit: (e: React.SyntheticEvent) => void;
  onClose: () => void;
}

/** Pide el PIN de un perfil, para desbloquearlo o para exportarlo. */
export const DialogoPin: React.FC<DialogoPinProps> = ({
  dialogRef, inputRef, profile, exporting, hayMas, pinInput, pinError, busy, onPinChange, onSubmit, onClose,
}) => (
  /* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Modal custom con useDialogFocus; excluido de <dialog> nativo en doctor.config.json por compatibilidad jsdom */
  <div
    ref={dialogRef}
    className={styles.modalBackdrop}
    role="dialog"
    aria-modal="true"
    aria-labelledby="verify-pin-title"
  >
    <div className={styles.modalBox}>
      <h3 id="verify-pin-title" className={styles.cardHeading}>{exporting ? 'PIN para exportar' : 'Ingresa tu PIN'}</h3>
      <p className={styles.brandSubtitle} style={{ textAlign: 'center', marginBottom: 16 }}>
        Perfil: {profile.name}
      </p>

      {/* Indicador visual de la cerradura de combinación: refleja el input real, 4 casillas y hasta 6. */}
      <div className={styles.combinationLockFrame} aria-hidden="true">
        <div className={styles.tumblerNotchTop} />
        <div className={styles.pinBoxes}>
          {Array.from({ length: Math.min(6, Math.max(4, pinInput.length)) }, (_, i) => (
            <div key={i} className={styles.pinBox}>
              {pinInput[i] ? '●' : ''}
            </div>
          ))}
        </div>
        <div className={styles.tumblerNotchBottom} />
      </div>

      <form onSubmit={onSubmit}>
        <div className={styles.formGroup}>
          <label htmlFor="verify-pin-input" className={styles.formLabel}>
            PIN de acceso
          </label>
          <input
            ref={inputRef}
            id="verify-pin-input"
            type="password"
            inputMode="numeric"
            maxLength={6}
            className={styles.formInput}
            value={pinInput}
            onChange={e => onPinChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
            aria-invalid={pinError ? 'true' : 'false'}
            aria-describedby={pinError ? 'pin-error-alert' : undefined}
            autoFocus
            required
          />
          {pinError && (
            <p id="pin-error-alert" className={styles.errorMessage} role="alert">
              PIN incorrecto. Inténtalo de nuevo.
            </p>
          )}
        </div>

        <div className={styles.modalActions}>
          <button
            type="button"
            className={styles.btnSecondary}
            onClick={onClose}
          >
            {hayMas ? 'Omitir' : 'Cancelar'}
          </button>
          <button type="submit" className={styles.btnSubmit} disabled={busy}>
            {exporting ? 'Exportar respaldo' : 'Desbloquear'}
          </button>
        </div>
      </form>
    </div>
  </div>
);
