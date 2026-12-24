import type { AgendaEvent, EventCategory, EventRecurrence } from '../../types';
import { defaultEndTime } from '../../utils/localDate';
import { occursOn } from './eventMapping';

export const MAX_TITLE_LENGTH = 120;
export const MAX_NOTES_LENGTH = 2000;
export const DEFAULT_CATEGORY: EventCategory = 'personal';

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface EventFormState {
  editingId?: string;
  notes?: string;
  title: string;
  date: string;
  allDay: boolean;
  startTime: string;
  endTime: string;
  category: EventCategory;
  repeatWeekly: boolean;
  daysOfWeek: number[];
  until: string; // '' = sin término
  /** Al editar una serie: el día que se cambia solo. Guardar quita ese día de la serie y crea un evento suelto. */
  soloDia?: string;
}

export type EventFormResult = { ok: true; event: AgendaEvent } | { ok: false; error: string };

export const emptyEventForm = (date: string): EventFormState => ({
  title: '',
  date,
  allDay: false,
  startTime: '09:00',
  endTime: '10:00',
  category: DEFAULT_CATEGORY,
  repeatWeekly: false,
  daysOfWeek: [],
  until: '',
});

export const eventFormFromEvent = (ev: AgendaEvent): EventFormState => ({
  editingId: ev.id,
  notes: ev.notes,
  title: ev.title,
  date: ev.date,
  allDay: !ev.startTime,
  startTime: ev.startTime ?? '09:00',
  endTime: ev.endTime ?? (ev.startTime ? defaultEndTime(ev.startTime) : '10:00'),
  category: ev.category ?? DEFAULT_CATEGORY,
  repeatWeekly: Boolean(ev.recurrence),
  daysOfWeek: ev.recurrence?.daysOfWeek ?? [],
  until: ev.recurrence?.until ?? '',
});

const validateEventTime = (form: EventFormState): string | null => {
  if (form.allDay) return null;
  if (!TIME_RE.test(form.startTime) || !TIME_RE.test(form.endTime)) {
    return 'Las horas deben tener formato HH:mm';
  }
  if (form.endTime <= form.startTime) {
    return 'La hora de término debe ser posterior a la de inicio';
  }
  return null;
};

const buildEventRecurrence = (form: EventFormState): { ok: true; recurrence?: EventRecurrence } | { ok: false; error: string } => {
  if (!form.repeatWeekly) return { ok: true };
  if (form.daysOfWeek.length === 0) return { ok: false, error: 'Elige al menos un día para repetir' };
  if (form.until && (!DATE_RE.test(form.until) || form.until < form.date)) {
    return { ok: false, error: 'La fecha de término de la repetición no puede ser anterior al inicio' };
  }
  return {
    ok: true,
    recurrence: {
      daysOfWeek: [...form.daysOfWeek].sort((a, b) => a - b),
      ...(form.until ? { until: form.until } : {}),
    },
  };
};

/** Valida el formulario (frontera de input del usuario) y arma el AgendaEvent a guardar. */
export const validateEventForm = (
  form: EventFormState,
  profileId: string,
  newId: () => string = () => `e-${Date.now()}`,
): EventFormResult => {
  const title = form.title.trim();
  if (!title) return { ok: false, error: 'El título es obligatorio' };
  if (title.length > MAX_TITLE_LENGTH) {
    return { ok: false, error: `El título no puede superar ${MAX_TITLE_LENGTH} caracteres` };
  }
  if (!DATE_RE.test(form.date)) return { ok: false, error: 'La fecha no es válida' };

  const timeError = validateEventTime(form);
  if (timeError) return { ok: false, error: timeError };

  const recurrenceResult = buildEventRecurrence(form);
  if (!recurrenceResult.ok) return recurrenceResult;

  const event: AgendaEvent = { id: form.editingId ?? newId(), profileId, title, date: form.date, category: form.category };
  if (!form.allDay) {
    event.startTime = form.startTime;
    event.endTime = form.endTime;
  }
  const notes = form.notes?.trim();
  if (notes) event.notes = notes;
  if (recurrenceResult.recurrence) event.recurrence = recurrenceResult.recurrence;
  return { ok: true, event };
};

/** Algo escrito a mano: un formulario nuevo con esto es un borrador. */
export const hasFormText = (form: EventFormState): boolean => Boolean(form.title.trim() || form.notes?.trim());

/** Los días de repetición no tienen orden y unas notas en blanco son lo mismo que no tenerlas. */
export const sameEventForm = (a: EventFormState, b: EventFormState): boolean => {
  const comparable = (form: EventFormState, key: keyof EventFormState): string => {
    if (key === 'daysOfWeek') return [...form.daysOfWeek].sort((x, y) => x - y).join();
    if (key === 'notes') return form.notes?.trim() ?? '';
    return String(form[key] ?? '');
  };
  const keys = Object.keys({ ...a, ...b }) as (keyof EventFormState)[];
  return keys.every(key => comparable(a, key) === comparable(b, key));
};

/**
 * Lleva al formulario en edición solo lo que el arrastre cambió; lo escrito en los demás campos se conserva.
 * Si el día marcado con «soloDia» ya no es de la serie movida, se desmarca.
 */
export const afterDrag = (form: EventFormState, before: AgendaEvent, after: AgendaEvent): EventFormState => {
  const antes = eventFormFromEvent(before);
  const ahora = eventFormFromEvent(after);
  const movido = (['date', 'allDay', 'startTime', 'endTime', 'daysOfWeek', 'until'] as const).filter(
    key => String(antes[key]) !== String(ahora[key]),
  );
  return {
    ...form,
    ...Object.fromEntries(movido.map(key => [key, ahora[key]])),
    soloDia: form.soloDia && occursOn(after, form.soloDia) ? form.soloDia : undefined,
  };
};
