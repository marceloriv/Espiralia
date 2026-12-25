import type { DayOfWeek, EventCategory, PlannerBlock, Priority, TimeSlot } from '../../types';
import { defaultEndTime, isoWeekKey, parseLocalDate } from '../../utils/localDate';
import { MAX_TITLE_LENGTH, validateEventForm } from '../agenda/eventForm';
import type { EventFormResult, EventFormState } from '../agenda/eventForm';

export type PlannerPromotionResult = { ok: true; block: PlannerBlock } | { ok: false; error: string };

let fallbackSeq = 0;

const generateUniqueId = (prefix: string): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return `${prefix}-${Date.now()}-${buf[0].toString(36)}`;
  }
  fallbackSeq += 1;
  return `${prefix}-${Date.now()}-${fallbackSeq.toString(36)}`;
};

/** Mapea un nombre de área de tareas hacia `EventCategory` con respaldo `'personal'`. */
export const mapAreaNameToEventCategory = (areaName?: string): EventCategory => {
  if (!areaName) return 'personal';
  const normalized = areaName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (normalized === 'trabajo') return 'trabajo';
  if (normalized === 'estudio' || normalized === 'estudios') return 'estudio';
  if (normalized === 'universidad') return 'universidad';
  if (normalized === 'urgente') return 'urgente';
  return 'personal';
};

export interface BuildPlannerBlockInput {
  profileId: string;
  title: string;
  priority: Priority;
  date: string;
  timeSlot: TimeSlot;
  notes: string;
}

/** Construye un `PlannerBlock` semanal validando título y fecha de calendario en hora local. */
export const buildPlannerBlockFromTodo = ({
  profileId,
  title,
  priority,
  date,
  timeSlot,
  notes,
}: BuildPlannerBlockInput): PlannerPromotionResult => {
  const trimmedTitle = title.trim();
  if (!trimmedTitle) return { ok: false, error: 'El título es obligatorio' };

  const parsedDate = parseLocalDate(date);
  if (!parsedDate) return { ok: false, error: 'La fecha no es válida' };

  const trimmedNotes = notes.trim();
  const block: PlannerBlock = {
    id: generateUniqueId('pb'),
    profileId,
    period: 'semanal',
    timeSlot,
    title: trimmedTitle,
    priority,
    completed: false,
    dayOfWeek: parsedDate.getDay() as DayOfWeek,
    weekKey: isoWeekKey(parsedDate),
    ...(trimmedNotes ? { notes: trimmedNotes } : {}),
  };
  return { ok: true, block };
};

export interface BuildAgendaEventInput {
  profileId: string;
  title: string;
  date: string;
  startTime?: string;
  endTime?: string;
  category: EventCategory;
  notes: string;
}

/** Construye un `AgendaEvent` validando fecha calendario, horarios y límite de título. */
export const buildAgendaEventFromTodo = ({
  profileId,
  title,
  date,
  startTime = '',
  endTime = '',
  category,
  notes,
}: BuildAgendaEventInput): EventFormResult => {
  if (!parseLocalDate(date)) return { ok: false, error: 'La fecha no es válida' };

  const trimmedStart = startTime.trim();
  const trimmedEnd = endTime.trim();
  const allDay = !trimmedStart && !trimmedEnd;
  const effectiveEnd = trimmedStart && !trimmedEnd ? defaultEndTime(trimmedStart) : trimmedEnd;
  const trimmedNotes = notes.trim();

  const form: EventFormState = {
    title,
    date,
    allDay,
    startTime: allDay ? '09:00' : trimmedStart,
    endTime: allDay ? '10:00' : effectiveEnd,
    category,
    repeatWeekly: false,
    daysOfWeek: [],
    until: '',
    ...(trimmedNotes ? { notes: trimmedNotes } : {}),
  };
  return validateEventForm(form, profileId, () => generateUniqueId('e'));
};

export { MAX_TITLE_LENGTH };
