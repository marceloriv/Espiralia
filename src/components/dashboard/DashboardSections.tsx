import React from 'react';
import { ArrowRight, Bell, Check, CheckCircle, Clock, Compass, Target, X } from 'lucide-react';
import type { Area, PlannerBlock, TodoItem, ViewType } from '../../types';
import { useDialogFocus } from '../../utils/useDialogFocus';
import { dueLabel } from './dashboardData';
import type { AreaSummary } from './dashboardData';
import styles from '../DashboardView.module.css';

// Índice = `dayOfWeek` (0 = domingo), igual que el Planner.
const WEEK_DAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

const countLabel = (n: number, singular: string, plural: string) => `${n} ${n === 1 ? singular : plural}`;

export interface ScheduleItem {
  id: string;
  time: string;
  title: string;
  source: 'event' | 'planner';
  category?: string;
  completed: boolean;
}

interface ScheduleSidebarProps {
  diaVacio: boolean;
  todayScheduleItems: ScheduleItem[];
  reminderTodos: TodoItem[];
  weekBlocks: PlannerBlock[];
  allWeekBlocksCount: number;
  todayStr: string;
  onNavigate: (view: ViewType) => void;
}

/** Columna derecha del Dashboard: horario de hoy, recordatorios y bloques del planner semanal. */
export const ScheduleSidebar: React.FC<ScheduleSidebarProps> = ({
  diaVacio,
  todayScheduleItems,
  reminderTodos,
  weekBlocks,
  allWeekBlocksCount,
  todayStr,
  onNavigate,
}) => (
  <div className={styles.mainRightCol}>
    {diaVacio ? (
      /* Sin eventos, recordatorios ni bloques: un solo aviso con una sola acción, no tres cajas vacías. */
      <section className={`${styles.hojaLisa} ${styles.tintePizarra}`} aria-labelledby="dash-dia-vacio">
        <h3 id="dash-dia-vacio" className={styles.cardTitle}>
          <Clock size={18} aria-hidden="true" />
          <span>Hoy está despejado</span>
        </h3>
        <p className={styles.emptyPrioritiesSub}>
          Sin eventos para hoy, recordatorios con fecha ni bloques esta semana.
        </p>
        <button type="button" className={styles.addHabitBtn} onClick={() => onNavigate('agenda')}>
          + Agendar evento
        </button>
      </section>
    ) : (
      <>
        {/* Focus Schedule de Hoy (Eventos de hoy + Bloques de planner) */}
        <section className={`${styles.hojaLisa} ${styles.tintePizarra}`} aria-labelledby="dash-events">
          <div className={styles.cardHeader}>
            <h3 id="dash-events" className={styles.cardTitle}>
              <Clock size={18} aria-hidden="true" />
              <span>Horario de hoy</span>
            </h3>
            <span className={styles.cardMeta}>{countLabel(todayScheduleItems.length, 'actividad', 'actividades')}</span>
          </div>

          {todayScheduleItems.length === 0 ? (
            <div className={styles.emptyPrioritiesState} style={{ padding: '24px 16px' }}>
              <Clock size={20} className={styles.emptyPrioritiesIcon} aria-hidden="true" />
              <p className={styles.emptyPrioritiesTitle}>Día despejado • Sin eventos agendados para hoy</p>
              <p className={styles.emptyPrioritiesSub}>Puedes planificar una franja horaria de enfoque en la Agenda.</p>
              <button
                type="button"
                className={styles.addHabitBtn}
                onClick={() => onNavigate('agenda')}
                aria-label="Abrir agenda"
              >
                + Agendar Evento
              </button>
            </div>
          ) : (
            <ul className={styles.routineTimeline} aria-label="Eventos de hoy">
              {todayScheduleItems.map((item) => (
                <li key={item.id} className={item.completed ? styles.routineSlotDone : styles.routineSlotPending}>
                  <span className={styles.routineTime}>{item.time}</span>
                  <span className={item.completed ? styles.routineDotDone : styles.routineDotTeal} />
                  <span className={item.completed ? styles.routineTitleDone : styles.routineTitle}>
                    {item.title}
                  </span>
                  <span className={item.source === 'event' ? styles.routineStatusTag : styles.routineMutedTag}>
                    {item.category
                      ? item.category.charAt(0).toUpperCase() + item.category.slice(1)
                      : (item.source === 'event' && 'Evento') || 'Bloque'}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className={styles.cardLink} onClick={() => onNavigate('agenda')}>
            Ver agenda completa →
          </button>
        </section>

        {/* Recordatorios: hoja del módulo To-Do */}
        <div className={`${styles.hojaLisa} ${styles.tinteTerracota}`}>
          <div className={styles.cardHeader} style={{ marginBottom: 6 }}>
            <h4 className={styles.cardTitle} style={{ fontSize: 16 }}>
              <Bell size={16} style={{ color: 'var(--color-accent-amber)' }} aria-hidden="true" />
              <span>Recordatorios</span>
            </h4>
            <span className={styles.cardMeta}>Recordatorios ({reminderTodos.length})</span>
          </div>
          {reminderTodos.length === 0 ? (
            <p style={{ margin: 0, padding: '12px 0', fontSize: 'var(--text-body-sm)', color: 'var(--color-muted)' }}>
              Sin recordatorios con fecha próxima. Asigna fecha a tus tareas para verlas aquí.
            </p>
          ) : (
            <div className={styles.remindersList}>
              {reminderTodos.map(t => {
                const label = dueLabel(t.dueDate, todayStr) || t.dueDate;
                const isUrgent = label?.toLowerCase().includes('hoy') || label?.toLowerCase().includes('mañana');
                return (
                  <div key={t.id} className={styles.reminderItem}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '240px' }}>
                      {t.title}
                    </span>
                    <span className={isUrgent ? styles.reminderDatePill : styles.reminderDatePillMuted}>
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Planner de la semana */}
        <section className={`${styles.hojaLisa} ${styles.tinteSalvia}`} aria-labelledby="dash-planner">
          <div className={styles.cardHeader}>
            <h3 id="dash-planner" className={styles.cardTitle}>
              <Compass size={18} aria-hidden="true" />
              <span>Planner de la semana</span>
            </h3>
            <span className={styles.cardMeta}>{countLabel(allWeekBlocksCount, 'bloque', 'bloques')}</span>
          </div>
          {weekBlocks.length === 0 ? (
            <p className={styles.emptyNotice}>Sin bloques esta semana</p>
          ) : (
            <ul className={styles.list} aria-label="Planner de la semana">
              {weekBlocks.map(b => (
                <li key={b.id} className={styles.plannerRow}>
                  <span className={styles.dayTag}>{b.dayOfWeek === undefined ? 'Sin día' : WEEK_DAY_SHORT[b.dayOfWeek]}</span>
                  <span className={`${styles.rowTitle} ${b.completed ? styles.rowTitleDone : ''}`}>{b.title}</span>
                  <span className={styles.slotTag}>{b.timeSlot}</span>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className={styles.cardLink} onClick={() => onNavigate('planner')}>
            Ver planner completo →
          </button>
        </section>
      </>
    )}
  </div>
);

interface AreasProgressSectionProps {
  areas: Area[];
  todos: TodoItem[];
  areaSummaries: AreaSummary[];
  semester: string;
  onNavigate: (view: ViewType) => void;
}

/** Sección de carpetas de progreso por área temática. */
export const AreasProgressSection: React.FC<AreasProgressSectionProps> = ({
  areas,
  todos,
  areaSummaries,
  semester,
  onNavigate,
}) => {
  if (areas.length === 0) return null;

  return (
    <section className={styles.areasSection} aria-label="Áreas temáticas clave">
      <div className={styles.areasHeader}>
        <div>
          <h2 id="dash-areas" className={styles.cardTitle}>
            Progreso por Áreas Temáticas
          </h2>
          <p className={styles.areasSubTitle}>
            Carpetas activas de vida y proyectos en curso (Plan {semester})
          </p>
        </div>
        <div className={styles.areasHeaderRight}>
          <span className={styles.areasMeta}>
            {countLabel(areas.length, 'área activa', 'áreas activas')}
          </span>
          <button
            type="button"
            className={styles.manageAreasBtn}
            onClick={() => onNavigate('todo')}
          >
            + Gestionar Áreas
          </button>
        </div>
      </div>

      {todos.length === 0 && (
        <p className={styles.areasEmpty}>Aún no hay tareas por área. Crea la primera en To-Do.</p>
      )}

      <div className={styles.areasGrid}>
        {(todos.length === 0 ? [] : areaSummaries).map((s, idx) => {
          const areaTodos = todos.filter(t => t.areaId === s.area.id);
          const pendingAreaTodos = areaTodos.filter(t => (t.status ? t.status !== 'completada' : !t.completed));
          const milestone1 = areaTodos[0]?.title ?? 'Sin tareas asignadas en esta carpeta';
          const milestone2 = areaTodos[1]?.title ?? 'Espacio disponible para nuevos hitos';
          const dueDates = pendingAreaTodos
            .filter(t => Boolean(t.dueDate))
            .map(t => t.dueDate!)
            .sort((a, b) => a.localeCompare(b));
          const deadline = dueDates.length > 0 ? `Plazo: ${dueDates[0]}` : 'Sin fecha límite fijada';

          return (
            <div
              key={s.area.id}
              className={styles.areaFolderCard}
              style={{ '--area-color': s.area.color } as React.CSSProperties}
            >
              <div className={styles.folderTabTop}>
                Carpeta #{String(idx + 1).padStart(2, '0')}
              </div>

              <div className={styles.areaFolderBody}>
                <div className={styles.areaFolderTopRow}>
                  <h3 className={styles.areaFolderName}>{s.area.name}</h3>
                  <span className={styles.areaPercent}>{s.completionPercentage}%</span>
                </div>

                <div className={styles.progressBarBg} aria-hidden="true">
                  <div
                    className={styles.progressBarFill}
                    style={{ width: `${s.completionPercentage}%`, backgroundColor: s.area.color }}
                  />
                </div>

                <div className={styles.areaMilestones}>
                  <div className={styles.milestoneItem}>
                    {areaTodos[0] && (areaTodos[0].status === 'completada' || areaTodos[0].completed) ? (
                      <Check size={16} className={styles.milestoneCheckIcon} aria-hidden="true" />
                    ) : (
                      <span className={styles.milestonePendingDot} aria-hidden="true" />
                    )}
                    <span>{milestone1}</span>
                  </div>
                  <div className={styles.milestoneItem}>
                    {areaTodos[1] && (areaTodos[1].status === 'completada' || areaTodos[1].completed) ? (
                      <Check size={16} className={styles.milestoneCheckIcon} aria-hidden="true" />
                    ) : (
                      <span className={styles.milestonePendingDot} aria-hidden="true" />
                    )}
                    <span>{milestone2}</span>
                  </div>
                </div>
              </div>

              <div className={styles.areaFolderBottom}>
                <div className={styles.areaMetaDetails}>
                  <span className={styles.areaDeadlineText}>{deadline}</span>
                  <span className={styles.areaPendingPill}>
                    {countLabel(s.pendingTodos, 'pendiente', 'pendientes')}
                  </span>
                </div>

                <button
                  type="button"
                  className={styles.areaActionBtn}
                  onClick={() => onNavigate('todo')}
                  aria-label={`Ver tareas del área ${s.area.name}`}
                >
                  <span>Ver área</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

interface FocusSelectModalProps {
  isOpen: boolean;
  pinnedFocusTodoId: string | null;
  pendingTodosList: TodoItem[];
  closeBtnRef: React.RefObject<HTMLButtonElement | null>;
  onSelect: (todoId: string | null) => void;
  onClose: () => void;
}

/** Diálogo para fijar manualmente la tarea de foco principal del día. */
export const FocusSelectModal: React.FC<FocusSelectModalProps> = ({
  isOpen,
  pinnedFocusTodoId,
  pendingTodosList,
  closeBtnRef,
  onSelect,
  onClose,
}) => {
  const dialogRef = useDialogFocus(isOpen);
  if (!isOpen) return null;

  return (
    /* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Velo interactivo de modal: role="presentation" evita rol interactivo en el backdrop */
    <div
      className={styles.modalBackdrop}
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Modal custom con useDialogFocus; excluido de <dialog> nativo en doctor.config.json por compatibilidad jsdom */}
      <div ref={dialogRef} className={styles.focusModalCard} role="dialog" aria-modal="true" aria-labelledby="focus-select-title">
        <div className={styles.focusModalHeader}>
          <h3 id="focus-select-title" className={styles.focusModalTitle}>Seleccionar Foco del Día</h3>
          <button
            ref={closeBtnRef}
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Cerrar selector de foco"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className={styles.focusModalBody}>
          <p className={styles.focusModalDesc}>Elige la tarea en la que volcarás tu mayor energía durante la jornada:</p>
          <div className={styles.focusModalList}>
            <button
              type="button"
              className={`${styles.focusModalItem} ${!pinnedFocusTodoId ? styles.focusModalItemActive : ''}`}
              onClick={() => {
                onSelect(null);
                onClose();
              }}
            >
              <Target size={16} aria-hidden="true" />
              <span>Foco automático (tarea más urgente de la lista)</span>
            </button>
            {pendingTodosList.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`${styles.focusModalItem} ${pinnedFocusTodoId === t.id ? styles.focusModalItemActive : ''}`}
                onClick={() => {
                  onSelect(t.id);
                  onClose();
                }}
              >
                <CheckCircle size={16} aria-hidden="true" />
                <span style={{ textAlign: 'left', flex: 1 }}>{t.title}</span>
                <span className={styles.priorityHighBadge} style={{ fontSize: '10px' }}>{t.priority}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
