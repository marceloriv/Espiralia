import React from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type { HabitTrackerItem, Priority, TodoItem } from '../../types';
import { ENERGY_LEVELS, energyLabel } from '../../utils/energyLevels';
import { GoalsDrawer } from './GoalsDrawer';
import styles from '../PlannerView.module.css';

// Mismo orden que `daysCompleted` de los hábitos: lunes a domingo.
const HABIT_DAYS = [
  { letter: 'L', name: 'lunes' },
  { letter: 'M', name: 'martes' },
  { letter: 'X', name: 'miércoles' },
  { letter: 'J', name: 'jueves' },
  { letter: 'V', name: 'viernes' },
  { letter: 'S', name: 'sábado' },
  { letter: 'D', name: 'domingo' },
];

const PRIORITY_FILTERS: ReadonlyArray<{ value: 'todas' | Priority; label: string; ariaLabel: string }> = [
  { value: 'todas', label: 'Todas', ariaLabel: 'Todas las prioridades' },
  { value: 'alta', label: 'Alta', ariaLabel: 'Prioridad Alta' },
  { value: 'media', label: 'Media', ariaLabel: 'Prioridad Media' },
  { value: 'baja', label: 'Baja', ariaLabel: 'Prioridad Baja' },
];

interface PlannerSubHeaderProps {
  weekLabel: string;
  priorityFilter: 'todas' | Priority;
  fulfillment: number;
  onPrevWeek: () => void;
  onTodayWeek: () => void;
  onNextWeek: () => void;
  onPriorityChange: (value: 'todas' | Priority) => void;
}

/** Barra secundaria del Planner: navegación semanal, filtro de prioridades y cumplimiento. */
export const PlannerSubHeader: React.FC<PlannerSubHeaderProps> = ({
  weekLabel,
  priorityFilter,
  fulfillment,
  onPrevWeek,
  onTodayWeek,
  onNextWeek,
  onPriorityChange,
}) => (
  <header className={styles.subHeader}>
    <div className={styles.leftGroup}>
      <div className={styles.weekNavGroup}>
        <button
          type="button"
          className={styles.navBtn}
          onClick={onPrevWeek}
          aria-label="Semana anterior"
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={styles.todayBtn}
          onClick={onTodayWeek}
          aria-label="Hoy"
        >
          Hoy
        </button>
        <span className={styles.weekLabel}>{weekLabel}</span>
        <button
          type="button"
          className={styles.navBtn}
          onClick={onNextWeek}
          aria-label="Semana siguiente"
        >
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>

      {/* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Grupo de botones segmentados de filtro sin semántica de fieldset */}
      <div className={styles.priorityGroup} role="group" aria-label="Filtro de prioridades">
        {PRIORITY_FILTERS.map(({ value, label, ariaLabel }) => (
          <button
            key={value}
            type="button"
            className={`${styles.priorityPill} ${priorityFilter === value ? styles.priorityPillActive : ''}`}
            onClick={() => onPriorityChange(value)}
            aria-pressed={priorityFilter === value}
            aria-label={ariaLabel}
          >
            {label}
          </button>
        ))}
      </div>
    </div>

    <div className={styles.rightGroup}>
      <div className={styles.fulfillmentCard}>
        <span className={styles.fulfillmentLabel}>Cumplimiento:</span>
        <progress
          className={styles.fulfillmentBarBg}
          aria-label="Cumplimiento semanal"
          value={fulfillment}
          max={100}
        />
        <span className={styles.fulfillmentScore}>{fulfillment}%</span>
      </div>
    </div>
  </header>
);

interface PlannerSidebarProps {
  profileId: string;
  weekPriorities: TodoItem[];
  habits: HabitTrackerItem[];
  esSemanaActual: boolean;
  energyLevel: string;
  onOpenHabit: (habit: HabitTrackerItem | null) => void;
  onToggleHabitDay: (habitId: string, dayIndex: number) => void;
  onSelectEnergy: (value: string) => void;
  onGoalsChange: () => void;
  landNonce?: number;
}

/** Columna lateral del Planner: prioridades de la semana, hábitos, energía diaria y metas. */
export const PlannerSidebar: React.FC<PlannerSidebarProps> = ({
  profileId,
  weekPriorities,
  habits,
  esSemanaActual,
  energyLevel,
  onOpenHabit,
  onToggleHabitDay,
  onSelectEnergy,
  onGoalsChange,
  landNonce,
}) => (
  <aside className={styles.drawerArea}>
    <div className={styles.topPrioritiesCard}>
      <h3 className={styles.topPrioritiesTitle}>PRIORIDADES DE LA SEMANA</h3>
      <ul className={styles.prioritiesList}>
        {weekPriorities.length === 0 ? (
          <li className={styles.priorityItem}>
            <span>Sin prioridades registradas. Agrégalas en To-Do.</span>
          </li>
        ) : (
          weekPriorities.map((t, idx) => (
            <li key={t.id} className={styles.priorityItem}>
              <span className={styles.priorityBox}>{String(idx + 1).padStart(2, '0')}</span>
              <span>{t.title}</span>
            </li>
          ))
        )}
      </ul>
    </div>

    {/* Hábitos: los mismos que el Dashboard (clave `habits`) */}
    <div className={styles.habitTrackerCard}>
      <div className={styles.habitHeader}>
        <h3 className={styles.habitTrackerTitle}>HÁBITOS DE LA SEMANA</h3>
        <button
          type="button"
          className={styles.addHabitBtn}
          onClick={() => onOpenHabit(null)}
          aria-label="Añadir hábito"
        >
          <Plus size={16} aria-hidden="true" />
        </button>
      </div>
      {!esSemanaActual && habits.length > 0 && (
        <p className={styles.habitEmpty}>Los hábitos se marcan en la semana en curso.</p>
      )}
      {habits.length === 0 ? (
        <p className={styles.habitEmpty}>Sin hábitos registrados. Añade el primero con el botón +.</p>
      ) : (
        habits.map(habit => (
          <div key={habit.id} className={styles.habitRow}>
            <button
              type="button"
              className={styles.habitName}
              onClick={() => onOpenHabit(habit)}
              aria-label={`Editar hábito ${habit.name}`}
            >
              {habit.name}
            </button>
            <div className={styles.daysCircles}>
              {HABIT_DAYS.map((day, idx) => {
                const done = esSemanaActual && Boolean(habit.daysCompleted?.[idx]);
                return (
                  <button
                    key={day.name}
                    type="button"
                    className={`${styles.dayCircle} ${done ? styles.dayCircleChecked : ''}`}
                    onClick={() => onToggleHabitDay(habit.id, idx)}
                    disabled={!esSemanaActual}
                    aria-pressed={done}
                    aria-label={`${habit.name}: ${day.name}`}
                  >
                    <span className={styles.dayDot}>{day.letter}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>

    {/* Energía del día: la misma que To-Do (clave `daily_energy`) */}
    <div className={styles.moodCard}>
      <h4 className={styles.moodTitle}>ENERGÍA DE HOY · {energyLabel(energyLevel).toUpperCase()}</h4>
      <div className={styles.moodIcons}>
        {ENERGY_LEVELS.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            className={`${styles.moodBtn} ${energyLevel === value ? styles.moodBtnActive : ''}`}
            onClick={() => onSelectEnergy(value)}
            aria-label={`Energía ${label}`}
            aria-pressed={energyLevel === value}
          >
            <Icon size={16} aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>

    <GoalsDrawer profileId={profileId} onGoalsChange={onGoalsChange} landNonce={landNonce} />
  </aside>
);
