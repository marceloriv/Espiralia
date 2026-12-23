import { describe, it, expect } from 'vitest';
import {
  buildAgendaEventFromTodo,
  buildPlannerBlockFromTodo,
  mapAreaNameToEventCategory,
} from '../components/todo/todoPromotion';

// Técnica: partición de equivalencia y valores límite (normalización de áreas, fechas imposibles, horarios y 120 chars).
describe('todoPromotion', () => {
  it('mapea nombres de área con diacríticos y mayúsculas hacia EventCategory', () => {
    expect(mapAreaNameToEventCategory('Trabajo')).toBe('trabajo');
    expect(mapAreaNameToEventCategory('Estudio')).toBe('estudio');
    expect(mapAreaNameToEventCategory('Estudios')).toBe('estudio');
    expect(mapAreaNameToEventCategory('  UNIVERSIDAD  ')).toBe('universidad');
    expect(mapAreaNameToEventCategory('Urgente')).toBe('urgente');
    expect(mapAreaNameToEventCategory('General')).toBe('personal');
    expect(mapAreaNameToEventCategory()).toBe('personal');
  });

  it('construye PlannerBlock semanal derivando día y semana ISO en hora local', () => {
    const res = buildPlannerBlockFromTodo({
      profileId: 'p1',
      title: '  Repasar apuntes  ',
      priority: 'alta',
      date: '2026-10-22', // jueves W43
      timeSlot: 'tarde',
      notes: '   ',
    });

    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error('expected ok');
    expect(res.block.period).toBe('semanal');
    expect(res.block.title).toBe('Repasar apuntes');
    expect(res.block.dayOfWeek).toBe(4);
    expect(res.block.weekKey).toBe('2026-W43');
    expect(res.block.notes).toBeUndefined();
    expect(res.block.id.startsWith('pb-')).toBe(true);
  });

  it('rechaza fechas vacías o imposibles en Planner y Agenda', () => {
    for (const badDate of ['', '2026-02-30', '2026-13-01']) {
      const plannerRes = buildPlannerBlockFromTodo({
        profileId: 'p1',
        title: 'Tarea',
        priority: 'media',
        date: badDate,
        timeSlot: 'mañana',
        notes: '',
      });
      expect(plannerRes.ok).toBe(false);

      const agendaRes = buildAgendaEventFromTodo({
        profileId: 'p1',
        title: 'Tarea',
        date: badDate,
        category: 'personal',
        notes: '',
      });
      expect(agendaRes.ok).toBe(false);
    }
  });

  it('autocompleta endTime al indicar solo startTime, permite todo el día si ambos están vacíos y normaliza notes', () => {
    const timed = buildAgendaEventFromTodo({
      profileId: 'p1',
      title: 'Reunión',
      date: '2026-10-22',
      startTime: '09:30',
      endTime: '',
      category: 'trabajo',
      notes: '  Traer informe  ',
    });
    expect(timed.ok).toBe(true);
    if (!timed.ok) throw new Error('expected ok');
    expect(timed.event.startTime).toBe('09:30');
    expect(timed.event.endTime).toBe('10:30');
    expect(timed.event.notes).toBe('Traer informe');

    const allDay = buildAgendaEventFromTodo({
      profileId: 'p1',
      title: 'Entrega',
      date: '2026-10-22',
      startTime: '',
      endTime: '',
      category: 'estudio',
      notes: '   ',
    });
    expect(allDay.ok).toBe(true);
    if (!allDay.ok) throw new Error('expected ok');
    expect(allDay.event.startTime).toBeUndefined();
    expect(allDay.event.endTime).toBeUndefined();
    expect(allDay.event.notes).toBeUndefined();

    const onlyEnd = buildAgendaEventFromTodo({
      profileId: 'p1',
      title: 'Inválido',
      date: '2026-10-22',
      startTime: '',
      endTime: '11:00',
      category: 'personal',
      notes: '',
    });
    expect(onlyEnd.ok).toBe(false);
  });

  it('rechaza título > 120 caracteres en AgendaEvent', () => {
    const res = buildAgendaEventFromTodo({
      profileId: 'p1',
      title: 'a'.repeat(121),
      date: '2026-10-22',
      category: 'personal',
      notes: '',
    });
    expect(res.ok).toBe(false);
  });
});
