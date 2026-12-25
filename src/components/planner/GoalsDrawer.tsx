import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Target, Plus, X } from 'lucide-react';
import { sileo } from 'sileo';
import { confirmar } from '../../utils/confirmar';
import { useDialogFocus } from '../../utils/useDialogFocus';
import { useEscapeKey } from '../../utils/useEscapeKey';
import type { Goal, GoalSubItem, PlannerPeriod } from '../../types';
import { StorageService } from '../../services/storage';
import { GoalCard } from './GoalCard';
import { Papel } from '../common/Papel';
import { TINTE_DE_MODULO } from '../common/tintes';
import styles from './GoalsDrawer.module.css';

interface GoalsDrawerProps {
  profileId: string;
  onGoalsChange?: () => void;
  landNonce?: number;
}

interface GoalModalDialogProps {
  editingGoal: Goal | null;
  title: string;
  category: string;
  period: PlannerPeriod;
  description: string;
  subItemInput: string;
  subItems: GoalSubItem[];
  onChangeTitle: (val: string) => void;
  onChangeCategory: (val: string) => void;
  onChangePeriod: (val: PlannerPeriod) => void;
  onChangeDescription: (val: string) => void;
  onChangeSubItemInput: (val: string) => void;
  onAddSubItem: (e: React.KeyboardEvent | React.MouseEvent) => void;
  onRemoveSubItem: (id: string) => void;
  onSave: (e: React.SubmitEvent<HTMLFormElement>) => void;
  onClose: () => void;
}

const GoalModalDialog: React.FC<GoalModalDialogProps> = ({
  editingGoal,
  title,
  category,
  period,
  description,
  subItemInput,
  subItems,
  onChangeTitle,
  onChangeCategory,
  onChangePeriod,
  onChangeDescription,
  onChangeSubItemInput,
  onAddSubItem,
  onRemoveSubItem,
  onSave,
  onClose,
}) => {
  const dialogRef = useDialogFocus(true);
  useEscapeKey(onClose, true);

  return (
    /* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Modal custom con useDialogFocus; excluido de <dialog> nativo en doctor.config.json por compatibilidad jsdom */
    <div ref={dialogRef} className={styles.modalOverlay} role="dialog" aria-modal="true" aria-labelledby="modal-goal-title">
      <div className={styles.modalBox}>
        <h3 id="modal-goal-title" className={styles.modalTitle}>{editingGoal ? 'Editar Meta' : 'Nueva Meta'}</h3>
        <form onSubmit={onSave}>
          <div className={styles.formGroup}>
            <label htmlFor="goal-title-input" className={styles.label}>Título de la meta</label>
            <input
              id="goal-title-input"
              type="text"
              className={styles.input}
              value={title}
              onChange={e => onChangeTitle(e.target.value)}
              placeholder="Ej. Avanzar módulos del curso"
              required
              autoFocus
            />
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="goal-category-select" className={styles.label}>Categoría</label>
            <input
              id="goal-category-select"
              type="text"
              className={styles.input}
              value={category}
              onChange={e => onChangeCategory(e.target.value)}
              placeholder="Ej. Metas Académicas, Metas Personales"
            />
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="goal-period-select" className={styles.label}>Período</label>
            <select
              id="goal-period-select"
              className={styles.input}
              value={period}
              onChange={e => onChangePeriod(e.target.value as PlannerPeriod)}
            >
              <option value="semanal">Semanal</option>
              <option value="mensual">Mensual</option>
            </select>
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="goal-desc-input" className={styles.label}>Descripción (opcional)</label>
            <input
              id="goal-desc-input"
              type="text"
              className={styles.input}
              value={description}
              onChange={e => onChangeDescription(e.target.value)}
              placeholder="Detalles u objetivo clave"
            />
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="goal-subitem-input" className={styles.label}>Sub-tareas / Checklist</label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <input
                id="goal-subitem-input"
                type="text"
                className={styles.input}
                style={{ flex: 1 }}
                value={subItemInput}
                onChange={e => onChangeSubItemInput(e.target.value)}
                onKeyDown={onAddSubItem}
                placeholder="Agregar sub-tarea o paso..."
              />
              <button
                type="button"
                onClick={onAddSubItem}
                className={styles.addGoalBtn}
                style={{ padding: '0.5rem 0.75rem' }}
                aria-label="Agregar sub-tarea"
              >
                +
              </button>
            </div>

            {subItems.length > 0 && (
              <div className={styles.subItemsContainer}>
                {subItems.map(item => (
                  <div key={item.id} className={styles.subItemChip}>
                    <span>{item.title}</span>
                    <button
                      type="button"
                      className={styles.removeSubBtn}
                      onClick={() => onRemoveSubItem(item.id)}
                      aria-label={`Quitar ${item.title}`}
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className={styles.modalActions}>
            <button
              type="button"
              className={styles.cancelBtn}
              onClick={onClose}
            >
              Cancelar
            </button>
            <button type="submit" className={styles.saveBtn}>
              Guardar Meta
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const GoalsDrawer: React.FC<GoalsDrawerProps> = ({ profileId, onGoalsChange, landNonce }) => {
  const [goals, setGoals] = useState<Goal[]>(() => StorageService.getGoals(profileId));
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [prevLandNonce, setPrevLandNonce] = useState(landNonce ?? 0);
  if (landNonce !== undefined && landNonce !== prevLandNonce) {
    setPrevLandNonce(landNonce);
    if (isModalOpen) setIsModalOpen(false);
  }
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Metas Académicas');
  const [description, setDescription] = useState('');
  const [subItemInput, setSubItemInput] = useState('');
  const [subItems, setSubItems] = useState<GoalSubItem[]>([]);
  const [period, setPeriod] = useState<PlannerPeriod>('semanal');
  // null: el modal crea una meta; con una meta, la edita conservando sus sub-tareas marcadas.
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);

  const openGoalModal = (goal: Goal | null) => {
    setEditingGoal(goal);
    setTitle(goal?.title ?? '');
    setCategory(goal ? goal.category ?? '' : 'Metas Académicas');
    setDescription(goal?.description ?? '');
    setSubItems(goal?.items ?? []);
    setPeriod(goal?.period ?? 'semanal');
    setSubItemInput('');
    setIsModalOpen(true);
  };

  const loadGoals = useCallback(() => {
    const list = StorageService.getGoals(profileId);
    setGoals(list);
    onGoalsChange?.();
  }, [profileId, onGoalsChange]);

  const isFirstMountRef = useRef(true);

  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }
    setGoals(StorageService.getGoals(profileId));
  }, [profileId]);

  const handleToggleSubItem = (goalId: string, subId: string) => {
    const targetGoal = goals.find(g => g.id === goalId);
    if (!targetGoal) return;

    const updatedGoal: Goal = {
      ...targetGoal,
      items: targetGoal.items.map(item =>
        item.id === subId ? { ...item, completed: !item.completed } : item
      ),
    };

    if (StorageService.saveGoal(updatedGoal) === false) return;
    loadGoals();
  };

  const handleDeleteGoal = (goalId: string) => {
    const target = goals.find(g => g.id === goalId);
    confirmar(`¿Eliminar la meta "${target?.title ?? ''}" y sus sub-tareas?`, () => {
      if (StorageService.deleteGoal(profileId, goalId) === false) return;
      sileo.info({ title: 'Meta eliminada' });
      loadGoals();
    });
  };

  const handleAddSubItem = (e: React.KeyboardEvent | React.MouseEvent) => {
    if ('key' in e && e.key !== 'Enter') return;
    e.preventDefault();
    if (!subItemInput.trim()) return;

    const newItem: GoalSubItem = {
      id: `sub-${Date.now()}-${crypto.getRandomValues(new Uint32Array(1))[0].toString(36).slice(0, 3)}`,
      title: subItemInput.trim(),
      completed: false,
    };

    setSubItems(prev => [...prev, newItem]);
    setSubItemInput('');
  };

  const handleRemoveSubItem = (id: string) => {
    setSubItems(prev => prev.filter(item => item.id !== id));
  };

  const handleSaveGoal = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!title.trim()) return;

    const campos = {
      title: title.trim(),
      category: category.trim() || undefined,
      description: description.trim() || undefined,
      period,
      items: subItems,
    };
    if (editingGoal) {
      if (StorageService.saveGoal({ ...editingGoal, ...campos }) === false) return;
      sileo.success({ title: 'Meta actualizada' });
    } else {
      if (StorageService.saveGoal({ id: `goal-${Date.now()}`, profileId, createdAt: new Date().toISOString(), ...campos }) === false) return;
      sileo.success({ title: period === 'mensual' ? 'Meta mensual guardada' : 'Meta semanal guardada' });
    }
    setEditingGoal(null);
    setIsModalOpen(false);
    setTitle('');
    setDescription('');
    setSubItems([]);
    loadGoals();
  };

  return (
    <aside className={styles.drawerContainer} aria-label="Panel de metas semanales">
      <Papel as="div" tinte={TINTE_DE_MODULO.planner}>
      <div className={styles.drawerHeader}>
        <div className={styles.titleArea}>
          <span className={styles.subHeading}>Semanales y mensuales</span>
          <h3 className={styles.mainHeading}>Metas</h3>
        </div>
        <button
          type="button"
          className={styles.addGoalBtn}
          onClick={() => openGoalModal(null)}
          aria-label="+ Nueva meta"
        >
          <Plus size={16} aria-hidden="true" />
          <span>Nueva Meta</span>
        </button>
      </div>

      <div className={styles.goalsList}>
        {goals.length === 0 ? (
          <div className={styles.emptyState}>
            <Target size={32} aria-hidden="true" style={{ margin: '0 auto 0.5rem auto', opacity: 0.4 }} />
            <p>Sin metas registradas</p>
          </div>
        ) : (
          goals.map(goal => (
            <GoalCard
              key={goal.id}
              goal={goal}
              onToggleSubItem={handleToggleSubItem}
              onDeleteGoal={handleDeleteGoal}
              onEditGoal={openGoalModal}
            />
          ))
        )}
      </div>
      </Papel>

      {isModalOpen && (
        <GoalModalDialog
          editingGoal={editingGoal}
          title={title}
          category={category}
          period={period}
          description={description}
          subItemInput={subItemInput}
          subItems={subItems}
          onChangeTitle={setTitle}
          onChangeCategory={setCategory}
          onChangePeriod={setPeriod}
          onChangeDescription={setDescription}
          onChangeSubItemInput={setSubItemInput}
          onAddSubItem={handleAddSubItem}
          onRemoveSubItem={handleRemoveSubItem}
          onSave={handleSaveGoal}
          onClose={() => setIsModalOpen(false)}
        />
      )}
    </aside>
  );
};
