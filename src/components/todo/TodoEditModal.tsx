import React, { useEffect, useRef, useState } from 'react';
import { Calendar, Compass, X } from 'lucide-react';
import { sileo } from 'sileo';
import type { Area, EventCategory, Priority, TimeSlot, TodoItem, ViewType } from '../../types';
import { StorageService } from '../../services/storage';
import { parseLocalDate, toLocalDateStr } from '../../utils/localDate';
import { flushViewUpdate } from '../../utils/pageTurn';
import { runWithSuppressedDialogFocusRestore, useDialogFocus } from '../../utils/useDialogFocus';
import { useEscapeKey } from '../../utils/useEscapeKey';
import { useHoy } from '../../utils/useHoy';
import {
  MAX_TITLE_LENGTH,
  buildAgendaEventFromTodo,
  buildPlannerBlockFromTodo,
  mapAreaNameToEventCategory,
} from './todoPromotion';
import styles from '../TodoView.module.css';

interface TodoEditModalProps {
  todo: TodoItem;
  areas: Area[];
  onClose: () => void;
  onSave: (todo: TodoItem, options?: { keepOpen?: boolean }) => boolean | void;
  profileId?: string;
  hoy?: Date;
  onPromoted?: () => void;
  onNavigateToTarget?: (view: ViewType, entityType: 'planner' | 'event', entityId: string) => void;
}

/** Edita título, área, prioridad y vencimiento de una tarea, con promoción rápida a Planner o Agenda. */
export const TodoEditModal: React.FC<TodoEditModalProps> = ({
  todo,
  areas,
  onClose,
  onSave,
  profileId,
  hoy,
  onPromoted,
  onNavigateToTarget,
}) => {
  const defaultHoy = useHoy();
  const effectiveHoy = hoy ?? defaultHoy;
  const resolvedProfileId = profileId ?? todo.profileId;

  const [title, setTitle] = useState(todo.title);
  const [areaId, setAreaId] = useState(todo.areaId);
  const [priority, setPriority] = useState<Priority>(todo.priority);
  const [dueDate, setDueDate] = useState(todo.dueDate ?? '');
  const [formError, setFormError] = useState<string | null>(null);

  const [activePromotion, setActivePromotion] = useState<'planner' | 'agenda' | null>(null);
  const [promotionError, setPromotionError] = useState<string | null>(null);
  const [isPromoting, setIsPromoting] = useState(false);
  const [promotedPlannerId, setPromotedPlannerId] = useState<string | null>(null);
  const [promotedAgendaId, setPromotedAgendaId] = useState<string | null>(null);

  const [plannerDate, setPlannerDate] = useState(() => toLocalDateStr(effectiveHoy));
  const [plannerTimeSlot, setPlannerTimeSlot] = useState<TimeSlot>('mañana');

  const [agendaDate, setAgendaDate] = useState(() => toLocalDateStr(effectiveHoy));
  const [agendaStartTime, setAgendaStartTime] = useState('');
  const [agendaEndTime, setAgendaEndTime] = useState('');
  const [agendaCategory, setAgendaCategory] = useState<EventCategory>('personal');
  const [manualAgendaTitle, setManualAgendaTitle] = useState('');
  const [agendaTitleEdited, setAgendaTitleEdited] = useState(false);
  const [promotionNotes, setPromotionNotes] = useState('');

  const plannerTriggerRef = useRef<HTMLButtonElement>(null);
  const agendaTriggerRef = useRef<HTMLButtonElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const focusRafRef = useRef<number | null>(null);

  const dialogRef = useDialogFocus(true);

  useEffect(() => {
    return () => {
      if (focusRafRef.current !== null) {
        cancelAnimationFrame(focusRafRef.current);
      }
    };
  }, []);

  const collapsePromotion = (targetToFocus?: 'planner' | 'agenda') => {
    const returnTarget = targetToFocus ?? activePromotion;
    setActivePromotion(null);
    setPromotionError(null);
    if (returnTarget === 'planner') {
      plannerTriggerRef.current?.focus();
    } else if (returnTarget === 'agenda') {
      agendaTriggerRef.current?.focus();
    }
  };

  useEscapeKey(() => {
    if (activePromotion !== null) {
      collapsePromotion();
      return;
    }
    onClose();
  }, true);

  const scheduleFocus = (getElement: () => HTMLButtonElement | null) => {
    if (focusRafRef.current !== null) {
      cancelAnimationFrame(focusRafRef.current);
    }
    focusRafRef.current = requestAnimationFrame(() => {
      focusRafRef.current = null;
      const el = getElement();
      if (el?.isConnected) {
        el.focus();
      }
    });
  };

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setFormError('El título de la tarea no puede estar vacío.');
      return;
    }
    setFormError(null);
    const saved = onSave({ ...todo, title: trimmed, areaId, priority, dueDate: dueDate || undefined });
    if (saved === false) {
      setFormError('No se pudieron guardar los cambios de la tarea.');
    }
  };

  const openPromotion = (target: 'planner' | 'agenda') => {
    setFormError(null);
    setPromotionError(null);
    if (activePromotion === target) {
      collapsePromotion(target);
      return;
    }
    setPromotionNotes('');
    const defaultDate = parseLocalDate(dueDate) ? dueDate : toLocalDateStr(effectiveHoy);
    if (target === 'planner') {
      setPlannerDate(defaultDate);
    } else {
      const selectedArea = areas.find(a => a.id === areaId);
      setAgendaDate(defaultDate);
      setAgendaCategory(mapAreaNameToEventCategory(selectedArea?.name));
      setAgendaTitleEdited(false);
      setManualAgendaTitle('');
    }
    setActivePromotion(target);
  };

  const trimmedDraftTitle = title.trim();
  const agendaTitle = agendaTitleEdited
    ? manualAgendaTitle
    : trimmedDraftTitle.slice(0, MAX_TITLE_LENGTH);
  const showTruncationNotice =
    trimmedDraftTitle.length > MAX_TITLE_LENGTH &&
    (!agendaTitleEdited || agendaTitle.length === MAX_TITLE_LENGTH);

  const handleConfirmPromotion = () => {
    if (isPromoting || !activePromotion) return;
    if (!trimmedDraftTitle) {
      setPromotionError('El título de la tarea no puede estar vacío.');
      return;
    }

    const result =
      activePromotion === 'planner'
        ? buildPlannerBlockFromTodo({
            profileId: resolvedProfileId,
            title: trimmedDraftTitle,
            priority,
            date: plannerDate,
            timeSlot: plannerTimeSlot,
            notes: promotionNotes,
          })
        : buildAgendaEventFromTodo({
            profileId: resolvedProfileId,
            title: agendaTitle,
            date: agendaDate,
            startTime: agendaStartTime,
            endTime: agendaEndTime,
            category: agendaCategory,
            notes: promotionNotes,
          });

    if (!result.ok) {
      setPromotionError(result.error);
      return;
    }

    setIsPromoting(true);
    try {
      const normalizedDraftDue = dueDate || undefined;
      const normalizedTodoDue = todo.dueDate || undefined;
      const draftChanged =
        trimmedDraftTitle !== todo.title ||
        areaId !== todo.areaId ||
        priority !== todo.priority ||
        normalizedDraftDue !== normalizedTodoDue;

      if (draftChanged) {
        const savedDraft = onSave(
          { ...todo, title: trimmedDraftTitle, areaId, priority, dueDate: normalizedDraftDue },
          { keepOpen: true },
        );
        if (savedDraft === false) {
          setPromotionError('No se pudieron guardar los cambios de la tarea.');
          return;
        }
      }

      if ('block' in result) {
        if (StorageService.savePlanner(result.block) === false) {
          setPromotionError('No se pudo guardar el bloque en el Planner.');
          return;
        }
        setActivePromotion(null);
        setPromotionError(null);
        setPromotedPlannerId(result.block.id);
        sileo.success({ title: 'Enviada a Planner' });
        onPromoted?.();
        scheduleFocus(() => (onNavigateToTarget ? plannerTriggerRef.current : cancelBtnRef.current));
      } else {
        if (StorageService.saveEvent(result.event) === false) {
          setPromotionError('No se pudo guardar el evento en la Agenda.');
          return;
        }
        setActivePromotion(null);
        setPromotionError(null);
        setPromotedAgendaId(result.event.id);
        sileo.success({ title: 'Agendada en Agenda' });
        onPromoted?.();
        scheduleFocus(() => (onNavigateToTarget ? agendaTriggerRef.current : cancelBtnRef.current));
      }
    } finally {
      setIsPromoting(false);
    }
  };

  const handleNavigate = (view: ViewType, entityType: 'planner' | 'event', entityId: string) => {
    if (!onNavigateToTarget) return;
    runWithSuppressedDialogFocusRestore(() => {
      flushViewUpdate(() => onClose());
    });
    onNavigateToTarget(view, entityType, entityId);
  };

  const notesField = (id: string) => (
    <div className={styles.promotionField}>
      <label className={styles.formLabel} htmlFor={id}>
        Notas (opcional)
      </label>
      <textarea
        id={id}
        rows={2}
        className={`${styles.formInput} ${styles.promotionNotes}`}
        value={promotionNotes}
        onChange={e => setPromotionNotes(e.target.value)}
      />
    </div>
  );

  return (
    /* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Modal custom con useDialogFocus; excluido de <dialog> nativo en doctor.config.json por compatibilidad jsdom */
    <div ref={dialogRef} className={styles.modalOverlay} role="dialog" aria-modal="true" aria-label="Editar tarea">
      <div className={styles.modalCard}>
        <div className={styles.modalHeader}>
          <h3 className={styles.modalTitle}>Editar tarea</h3>
          <button type="button" className={styles.modalCloseBtn} aria-label="Cerrar modal" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className={styles.modalForm}>
          <label className={styles.formLabel} htmlFor="todo-edit-title">
            Título
          </label>
          <input
            id="todo-edit-title"
            type="text"
            className={styles.formInput}
            value={title}
            onChange={e => setTitle(e.target.value)}
            required
            autoFocus
          />

          <label className={styles.formLabel} htmlFor="todo-edit-area">
            Área
          </label>
          <select id="todo-edit-area" className={styles.formInput} value={areaId} onChange={e => setAreaId(e.target.value)}>
            {areas.map(a => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <label className={styles.formLabel} htmlFor="todo-edit-priority">
            Prioridad
          </label>
          <select
            id="todo-edit-priority"
            className={styles.formInput}
            value={priority}
            onChange={e => setPriority(e.target.value as Priority)}
          >
            <option value="alta">Alta</option>
            <option value="media">Media</option>
            <option value="baja">Baja</option>
          </select>

          <label className={styles.formLabel} htmlFor="todo-edit-due">
            Fecha de vencimiento
          </label>
          <input
            id="todo-edit-due"
            type="date"
            className={styles.formInput}
            value={dueDate}
            onChange={e => setDueDate(e.target.value)}
          />

          {formError && (
            <p className={styles.promotionError} role="alert">
              {formError}
            </p>
          )}

          <div className={styles.modalActions}>
            <button ref={cancelBtnRef} type="button" className={styles.btnSecondary} onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className={styles.btnPrimary}>
              Guardar cambios
            </button>
          </div>
        </form>

        <div className={styles.promotionSection}>
          <div className={styles.promotionActions}>
            {promotedPlannerId ? (
              <button
                ref={plannerTriggerRef}
                type="button"
                className={styles.promotionTriggerBtn}
                disabled={!onNavigateToTarget}
                onClick={() => handleNavigate('planner', 'planner', promotedPlannerId)}
              >
                <Compass size={15} aria-hidden="true" />
                <span>Ver en Planner</span>
              </button>
            ) : (
              <button
                ref={plannerTriggerRef}
                type="button"
                className={styles.promotionTriggerBtn}
                aria-expanded={activePromotion === 'planner'}
                aria-controls="todo-promotion-panel-planner"
                onClick={() => openPromotion('planner')}
              >
                <Compass size={15} aria-hidden="true" />
                <span>Llevar a Planner</span>
              </button>
            )}

            {promotedAgendaId ? (
              <button
                ref={agendaTriggerRef}
                type="button"
                className={styles.promotionTriggerBtn}
                disabled={!onNavigateToTarget}
                onClick={() => handleNavigate('agenda', 'event', promotedAgendaId)}
              >
                <Calendar size={15} aria-hidden="true" />
                <span>Ver en Agenda</span>
              </button>
            ) : (
              <button
                ref={agendaTriggerRef}
                type="button"
                className={styles.promotionTriggerBtn}
                aria-expanded={activePromotion === 'agenda'}
                aria-controls="todo-promotion-panel-agenda"
                onClick={() => openPromotion('agenda')}
              >
                <Calendar size={15} aria-hidden="true" />
                <span>Agendar en Agenda</span>
              </button>
            )}
          </div>

          {activePromotion === 'planner' && (
            <div id="todo-promotion-panel-planner" className={styles.promotionPanel}>
              <div className={styles.promotionField}>
                <label className={styles.formLabel} htmlFor="todo-promo-planner-date">
                  Fecha en Planner
                </label>
                <input
                  id="todo-promo-planner-date"
                  type="date"
                  className={styles.formInput}
                  value={plannerDate}
                  onChange={e => setPlannerDate(e.target.value)}
                />
              </div>

              <div className={styles.promotionField}>
                <label className={styles.formLabel} htmlFor="todo-promo-planner-slot">
                  Franja horaria
                </label>
                <select
                  id="todo-promo-planner-slot"
                  className={styles.formInput}
                  value={plannerTimeSlot}
                  onChange={e => setPlannerTimeSlot(e.target.value as TimeSlot)}
                >
                  <option value="mañana">Mañana</option>
                  <option value="tarde">Tarde</option>
                  <option value="noche">Noche</option>
                  <option value="meta">Meta</option>
                </select>
              </div>

              {notesField('todo-promo-planner-notes')}

              {promotionError && (
                <p className={styles.promotionError} role="alert">
                  {promotionError}
                </p>
              )}

              <div className={styles.promotionPanelActions}>
                <button type="button" className={styles.btnSecondary} onClick={() => collapsePromotion('planner')}>
                  Cancelar
                </button>
                <button type="button" className={styles.btnPrimary} disabled={isPromoting} onClick={handleConfirmPromotion}>
                  Confirmar Planner
                </button>
              </div>
            </div>
          )}

          {activePromotion === 'agenda' && (
            <div id="todo-promotion-panel-agenda" className={styles.promotionPanel}>
              <div className={styles.promotionField}>
                <label className={styles.formLabel} htmlFor="todo-promo-agenda-title">
                  Título en Agenda
                </label>
                <input
                  id="todo-promo-agenda-title"
                  type="text"
                  maxLength={MAX_TITLE_LENGTH}
                  className={styles.formInput}
                  value={agendaTitle}
                  onChange={e => {
                    setAgendaTitleEdited(true);
                    setManualAgendaTitle(e.target.value);
                  }}
                />
                {showTruncationNotice && (
                  <p className={styles.promotionNotice}>
                    El título se ajustó a {MAX_TITLE_LENGTH} caracteres para Agenda.
                  </p>
                )}
              </div>

              <div className={styles.promotionField}>
                <label className={styles.formLabel} htmlFor="todo-promo-agenda-date">
                  Fecha en Agenda
                </label>
                <input
                  id="todo-promo-agenda-date"
                  type="date"
                  className={styles.formInput}
                  value={agendaDate}
                  onChange={e => setAgendaDate(e.target.value)}
                />
              </div>

              <div className={styles.promotionTimeRow}>
                <div className={styles.promotionField}>
                  <label className={styles.formLabel} htmlFor="todo-promo-agenda-start">
                    Hora inicio (opcional)
                  </label>
                  <input
                    id="todo-promo-agenda-start"
                    type="time"
                    className={styles.formInput}
                    value={agendaStartTime}
                    onChange={e => setAgendaStartTime(e.target.value)}
                  />
                </div>
                <div className={styles.promotionField}>
                  <label className={styles.formLabel} htmlFor="todo-promo-agenda-end">
                    Hora fin (opcional)
                  </label>
                  <input
                    id="todo-promo-agenda-end"
                    type="time"
                    className={styles.formInput}
                    value={agendaEndTime}
                    onChange={e => setAgendaEndTime(e.target.value)}
                  />
                </div>
              </div>

              <div className={styles.promotionField}>
                <label className={styles.formLabel} htmlFor="todo-promo-agenda-category">
                  Categoría
                </label>
                <select
                  id="todo-promo-agenda-category"
                  className={styles.formInput}
                  value={agendaCategory}
                  onChange={e => setAgendaCategory(e.target.value as EventCategory)}
                >
                  <option value="trabajo">Trabajo</option>
                  <option value="personal">Personal</option>
                  <option value="urgente">Urgente</option>
                  <option value="estudio">Estudio</option>
                  <option value="universidad">Universidad</option>
                </select>
              </div>

              {notesField('todo-promo-agenda-notes')}

              {promotionError && (
                <p className={styles.promotionError} role="alert">
                  {promotionError}
                </p>
              )}

              <div className={styles.promotionPanelActions}>
                <button type="button" className={styles.btnSecondary} onClick={() => collapsePromotion('agenda')}>
                  Cancelar
                </button>
                <button type="button" className={styles.btnPrimary} disabled={isPromoting} onClick={handleConfirmPromotion}>
                  Confirmar Agenda
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
