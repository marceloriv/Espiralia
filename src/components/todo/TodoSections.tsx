import React from 'react';
import { Calendar, Check, CheckCircle2, Clock, FolderPlus, Pencil, Star, Trash2, X } from 'lucide-react';
import type { AgendaEvent, Area, FilterStatus, Priority, TodoItem } from '../../types';
import { mostrarFocoDeTeclado } from '../../utils/focoDeTeclado';
import { ENERGY_LEVELS, energyLabel } from '../../utils/energyLevels';
import { focusOnMount, useDialogFocus } from '../../utils/useDialogFocus';
import { dueLabel } from '../dashboard/dashboardData';
import { Papel } from '../common/Papel';
import { TINTE_DE_MODULO } from '../common/tintes';
import styles from '../TodoView.module.css';

export type { FilterStatus };

const PRIORITY_CLASSES: Record<Priority, string> = {
  alta: styles.badgePriorityAlta,
  media: styles.badgePriorityMedia,
  baja: styles.badgePriorityBaja,
};

const EMPTY_STATE_BY_FILTER: Record<FilterStatus, { title: string; description: string }> = {
  pendientes: {
    title: '¡Todo al día!',
    description: 'No tienes tareas pendientes por completar. ¡Excelente progreso!',
  },
  en_progreso: {
    title: 'Sin tareas en curso',
    description: 'Marca tareas como "En progreso" cuando estés trabajando activamente en ellas.',
  },
  completadas: {
    title: 'Sin tareas completadas aún',
    description: 'Marca las tareas a medida que las termines para ver tu avance aquí.',
  },
  todas: {
    title: 'No hay tareas',
    description: 'No se encontraron tareas para el filtro actual.',
  },
};

function getEmptyStateContent(totalTodos: number, filterStatus: FilterStatus) {
  if (totalTodos === 0) {
    return {
      title: 'Aún no has agregado tareas',
      description: 'Usa el formulario superior para crear tu primera tarea y organizar tu día.',
    };
  }
  return EMPTY_STATE_BY_FILTER[filterStatus];
}

function getEventDayParts(dateStr?: string) {
  if (!dateStr) return { dayName: 'HOY', dayNum: '--' };
  const [y, m, d] = dateStr.split('-').map(Number);
  const dObj = new Date(y, m - 1, d);
  const dayName = dObj.toLocaleDateString('es-CL', { weekday: 'short' }).toUpperCase().replace('.', '');
  return { dayName, dayNum: String(d).padStart(2, '0') };
}

function getEventCategoryColors(cat: string) {
  if (cat === 'urgente') {
    return { border: 'var(--color-error)', dayText: 'var(--color-text-error)' };
  }
  if (cat === 'trabajo') {
    return { border: 'var(--color-accent-teal)', dayText: 'var(--color-text-teal)' };
  }
  // El acento queda para el borde; sobre el papel, el texto usa la variante de texto del mismo tono (4.5:1).
  return { border: '#e8a55a', dayText: 'var(--color-text-amber)' };
}

interface TodoAreaTabsProps {
  areas: Area[];
  todos: TodoItem[];
  selectedAreaId: string;
  activeArea: Area | undefined;
  filterStatus: FilterStatus;
  counts: { all: number; pending: number; inProgress: number; done: number };
  onSelectArea: (areaId: string) => void;
  onOpenAreaModal: (area: Area | null) => void;
  onChangeFilter: (status: FilterStatus) => void;
}

/** Archivador de áreas temáticas y barra de filtros por estado. */
export const TodoAreaTabs: React.FC<TodoAreaTabsProps> = ({
  areas,
  todos,
  selectedAreaId,
  activeArea,
  filterStatus,
  counts,
  onSelectArea,
  onOpenAreaModal,
  onChangeFilter,
}) => {
  const openByArea = new Map<string, number>();
  let totalOpen = 0;
  for (const todo of todos) {
    if (todo.status !== 'completada') {
      totalOpen += 1;
      openByArea.set(todo.areaId, (openByArea.get(todo.areaId) ?? 0) + 1);
    }
  }

  const filterButtons: ReadonlyArray<{ id: FilterStatus; label: string; count: number }> = [
    { id: 'todas', label: 'Todas', count: counts.all },
    { id: 'pendientes', label: 'Pendientes', count: counts.pending },
    { id: 'en_progreso', label: 'En progreso', count: counts.inProgress },
    { id: 'completadas', label: 'Completadas', count: counts.done },
  ];

  return (
    <section className={styles.areasSection} aria-label="Áreas temáticas">
      <div className={styles.areasHeader}>
        <div className={styles.folderTabsRow} ref={mostrarFocoDeTeclado}>
          <button
            type="button"
            className={`${styles.folderTab} ${selectedAreaId === 'todas' ? styles.folderTabActive : ''}`}
            onClick={() => onSelectArea('todas')}
            aria-label="Todas las áreas"
            aria-pressed={selectedAreaId === 'todas'}
          >
            <span className={styles.folderTabName}>Todas las Áreas</span>
            <span className={styles.folderTabCount}>{totalOpen}</span>
          </button>

          {areas.map((area, idx) => {
            const openCount = openByArea.get(area.id) ?? 0;
            const isSelected = selectedAreaId === area.id;
            const numStr = String(idx + 1).padStart(2, '0');

            return (
              <button
                key={area.id}
                type="button"
                className={`${styles.folderTab} ${isSelected ? styles.folderTabActive : ''}`}
                onClick={() => onSelectArea(area.id)}
                aria-label={`Área ${area.name}`}
                aria-pressed={isSelected}
              >
                <span className={styles.tabWatermark} aria-hidden="true">{numStr}</span>
                <span className={styles.areaDot} style={{ backgroundColor: area.color }} />
                <span className={styles.areaCardName}>
                  <span className={styles.areaIndex}>{numStr}.</span> {area.name}
                </span>
                <span className={styles.folderTabCount}>{openCount}</span>
              </button>
            );
          })}

          <button
            type="button"
            className={styles.btnAddAreaTab}
            aria-label="Crear área"
            title="Añadir nueva área de vida"
            onClick={() => onOpenAreaModal(null)}
          >
            <FolderPlus size={16} aria-hidden="true" />
            <span>+ Área</span>
          </button>

          {activeArea && (
            <button
              type="button"
              className={styles.btnAddAreaTab}
              aria-label={`Editar área ${activeArea.name}`}
              onClick={() => onOpenAreaModal(activeArea)}
            >
              <Pencil size={16} aria-hidden="true" />
              <span>Editar área</span>
            </button>
          )}
        </div>

        <section className={styles.filterBar} aria-label="Filtro de estados">
          <span className={styles.filterLabel}>Filtrar:</span>
          {filterButtons.map(({ id, label, count }) => (
            <button
              key={id}
              type="button"
              className={`${styles.filterBtn} ${filterStatus === id ? styles.filterBtnActive : ''}`}
              onClick={() => onChangeFilter(id)}
              aria-pressed={filterStatus === id}
            >
              <span>{label}</span>
              <span className={styles.filterBadge}>{count}</span>
            </button>
          ))}
        </section>
      </div>
    </section>
  );
};

interface TodoTopPrioritiesProps {
  criticalList: TodoItem[];
  areaById: Map<string, Area>;
  todayStr: string;
  onToggleTodo: (id: string) => void;
}

/** Tarjeta de prioridades clave (no negociables del día). */
export const TodoTopPriorities: React.FC<TodoTopPrioritiesProps> = ({
  criticalList,
  areaById,
  todayStr,
  onToggleTodo,
}) => (
  <Papel as="section" tinte={TINTE_DE_MODULO.todo} aria-label="Prioridades clave">
    <div className={styles.topPrioritiesBody}>
      <div className={styles.topPrioritiesHeader}>
        <div className={styles.topPrioritiesTitleGroup}>
          <span className={styles.topPrioritiesBadge}>PRIORIDADES CLAVE</span>
          <span className={styles.topPrioritiesSub}>no negociables del día</span>
        </div>
        <Star size={18} className={styles.iconStar} aria-hidden="true" />
      </div>

      {criticalList.length === 0 ? (
        <div style={{ padding: '20px 0', textAlign: 'center', color: 'var(--color-ink-muted)' }}>
          <p style={{ margin: '0 0 6px 0', fontSize: '0.875rem', fontWeight: 500 }}>
            Todo al día • Ninguna prioridad crítica pendiente
          </p>
          <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--color-ink-muted)' }}>
            Tus tareas de alta prioridad no negociables aparecerán destacadas aquí.
          </p>
        </div>
      ) : (
        <div className={styles.topPrioritiesList}>
          {criticalList.map((t, idx) => {
            const area = areaById.get(t.areaId);
            const isDone = t.status === 'completada' || Boolean(t.completed);
            const due = dueLabel(t.dueDate, todayStr);
            return (
              <div key={t.id} className={styles.priorityItem}>
                <span className={styles.priorityIndex}>{String(idx + 1).padStart(2, '0')}.</span>
                <button
                  type="button"
                  className={`${styles.roundCheckbox} ${isDone ? styles.roundCheckboxChecked : ''}`}
                  onClick={() => onToggleTodo(t.id)}
                  aria-label={`Completar prioridad ${t.title}`}
                >
                  {isDone && <Check size={12} strokeWidth={3} />}
                </button>
                <div className={styles.priorityContent}>
                  <div className={styles.priorityTitleRow}>
                    <h4 className={`${styles.priorityTitle} ${isDone ? styles.titleDone : ''}`}>
                      {t.title}
                    </h4>
                    <span className={`${styles.badgePriority} ${styles.badgePriorityAlta}`}>
                      {t.priority.toUpperCase()}
                    </span>
                  </div>
                  <div className={styles.priorityMeta}>
                    <span className={styles.priorityAreaTag}>
                      <span className={styles.tinyDot} style={{ backgroundColor: area?.color || '#e8a55a' }} />
                      {area?.name || t.category || 'General'}
                    </span>
                    {due && (
                      <>
                        <span>•</span>
                        <span>Plazo: {due}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  </Papel>
);

interface TodoTaskListProps {
  filteredTodos: TodoItem[];
  totalTodos: number;
  filterStatus: FilterStatus;
  areaById: Map<string, Area>;
  todayStr: string;
  editingDueDateId: string | null;
  onToggleTodo: (id: string) => void;
  onToggleStatus: (id: string) => void;
  onStartEditDueDate: (id: string) => void;
  onSaveDueDate: (id: string, date: string) => void;
  onCancelEditDueDate: () => void;
  onEditTodo: (todo: TodoItem) => void;
  onDeleteTodo: (id: string) => void;
}

/** Libreta detallada de tareas filtradas con edición rápida de estado y fecha. */
export const TodoTaskList: React.FC<TodoTaskListProps> = ({
  filteredTodos,
  totalTodos,
  filterStatus,
  areaById,
  todayStr,
  editingDueDateId,
  onToggleTodo,
  onToggleStatus,
  onStartEditDueDate,
  onSaveDueDate,
  onCancelEditDueDate,
  onEditTodo,
  onDeleteTodo,
}) => {
  const emptyContent = getEmptyStateContent(totalTodos, filterStatus);

  return (
    <div className={styles.detailedTasksSection}>
      <div className={styles.detailedHeader}>
        <h3 className={styles.detailedTitle}>
          <span>Tareas que importan</span>
          <span className={styles.detailedSub}>· Ordenadas por impacto</span>
        </h3>
        <span className={styles.showingCount}>
          Mostrando {filteredTodos.length} tareas
        </span>
      </div>

      {filteredTodos.length === 0 ? (
        <div className={styles.emptyState}>
          <CheckCircle2 size={36} color="var(--color-primary-soft)" aria-hidden="true" style={{ marginBottom: 12 }} />
          <h3 className={styles.emptyTitle}>{emptyContent.title}</h3>
          <p className={styles.emptySubtitle}>{emptyContent.description}</p>
        </div>
      ) : (
        <div className={styles.todoList}>
          {filteredTodos.map(todo => {
            const area = areaById.get(todo.areaId);
            const isDone = todo.status === 'completada';
            const inProgress = todo.status === 'en_progreso';
            const dueText = dueLabel(todo.dueDate, todayStr);

            return (
              <div
                key={todo.id}
                data-focus-id={`todo:${todo.id}`}
                tabIndex={-1}
                className={`${styles.todoItem} ${isDone ? styles.todoItemDone : ''}`}
              >
                <label className={styles.checkboxTouchTarget} htmlFor={`todo-${todo.id}`}>
                  <input
                    type="checkbox"
                    id={`todo-${todo.id}`}
                    aria-label={`completar ${todo.title}`}
                    className={styles.todoCheckbox}
                    checked={isDone}
                    onChange={() => onToggleTodo(todo.id)}
                  />
                  <span className={styles.customCheckbox} aria-hidden="true">
                    {isDone && <Check size={12} strokeWidth={3} />}
                  </span>
                </label>

                <div className={styles.todoContent}>
                  <div className={styles.todoMainRow}>
                    <span className={`${styles.todoTitle} ${isDone ? styles.titleDone : ''}`}>
                      {todo.title}
                    </span>
                  </div>

                  <div className={styles.todoMetaRow}>
                    {area && (
                      <span className={styles.badgeArea} style={{ borderColor: area.color }}>
                        <span className={styles.badgeAreaDot} style={{ backgroundColor: area.color }} />
                        {area.name}
                      </span>
                    )}

                    <span className={`${styles.badgePriority} ${PRIORITY_CLASSES[todo.priority]}`}>
                      {todo.priority}
                    </span>

                    <button
                      type="button"
                      className={`${styles.statusPill} ${inProgress ? styles.statusPillInProgress : styles.statusPillPending}`}
                      onClick={() => onToggleStatus(todo.id)}
                      aria-label={`estado: ${todo.status.replace('_', ' ')}`}
                    >
                      <Clock size={12} aria-hidden="true" />
                      <span>{todo.status.replace('_', ' ')}</span>
                    </button>

                    {editingDueDateId === todo.id ? (
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <input
                          type="date"
                          className={styles.editDateInput}
                          aria-label={`cambiar fecha ${todo.title}`}
                          defaultValue={todo.dueDate || ''}
                          onBlur={e => onSaveDueDate(todo.id, e.target.value)}
                          ref={focusOnMount}
                        />
                        <button
                          type="button"
                          className={styles.btnCancelDate}
                          aria-label="cancelar fecha"
                          onClick={onCancelEditDueDate}
                        >
                          <X size={14} aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className={styles.badgeDue}
                        onClick={() => onStartEditDueDate(todo.id)}
                        aria-label={`vencimiento: ${todo.dueDate || 'sin fecha'}`}
                      >
                        <Calendar size={12} aria-hidden="true" />
                        <span>{dueText}</span>
                      </button>
                    )}
                  </div>
                </div>

                {isDone && (
                  <div className={styles.stampCompletedSeal} aria-hidden="true">
                    <span className={styles.stampText}>HECHO</span>
                  </div>
                )}

                <button
                  type="button"
                  className={styles.btnEdit}
                  aria-label={`editar ${todo.title}`}
                  onClick={() => onEditTodo(todo)}
                >
                  <Pencil size={16} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  className={styles.btnDelete}
                  aria-label={`eliminar ${todo.title}`}
                  onClick={() => onDeleteTodo(todo.id)}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface TodoSidebarProps {
  upcomingEvents: AgendaEvent[];
  energyLevel: string;
  onSelectEnergy: (value: string) => void;
  onNavigateAgenda: () => void;
}

/** Columna lateral de To-Do: agenda asociada y registro de energía diaria. */
export const TodoSidebar: React.FC<TodoSidebarProps> = ({
  upcomingEvents,
  energyLevel,
  onSelectEnergy,
  onNavigateAgenda,
}) => (
  <div className={styles.rightColumn}>
    <Papel as="section" tinte={TINTE_DE_MODULO.agenda} aria-label="Agenda asociada">
      <div className={styles.associatedAgendaCard}>
        <div className={styles.agendaCardHeader}>
          <div className={styles.agendaCardTitleGroup}>
            <Calendar size={18} className={styles.iconPrimary} aria-hidden="true" />
            <h3 className={styles.agendaCardTitle}>Agenda Asociada</h3>
          </div>
          <span className={styles.agendaCardSubtitle}>Próximos hitos</span>
        </div>

        <div className={styles.associatedEventsList}>
          {upcomingEvents.length === 0 ? (
            <p style={{ padding: '0.75rem 0', fontStyle: 'italic', fontSize: '0.8125rem', color: 'var(--color-ink-muted)' }}>
              Sin eventos agendados próximamente.
            </p>
          ) : (
            upcomingEvents.map(event => {
              const { dayName, dayNum } = getEventDayParts(event.date);
              const cat = event.category || 'personal';
              const categoryLabel = cat.charAt(0).toUpperCase() + cat.slice(1);
              const colors = getEventCategoryColors(cat);
              const endPart = event.endTime ? ` - ${event.endTime}` : '';
              const timePart = event.startTime ? `${event.startTime}${endPart} hrs` : 'Todo el día';
              const notesPart = event.notes ? ` · ${event.notes}` : '';
              const timeMeta = `${timePart}${notesPart}`;

              return (
                <div key={event.id} className={styles.eventItem} style={{ borderLeftColor: colors.border }}>
                  <div className={styles.eventDateCol}>
                    <span className={styles.eventDayName} style={{ color: colors.dayText }}>{dayName}</span>
                    <span className={styles.eventDayNum}>{dayNum}</span>
                  </div>
                  <div className={styles.eventInfo}>
                    <h4 className={styles.eventTitle}>{event.title}</h4>
                    <p className={styles.eventMeta}>{timeMeta}</p>
                    <span className={styles.eventAreaTag}>{categoryLabel}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className={styles.agendaCardFooter}>
          <button
            type="button"
            className={styles.agendaFooterLink}
            onClick={onNavigateAgenda}
          >
            Ver vista semanal extendida en Agenda →
          </button>
        </div>
      </div>
    </Papel>

    <div className={styles.miniRemindersCard}>
      <div className={styles.miniRemindersHeader}>
        <h3 className={styles.miniRemindersTitle}>Energía de hoy</h3>
      </div>

      <div className={styles.energyMeterBox}>
        <div className={styles.energyMeterHeader}>
          <span className={styles.energyLabel}>Nivel de Energía / Presencia:</span>
          <span className={styles.energyStatus}>{energyLabel(energyLevel)}</span>
        </div>
        <div className={styles.energyButtonsRow}>
          {ENERGY_LEVELS.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              className={`${styles.energyBtn} ${energyLevel === value ? styles.energyBtnActive : ''}`}
              onClick={() => onSelectEnergy(value)}
              title={`Nivel ${label}`}
              aria-label={`Nivel ${label}`}
              aria-pressed={energyLevel === value}
            >
              <Icon size={18} aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
    </div>
  </div>
);

interface TodoAreaModalProps {
  editingArea: Area | null;
  newAreaName: string;
  newAreaColor: string;
  colorPalette: readonly string[];
  canDelete: boolean;
  onChangeName: (value: string) => void;
  onChangeColor: (color: string) => void;
  onClose: () => void;
  onSubmit: (e: React.SubmitEvent<HTMLFormElement>) => void;
  onDelete: () => void;
}

/** Modal para crear, editar o eliminar un área temática. */
export const TodoAreaModal: React.FC<TodoAreaModalProps> = ({
  editingArea,
  newAreaName,
  newAreaColor,
  colorPalette,
  canDelete,
  onChangeName,
  onChangeColor,
  onClose,
  onSubmit,
  onDelete,
}) => {
  const dialogRef = useDialogFocus();
  return (
  /* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Modal custom con useDialogFocus; excluido de <dialog> nativo en doctor.config.json por compatibilidad jsdom */
  <div
    ref={dialogRef}
    className={styles.modalOverlay}
    role="dialog"
    aria-modal="true"
    aria-label={editingArea ? 'Editar área temática' : 'Nueva área temática'}
  >
    <div className={styles.modalCard}>
      <div className={styles.modalHeader}>
        <h3 className={styles.modalTitle}>{editingArea ? 'Editar área temática' : 'Nueva área temática'}</h3>
        <button
          type="button"
          className={styles.modalCloseBtn}
          aria-label="Cerrar modal"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </div>

      <form onSubmit={onSubmit} className={styles.modalForm}>
        <label className={styles.formLabel} htmlFor="area-name-input">
          Nombre del área
        </label>
        <input
          id="area-name-input"
          type="text"
          className={styles.formInput}
          placeholder="Ej. Finanzas, Proyectos..."
          aria-label="Nombre del área"
          value={newAreaName}
          onChange={e => onChangeName(e.target.value)}
          autoFocus
        />

        {/* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Selector visual de paleta de colores en modal sin bordes de fieldset */}
        <div role="group" aria-labelledby="todo-color-label">
          <span id="todo-color-label" className={styles.formLabel}>Color identificador</span>
          <div className={styles.colorPalette}>
            {colorPalette.map(color => (
              <button
                key={color}
                type="button"
                className={`${styles.colorCircle} ${newAreaColor === color ? styles.colorCircleActive : ''}`}
                style={{ backgroundColor: color }}
                aria-label={`color ${color}`}
                aria-pressed={newAreaColor === color}
                onClick={() => onChangeColor(color)}
              />
            ))}
          </div>
        </div>

        {editingArea && (
          <div className={styles.dangerRow}>
            <button
              type="button"
              className={styles.btnDanger}
              onClick={onDelete}
              disabled={!canDelete}
              aria-describedby={!canDelete ? 'area-unica-hint' : undefined}
            >
              <Trash2 size={14} aria-hidden="true" />
              <span>Eliminar área</span>
            </button>
            {!canDelete && (
              <span id="area-unica-hint" className={styles.formHint}>
                Debe quedar al menos un área para las tareas.
              </span>
            )}
          </div>
        )}

        <div className={styles.modalActions}>
          <button
            type="button"
            className={styles.btnSecondary}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button type="submit" className={styles.btnPrimary}>
            Guardar área
          </button>
        </div>
      </form>
    </div>
  </div>
  );
};
