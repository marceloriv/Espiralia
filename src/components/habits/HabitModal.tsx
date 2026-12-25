import React, { useState, useEffect, useRef } from 'react';
import { useDialogFocus } from '../../utils/useDialogFocus';
import { useEscapeKey } from '../../utils/useEscapeKey';
import { CheckCircle2, Trash2, X } from 'lucide-react';
import { sileo } from 'sileo';
import { confirmar } from '../../utils/confirmar';
import type { HabitTrackerItem } from '../../types';
import styles from './HabitModal.module.css';

export interface HabitModalProps {
  isOpen: boolean;
  habit?: HabitTrackerItem | null;
  onClose: () => void;
  onSave: (data: { id?: string; name: string; category?: string }) => void;
  onDelete?: (habitId: string) => void;
}

const CATEGORY_OPTIONS = [
  'General',
  'Estudios',
  'Personal',
  'Universidad',
  'Salud & Bienestar',
  'Lectura & Enfoque',
];

const HabitModalContent: React.FC<Omit<HabitModalProps, 'isOpen'>> = ({
  habit,
  onClose,
  onSave,
  onDelete,
}) => {
  const [name, setName] = useState(() => habit?.name ?? '');
  const [category, setCategory] = useState(() => habit?.category ?? 'General');
  const nameInputRef = useRef<HTMLInputElement>(null);

  const dialogRef = useDialogFocus(true);
  useEscapeKey(onClose, true);

  // Si cambia el hábito mientras el modal sigue montado, se sincronizan los campos en render.
  const [origenHabit, setOrigenHabit] = useState(habit);
  if (origenHabit !== habit) {
    setOrigenHabit(habit);
    setName(habit?.name ?? '');
    setCategory(habit?.category ?? 'General');
  }

  useEffect(() => {
    // Foco accesible al abrir; se cancela si el modal se cierra antes de los 50 ms
    const focusTimer = setTimeout(() => {
      nameInputRef.current?.focus();
    }, 50);
    return () => clearTimeout(focusTimer);
  }, [habit]);

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    onSave({
      id: habit?.id,
      name: trimmed,
      category,
    });
  };

  const handleDelete = () => {
    if (habit?.id && onDelete) {
      const id = habit.id;
      confirmar(`¿Eliminar el hábito "${habit.name}" y sus marcas? No se puede deshacer.`, () => {
        onDelete(id);
        sileo.success({ title: 'Hábito eliminado' });
      });
    }
  };

  return (
    /* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Velo interactivo de modal: role="presentation" evita rol interactivo en el backdrop */
    <div
      className={styles.backdrop}
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className={styles.modalWrap}>
        <div className={styles.washiTape} aria-hidden="true" />
        {/* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Modal custom con useDialogFocus; excluido de <dialog> nativo en doctor.config.json por compatibilidad jsdom */}
        <div
          ref={dialogRef}
          className={styles.modal}
          role="dialog"
          aria-modal="true"
          aria-labelledby="habit-modal-title"
        >
          <div className={styles.header}>
            <div className={styles.titleGroup}>
              <span className={styles.iconWrap} aria-hidden="true">
                <CheckCircle2 size={18} />
              </span>
              <h2 id="habit-modal-title" className={styles.title}>
                {habit ? 'Editar Hábito' : 'Nuevo Hábito'}
              </h2>
            </div>
            <button
              type="button"
              className={styles.closeBtn}
              onClick={onClose}
              aria-label="Cerrar ventana de hábitos"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>

          <div className={styles.body}>
            <form className={styles.form} onSubmit={handleSubmit}>
              <div className={styles.field}>
                <label htmlFor="habit-name-input" className={styles.label}>
                  Nombre del hábito
                </label>
                <input
                  id="habit-name-input"
                  ref={nameInputRef}
                  type="text"
                  className={styles.input}
                  placeholder="Ej. Lectura diaria 20 min"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="habit-category-select" className={styles.label}>
                  Categoría
                </label>
                <select
                  id="habit-category-select"
                  className={styles.select}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {CATEGORY_OPTIONS.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.actions}>
                {habit?.id && onDelete ? (
                  <button
                    type="button"
                    className={styles.btnDanger}
                    onClick={handleDelete}
                    aria-label="Eliminar hábito"
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    <span>Eliminar</span>
                  </button>
                ) : (
                  <div />
                )}

                <div className={styles.actionsRight}>
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={onClose}
                  >
                    Cancelar
                  </button>
                  <button type="submit" className={styles.btnPrimary}>
                    <span>Guardar Hábito</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export const HabitModal: React.FC<HabitModalProps> = ({
  isOpen,
  habit,
  onClose,
  onSave,
  onDelete,
}) => {
  if (!isOpen) return null;
  return (
    <HabitModalContent
      habit={habit}
      onClose={onClose}
      onSave={onSave}
      onDelete={onDelete}
    />
  );
};
