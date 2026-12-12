import type { AgendaEvent, EventCategory, EventRecurrence } from '../types';
import { toLocalDateStr, toLocalTimeStr } from '../utils/localDate';

export interface IcsExportOptions {
  category?: string;
  startDate?: string;
  endDate?: string;
}

/** Sufijo de los UID que escribe Espiralia: al reimportar su propio archivo se recupera el id original. */
const UID_PROPIO = '@espiralia.local';
/** Días de RFC 5545; el índice es el de `Date.getDay()` (0 = domingo). */
const DIAS_ICS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const CATEGORIAS: EventCategory[] = ['trabajo', 'personal', 'urgente', 'estudio', 'universidad'];

const escapeIcs = (str: string): string =>
  str
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');

const unescapeIcs = (str: string): string =>
  str
    .replace(/\\n/g, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');

const formatIcsDateTime = (dateStr: string, timeStr?: string): string => {
  const cleanDate = dateStr.replace(/-/g, '');
  if (!timeStr) {
    return cleanDate;
  }
  const cleanTime = timeStr.replace(/:/g, '') + '00';
  return `${cleanDate}T${cleanTime}`;
};

/**
 * Fecha y hora locales de un DTSTART, DTEND o UNTIL. Con sufijo `Z` el valor es UTC y se pasa a la hora local.
 * ponytail: con TZID la hora se toma como local; acierta cuando el TZID es la zona del navegador, que es el caso
 * de un calendario personal. Convertir entre zonas pide la base de datos de husos (Temporal).
 */
const parseIcsDateTime = (dtStr: string): { date: string; time?: string } | null => {
  const val = (dtStr.includes(':') ? dtStr.split(':').pop()! : dtStr).trim();
  const match = val.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!match) {
    return null;
  }
  const [, y, mo, d, h, mi, s, utc] = match;
  const yearNum = Number(y);
  const monthNum = Number(mo);
  const dayNum = Number(d);
  const check = new Date(yearNum, monthNum - 1, dayNum);
  if (check.getFullYear() !== yearNum || check.getMonth() !== monthNum - 1 || check.getDate() !== dayNum) {
    return null;
  }
  if (h !== undefined && mi !== undefined) {
    const hNum = Number(h);
    const miNum = Number(mi);
    const sNum = Number(s ?? 0);
    if (hNum > 23 || miNum > 59 || sNum > 59) return null;
    if (utc) {
      const local = new Date(Date.UTC(yearNum, monthNum - 1, dayNum, hNum, miNum, sNum));
      return { date: toLocalDateStr(local), time: toLocalTimeStr(local) };
    }
    return { date: `${y}-${mo}-${d}`, time: `${h}:${mi}` };
  }
  return { date: `${y}-${mo}-${d}` };
};

const rruleDe = (ev: AgendaEvent): string | null => {
  if (!ev.recurrence) return null;
  const dias = ev.recurrence.daysOfWeek.map(d => DIAS_ICS[d]).join(',');
  // UNTIL lleva hora si DTSTART la lleva (RFC 5545 §3.3.10); el último día de la serie entra completo.
  const untilSuffix = ev.startTime ? 'T235959' : '';
  const until = ev.recurrence.until ? `;UNTIL=${ev.recurrence.until.replace(/-/g, '')}${untilSuffix}` : '';
  return `RRULE:FREQ=WEEKLY;BYDAY=${dias}${until}`;
};

/** Series semanales o diarias sin intervalo. Otras reglas (mensuales, cada N semanas) se importan como un solo evento. */
const recurrenceDe = (rrule: string, date: string): EventRecurrence | undefined => {
  const partes = Object.fromEntries(rrule.split(';').map(p => p.split('=') as [string, string]));
  if (partes.INTERVAL && partes.INTERVAL !== '1') return undefined;

  let daysOfWeek: number[];
  if (partes.FREQ === 'DAILY') {
    daysOfWeek = [0, 1, 2, 3, 4, 5, 6];
  } else if (partes.FREQ === 'WEEKLY') {
    daysOfWeek = partes.BYDAY
      ? partes.BYDAY.split(',').map(d => DIAS_ICS.indexOf(d.slice(-2))).filter(d => d >= 0)
      : [new Date(`${date}T12:00:00`).getDay()];
  } else {
    return undefined;
  }
  if (daysOfWeek.length === 0) return undefined;

  const until = partes.UNTIL ? parseIcsDateTime(partes.UNTIL)?.date : undefined;
  return { daysOfWeek: [...new Set(daysOfWeek)].sort((a, b) => a - b), ...(until ? { until } : {}) };
};

/** El mismo UID da siempre el mismo id: reimportar un archivo reemplaza sus eventos en vez de duplicarlos. */
const idDesdeUid = (uid: string): string =>
  uid.endsWith(UID_PROPIO) ? uid.slice(0, -UID_PROPIO.length) : `ics-${uid.replace(/[^A-Za-z0-9@._-]/g, '_')}`;

interface ParsedVEventState {
  event: Partial<AgendaEvent>;
  rrule?: string;
  rawDtEnd?: string;
}

const resolveParsedEndTime = (rawDtEnd: string, date: string, startTime: string): string | undefined => {
  const endParsed = parseIcsDateTime(rawDtEnd);
  if (!endParsed?.time) return undefined;
  if (endParsed.date > date) return '23:59';
  if (endParsed.date === date && endParsed.time > startTime) return endParsed.time;
  return undefined;
};

const finalizeVEvent = ({ event, rrule, rawDtEnd }: ParsedVEventState): AgendaEvent | null => {
  if (rawDtEnd && event.date && event.startTime) {
    const endTime = resolveParsedEndTime(rawDtEnd, event.date, event.startTime);
    if (endTime) event.endTime = endTime;
  }
  if (!event.title || !event.date) return null;
  const recurrence = rrule ? recurrenceDe(rrule, event.date) : undefined;
  return {
    ...event,
    id: event.id ?? `ev-ics-${Date.now()}-${crypto.getRandomValues(new Uint32Array(1))[0].toString(36).slice(0, 5)}`,
    ...(recurrence ? { recurrence } : {}),
  } as AgendaEvent;
};

const applyVEventLine = (trimmed: string, state: ParsedVEventState): void => {
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx === -1) return;

  const propName = trimmed.slice(0, colonIdx).split(';')[0].toUpperCase();
  const propValue = trimmed.slice(colonIdx + 1);

  switch (propName) {
    case 'UID':
      state.event.id = idDesdeUid(unescapeIcs(propValue));
      break;
    case 'SUMMARY':
      state.event.title = unescapeIcs(propValue);
      break;
    case 'DESCRIPTION':
      state.event.notes = unescapeIcs(propValue);
      break;
    case 'DTSTART': {
      const parsedStart = parseIcsDateTime(trimmed);
      if (parsedStart) {
        state.event.date = parsedStart.date;
        if (parsedStart.time) state.event.startTime = parsedStart.time;
      }
      break;
    }
    case 'DTEND':
      state.rawDtEnd = trimmed;
      break;
    case 'RRULE':
      // ponytail: EXDATE no se lee; una serie con días quitados llega completa.
      state.rrule = propValue;
      break;
    case 'CATEGORIES': {
      const cat = propValue.toLowerCase().split(',')[0].trim();
      if ((CATEGORIAS as string[]).includes(cat)) {
        state.event.category = cat as EventCategory;
      }
      break;
    }
    default:
      break;
  }
};

interface IcsParserContext {
  profileId: string;
  events: AgendaEvent[];
  state: ParsedVEventState | null;
  nestedDepth: number;
}

const processIcsLine = (ctx: IcsParserContext, trimmed: string): void => {
  if (!ctx.state) {
    if (trimmed === 'BEGIN:VEVENT') {
      ctx.state = { event: { profileId: ctx.profileId } };
      ctx.nestedDepth = 0;
    }
    return;
  }

  if (ctx.nestedDepth === 0 && trimmed === 'END:VEVENT') {
    const built = finalizeVEvent(ctx.state);
    if (built) ctx.events.push(built);
    ctx.state = null;
    return;
  }

  if (trimmed.startsWith('BEGIN:')) {
    ctx.nestedDepth++;
    return;
  }
  if (ctx.nestedDepth > 0) {
    if (trimmed.startsWith('END:')) ctx.nestedDepth--;
    return;
  }

  applyVEventLine(trimmed, ctx.state);
};

export const IcsService = {
  exportToIcs(events: AgendaEvent[], options?: IcsExportOptions): string {
    const filtered = events.filter(e => {
      if (options?.category && e.category?.toLowerCase() !== options.category.toLowerCase()) {
        return false;
      }
      if (options?.startDate && e.date < options.startDate) {
        return false;
      }
      if (options?.endDate && e.date > options.endDate) {
        return false;
      }
      return true;
    });

    const lines: string[] = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Espiralia//ES',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
    ];

    for (const ev of filtered) {
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${ev.id}${UID_PROPIO}`);
      lines.push(`DTSTAMP:${formatIcsDateTime(new Date().toISOString().slice(0, 10), '00:00')}Z`);
      lines.push(`SUMMARY:${escapeIcs(ev.title)}`);

      if (ev.startTime) {
        lines.push(`DTSTART:${formatIcsDateTime(ev.date, ev.startTime)}`);
        if (ev.endTime) {
          lines.push(`DTEND:${formatIcsDateTime(ev.date, ev.endTime)}`);
        }
      } else {
        lines.push(`DTSTART;VALUE=DATE:${ev.date.replace(/-/g, '')}`);
      }

      const rrule = rruleDe(ev);
      if (rrule) {
        lines.push(rrule);
      }

      if (ev.notes) {
        lines.push(`DESCRIPTION:${escapeIcs(ev.notes)}`);
      }

      if (ev.category) {
        lines.push(`CATEGORIES:${ev.category.toUpperCase()}`);
      }

      lines.push('END:VEVENT');
    }

    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
  },

  parseIcs(content: string, profileId: string): AgendaEvent[] {
    if (!content || !content.includes('BEGIN:VCALENDAR')) {
      return [];
    }

    try {
      // Unfold folded lines RFC 5545
      const rawLines = content.replace(/\r\n[ \t]/g, '').split(/\r?\n/);
      const ctx: IcsParserContext = { profileId, events: [], state: null, nestedDepth: 0 };
      for (const line of rawLines) {
        processIcsLine(ctx, line.trim());
      }
      return ctx.events;
    } catch {
      return [];
    }
  },
};
