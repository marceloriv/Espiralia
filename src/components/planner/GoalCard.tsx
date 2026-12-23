import React from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import type { Goal } from '../../types';
import styles from './GoalCard.module.css';

interface GoalCardProps {
  goal: Goal;
  onToggleSubItem: (goalId: string, subId: string) => void;
  onDeleteGoal: (goalId: string) => void;
  onEditGoal?: (goal: Goal) => void;
}

export const GoalCard: React.FC<GoalCardProps> = ({ goal, onToggleSubItem, onDeleteGoal, onEditGoal }) => {
  const total = goal.items.length;
  const completed = goal.items.filter(i => i.completed).length;
  const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <article
      data-focus-id={`goal:${goal.id}`}
      tabIndex={-1}
      className={styles.goalCard}
      aria-labelledby={`goal-title-${goal.id}`}
    >
      <div className={styles.headerRow}>
        {goal.category && <span className={styles.categoryBadge}>{goal.category}</span>}
        <span className={styles.categoryBadge}>{goal.period === 'mensual' ? 'Mensual' : 'Semanal'}</span>
        {onEditGoal && (
          <button
            type="button"
            className={styles.deleteBtn}
            onClick={() => onEditGoal(goal)}
            aria-label={`Editar meta ${goal.title}`}
          >
            <Pencil size={16} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          className={styles.deleteBtn}
          onClick={() => onDeleteGoal(goal.id)}
          aria-label={`Eliminar meta ${goal.title}`}
        >
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>

      <h4 id={`goal-title-${goal.id}`} className={styles.goalTitle}>{goal.title}</h4>
      {goal.description && <p className={styles.goalDescription}>{goal.description}</p>}

      <div className={styles.progressSection}>
        <div className={styles.progressHeader}>
          <span>Progreso:</span>
          <span className={styles.progressValue}>
            {completed} / {total} ({percentage}%)
          </span>
        </div>
        <progress
          className={styles.progressBarBg}
          aria-label={`Progreso de ${goal.title}`}
          value={percentage}
          max={100}
        />
      </div>

      {total > 0 && (
        <div className={styles.itemsList}>
          {goal.items.map(item => (
            <label key={item.id} className={styles.subItemLabel}>
              <input
                type="checkbox"
                className={styles.subItemCheckbox}
                checked={item.completed}
                onChange={() => onToggleSubItem(goal.id, item.id)}
                aria-label={item.title}
              />
              <span className={item.completed ? styles.completedText : undefined}>
                {item.title}
              </span>
            </label>
          ))}
        </div>
      )}
    </article>
  );
};
