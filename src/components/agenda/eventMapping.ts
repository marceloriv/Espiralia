import type { EventInput } from '@fullcalendar/react';
import type { AgendaEvent, CategoryFilter, EventCategory } from '../../types';
import { addDaysToDateStr, defaultEndTime, parseLocalDate, toLocalDateStr, toLocalTimeStr } from '../../utils/localDate';
import { DEFAULT_CATEGORY } from './eventForm';

export type { CategoryFilter };

export const CATEGORIES: EventCategory[] = ['trabajo', 'personal', 'urgente', 'estudio', 'universidad'];
export const FILTERS: CategoryFilter[] = ['todas', ...CATEGORIES];
export const FILTER_LABELS: Record<CategoryFilter, string> = {
  todas: 'Todas',
  trabajo: 'Trabajo',
  personal: 'Personal',
  urgente: 'Urgente',
  estudio: 'Estudio',
  universidad: 'Universidad',
};

// Solo el color: FullCalendar 7 no tiene textColor (la prop es contrastColor y el tema forma la usa solo sin color-mix).
// El tema escribe el título con el color del texto sobre un tinte claro de este color.
export const CATEGORY_COLORS: Record<EventCategory, { color: string }> = {
  trabajo: { color: 'var(--color-accent-teal)' },
  personal: { color: 'var(--color-primary)' },
  urgente: { color: 'var(--color-error)' },
  estudio: { color: 'var(--color-accent-amber)' },
  universidad: { color: 'var(--color-primary-soft)' },
};

export const WEEK_DAYS = [
  { value: 1, short: 'Lu', long: 'Lunes' },
  { value: 2, short: 'Ma', long: 'Martes' },
  { value: 3, short: 'Mi', long: 'Miércoles' },
  { value: 4, short: 'Ju', long: 'Jueves' },
  { value: 5, short: 'Vi', long: 'Viernes' },
  { value: 6, short: 'Sá', long: 'Sábado' },
  { value: 0, short: 'Do', long: 'Domingo' },
];

// Un evento sin categoría, o con una fuera de la lista (la Acción Rápida guardó 'salud' y 'general'), se muestra
// como la de por defecto. El valor guardado no se reescribe: hay perfiles con esos eventos en localStorage.
export const categoryOf = (ev: AgendaEvent): EventCategory =>
  ev.category && CATEGORIES.includes(ev.category) ? ev.category : DEFAULT_CATEGORY;

export const toCalendarEvent = (ev: AgendaEvent): EventInput => {
  const base = { id: ev.id, title: ev.title, ...CATEGORY_COLORS[categoryOf(ev)] };
  const endTime = ev.startTime ? (ev.endTime ?? defaultEndTime(ev.startTime)) : undefined;

  if (ev.recurrence) {
    return {
      ...base,
      daysOfWeek: ev.recurrence.daysOfWeek,
      startRecur: ev.date,
      // endRecur es exclusivo en FullCalendar; until es inclusivo en el modelo.
      ...(ev.recurrence.until ? { endRecur: addDaysToDateStr(ev.recurrence.until, 1) } : {}),
      ...(ev.startTime ? { startTime: ev.startTime, endTime } : { allDay: true }),
      editable: false,
    };
  }
  if (!ev.startTime) return { ...base, start: ev.date, allDay: true };
  return { ...base, start: `${ev.date}T${ev.startTime}`, end: `${ev.date}T${endTime}`, allDay: false };
};

/** Aplica un arrastre/redimensionado. Devuelve null si el resultado no cabe en un solo día. */
export const applyTimeChange = (
  ev: AgendaEvent,
  start: Date | null,
  end: Date | null,
  allDay: boolean,
): AgendaEvent | null => {
  if (!start) return null;
  const date = toLocalDateStr(start);

  if (allDay) {
    if (end && toLocalDateStr(end) !== addDaysToDateStr(date, 1)) return null;
    const next: AgendaEvent = { ...ev, date };
    delete next.startTime;
    delete next.endTime;
    return next;
  }

  const endDate = end ?? new Date(start.getTime() + 60 * 60 * 1000);
  if (toLocalDateStr(endDate) !== date) return null;
  return { ...ev, date, startTime: toLocalTimeStr(start), endTime: toLocalTimeStr(endDate) };
};

export const occursOn = (ev: AgendaEvent, dateStr: string): boolean => {
  if (!ev.recurrence) return ev.date === dateStr;
  if (dateStr < ev.date) return false;
  const validUntil = ev.recurrence.until && parseLocalDate(ev.recurrence.until) ? ev.recurrence.until : undefined;
  if (validUntil && dateStr > validUntil) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  return ev.recurrence.daysOfWeek.includes(new Date(y, m - 1, d).getDay());
};

const findMatchingDay = (
  ev: AgendaEvent,
  start: string,
  step: 1 | -1,
  minDate: string,
  maxDate?: string,
): string | null => {
  for (let i = 0; i < 7; i += 1) {
    const candidate = addDaysToDateStr(start, i * step);
    if (candidate < minDate) break;
    if (maxDate && candidate > maxDate) break;
    if (occursOn(ev, candidate)) return candidate;
  }
  return null;
};

/** Calcula la fecha objetivo para aterrizar sobre un evento único o recurrente. */
export const findLandingDate = (ev: AgendaEvent, selectedDate: string, todayStr: string): string => {
  const validEvDate = parseLocalDate(ev.date) ? ev.date : todayStr;
  if (!ev.recurrence) return validEvDate;
  if (occursOn(ev, selectedDate)) return selectedDate;

  const validUntil = ev.recurrence.until && parseLocalDate(ev.recurrence.until) ? ev.recurrence.until : undefined;
  if (validUntil && validUntil < todayStr) {
    return findMatchingDay(ev, validUntil, -1, validEvDate) ?? validEvDate;
  }

  const startSearch = validEvDate > todayStr ? validEvDate : todayStr;
  const ahead = findMatchingDay(ev, startSearch, 1, validEvDate, validUntil);
  if (ahead) return ahead;
  if (validEvDate > todayStr) return validEvDate;
  return findMatchingDay(ev, todayStr, -1, validEvDate) ?? validEvDate;
};

/** ¿Cae al menos un día de la serie entre su inicio y su término? Basta revisar una semana. */
const tieneRepeticiones = (ev: AgendaEvent): boolean => {
  for (let i = 0; i < 7; i++) {
    const dia = addDaysToDateStr(ev.date, i);
    if (ev.recurrence?.until && dia > ev.recurrence.until) return false;
    if (occursOn(ev, dia)) return true;
  }
  return false;
};

/**
 * Quita un día de una serie partiéndola: la parte anterior conserva el id y la posterior recibe uno nuevo.
 * Devuelve las partes que todavía tienen repeticiones (de 0 a 2). FullCalendar no dibuja excepciones sin el plugin rrule.
 */
export const removeOccurrence = (ev: AgendaEvent, date: string, newId: () => string): AgendaEvent[] => {
  if (!ev.recurrence) return [];
  const quedan: AgendaEvent[] = [];
  if (date > ev.date) {
    const antes: AgendaEvent = { ...ev, recurrence: { ...ev.recurrence, until: addDaysToDateStr(date, -1) } };
    if (tieneRepeticiones(antes)) quedan.push(antes);
  }
  const despues: AgendaEvent = { ...ev, id: newId(), date: addDaysToDateStr(date, 1) };
  if ((!ev.recurrence.until || despues.date <= ev.recurrence.until) && tieneRepeticiones(despues)) quedan.push(despues);
  return quedan;
};

export const countByCategory = (events: AgendaEvent[]): Record<CategoryFilter, number> => {
  const counts: Record<CategoryFilter, number> = {
    todas: events.length,
    trabajo: 0,
    personal: 0,
    urgente: 0,
    estudio: 0,
    universidad: 0,
  };
  for (const ev of events) counts[categoryOf(ev)] += 1;
  return counts;
};
