import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AgendaView } from '../components/AgendaView';
import { StorageService } from '../services/storage';
import type { AgendaEvent } from '../types';
import { toLocalDateStr, addDaysToDateStr } from '../utils/localDate';
import { crearDesdeAccionRapida, enElAlmacenamiento, irYVolver, montar, montarConBarra, perfil } from './cuaderno';
import { simularConfirmacion } from './confirmacion';

const hoy = toLocalDateStr(new Date());
const vista = <AgendaView profileId={perfil.id} />;
const tituloEvento = () => screen.getByPlaceholderText(/título del evento/i);

describe('borradores de Agenda', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.location.hash = '';
    vi.restoreAllMocks();
    StorageService.saveProfile(perfil);
  });

  it('conserva lo escrito al cambiar de vista y no lo deja en el almacenamiento', async () => {
    const user = userEvent.setup();
    montar(vista);
    await user.type(tituloEvento(), 'Borrador secreto');

    await irYVolver(user);

    expect(tituloEvento()).toHaveValue('Borrador secreto');
    expect(enElAlmacenamiento()).not.toContain('Borrador secreto');
  });

  it('conserva lo escrito cuando Acción Rápida refresca el contenido', async () => {
    const user = userEvent.setup();
    montarConBarra('agenda', vista);
    await user.type(tituloEvento(), 'Borrador secreto');

    await crearDesdeAccionRapida(user);

    expect(tituloEvento()).toHaveValue('Borrador secreto');
  });

  const eventoLejano = () =>
    StorageService.saveEvent({ id: 'ev-salto', profileId: perfil.id, title: 'Dentista', date: addDaysToDateStr(hoy, 3), startTime: '09:00' });

  // Técnica: tabla de decisión (formulario con título, en edición o vacío).
  it('un salto de Ctrl+K no toca un formulario con título escrito', async () => {
    const user = userEvent.setup();
    eventoLejano();
    montar(vista, { targetView: 'agenda', entityType: 'event', entityId: 'ev-salto' });
    await user.type(tituloEvento(), 'A medias');

    await user.click(screen.getByRole('button', { name: 'saltar' }));

    await waitFor(() => expect(document.querySelector('[data-focus-id="event:ev-salto"]')).toBeInTheDocument());
    expect(tituloEvento()).toHaveValue('A medias');
    expect(screen.getByLabelText('Fecha')).toHaveValue(hoy);
  });

  it('un salto de Ctrl+K no toca un evento en edición, soloDia incluido', async () => {
    const user = userEvent.setup();
    eventoLejano();
    StorageService.saveEvent({ id: 'r-1', profileId: perfil.id, title: 'Natación', date: hoy, startTime: '07:00', recurrence: { daysOfWeek: [0, 1, 2, 3, 4, 5, 6] } });
    montar(vista, { targetView: 'agenda', entityType: 'event', entityId: 'ev-salto' });
    await user.click(screen.getByRole('button', { name: /editar serie natación|editar natación/i }));
    await user.click(screen.getByRole('checkbox', { name: /cambiar solo el/i }));

    await user.click(screen.getByRole('button', { name: 'saltar' }));

    await waitFor(() => expect(document.querySelector('[data-focus-id="event:ev-salto"]')).toBeInTheDocument());
    expect(tituloEvento()).toHaveValue('Natación');
    expect(screen.getByLabelText('Fecha')).toHaveValue(hoy);
    // soloDia sigue puesto: no aparece el aviso de que cambian todas las repeticiones.
    expect(screen.queryByText('Los cambios se aplican a todas las repeticiones.')).not.toBeInTheDocument();
  });

  it('con el formulario vacío, el salto mueve la fecha', async () => {
    const user = userEvent.setup();
    eventoLejano();
    montar(vista, { targetView: 'agenda', entityType: 'event', entityId: 'ev-salto' });

    await user.click(screen.getByRole('button', { name: 'saltar' }));

    await waitFor(() => expect(screen.getByLabelText('Fecha')).toHaveValue(addDaysToDateStr(hoy, 3)));
  });

  it('un borrador de un evento ya borrado se guarda como evento nuevo', async () => {
    const user = userEvent.setup();
    StorageService.saveEvent({ id: 'ev-borrado', profileId: perfil.id, title: 'Yoga', date: hoy, startTime: '08:00' });
    montar(vista);
    await user.click(screen.getByRole('button', { name: /editar yoga/i }));
    await user.type(tituloEvento(), ' suave');
    await user.click(screen.getByRole('button', { name: 'salir de la vista' }));
    StorageService.deleteEvent(perfil.id, 'ev-borrado');
    await user.click(screen.getByRole('button', { name: 'volver a la vista' }));

    expect(screen.getByRole('form', { name: 'Nuevo evento' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Agregar evento' }));

    const [evento, ...resto] = StorageService.getEvents(perfil.id);
    expect(resto).toEqual([]);
    expect(evento.title).toBe('Yoga suave');
    expect(evento.id).not.toBe('ev-borrado');
  });

});

describe('cargar otro evento con el formulario a medias', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.location.hash = '';
    vi.restoreAllMocks();
    StorageService.saveProfile(perfil);
    StorageService.saveEvent({ id: 'ev-yoga', profileId: perfil.id, title: 'Yoga', date: hoy, startTime: '08:00' });
    StorageService.saveEvent({ id: 'ev-cena', profileId: perfil.id, title: 'Cena', date: hoy, startTime: '21:00' });
    StorageService.saveEvent({ id: 'r-1', profileId: perfil.id, title: 'Natación', date: hoy, startTime: '07:00', recurrence: { daysOfWeek: [0, 1, 2, 3, 4, 5, 6] } });
  });

  const editar = (nombre: string) => screen.getByRole('button', { name: `editar ${nombre}` });
  /** El mismo evento, pero pulsado en el calendario y no en la lista del día. */
  const enElCalendario = (titulo: string) =>
    screen.getAllByText(titulo).find(nodo => !nodo.closest('[data-focus-id]'))!;
  const cancelar = () => screen.getByRole('button', { name: /cancelar edición/i });

  // Técnica: tabla de decisión (nuevo o edición × con o sin cambios × confirma o no).
  it.each([
    ['la lista del día', editar],
    ['el calendario', enElCalendario],
  ])('desde %s pregunta y, al cancelar, deja lo escrito', async (_sitio, buscar) => {
    const pregunta = simularConfirmacion(false);
    const user = userEvent.setup();
    montar(vista);
    await user.type(tituloEvento(), 'A medias');

    await user.click(buscar('Yoga'));

    expect(pregunta).toHaveBeenCalledWith({ mensaje: '¿Descartar los cambios sin guardar de "A medias"?', boton: 'Descartar' });
    expect(tituloEvento()).toHaveValue('A medias');
    expect(screen.getByRole('form', { name: 'Nuevo evento' })).toBeInTheDocument();
  });

  it('al confirmar carga el otro evento', async () => {
    simularConfirmacion(true);
    const user = userEvent.setup();
    montar(vista);
    await user.click(editar('Yoga'));
    await user.type(tituloEvento(), ' suave');

    await user.click(editar('Cena'));

    expect(tituloEvento()).toHaveValue('Cena');
  });

  it('el evento que ya se edita conserva el borrador sin preguntar', async () => {
    const pregunta = simularConfirmacion(true);
    const user = userEvent.setup();
    montar(vista);
    await user.click(editar('Yoga'));
    await user.type(tituloEvento(), ' suave');

    await user.click(editar('Yoga'));
    await user.click(enElCalendario('Yoga'));

    expect(tituloEvento()).toHaveValue('Yoga suave');
    expect(pregunta).not.toHaveBeenCalled();
  });

  it('sin cambios carga directo, aunque los días se marquen en otro orden', async () => {
    const pregunta = simularConfirmacion(false);
    const user = userEvent.setup();
    montar(vista);
    await user.click(editar('Natación'));
    const lunes = screen.getByRole('checkbox', { name: 'Lunes' });
    await user.click(lunes);
    await user.click(lunes);

    await user.click(editar('Yoga'));

    expect(tituloEvento()).toHaveValue('Yoga');
    expect(pregunta).not.toHaveBeenCalled();
  });

  it('marcar «Cambiar solo el» cuenta como cambio', async () => {
    const pregunta = simularConfirmacion(false);
    const user = userEvent.setup();
    montar(vista);
    await user.click(editar('Natación'));
    await user.click(screen.getByRole('checkbox', { name: /cambiar solo el/i }));

    await user.click(editar('Yoga'));

    expect(pregunta).toHaveBeenCalledOnce();
    expect(tituloEvento()).toHaveValue('Natación');
  });

  it('«Cancelar edición» pregunta solo si hay cambios', async () => {
    const pregunta = simularConfirmacion(true);
    const user = userEvent.setup();
    montar(vista);
    await user.click(editar('Yoga'));
    await user.click(cancelar());
    expect(pregunta).not.toHaveBeenCalled();

    await user.click(editar('Yoga'));
    await user.type(tituloEvento(), ' suave');
    await user.click(cancelar());

    expect(pregunta).toHaveBeenCalledOnce();
    expect(tituloEvento()).toHaveValue('');
  });

  it('«Cambiar solo el» nombra el día elegido aunque después se mire otro', async () => {
    simularConfirmacion(false);
    const user = userEvent.setup();
    montar(vista);
    await user.click(editar('Natación'));
    await user.click(screen.getByRole('checkbox', { name: /cambiar solo el/i }));
    const [, otraRepeticion] = screen.getAllByText('Natación').filter(nodo => !nodo.closest('[data-focus-id]'));

    await user.click(otraRepeticion);

    expect(screen.getByRole('checkbox', { name: /cambiar solo el/i })).toHaveAccessibleName(`Cambiar solo el ${hoy}`);
  });
});

describe('notas del evento', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.location.hash = '';
    vi.restoreAllMocks();
    StorageService.saveProfile(perfil);
  });

  const notas = () => screen.getByRole('textbox', { name: 'Notas (opcional)' });
  const lista = () => screen.getByRole('list', { name: 'Eventos del día' });
  const editar = (nombre: string) => screen.getByRole('button', { name: `editar ${nombre}` });
  const guardados = () => StorageService.getEvents(perfil.id);
  const sembrar = (extra: Partial<AgendaEvent> = {}) =>
    StorageService.saveEvent({ id: 'ev-n', profileId: perfil.id, title: 'Control', date: hoy, startTime: '09:00', ...extra });

  it('se guardan con sus saltos de línea y se leen en la lista del día', async () => {
    const user = userEvent.setup();
    montar(vista);
    await user.type(tituloEvento(), 'Control');
    await user.type(notas(), 'Llevar exámenes{Enter}Ayuno de 8 horas');
    await user.click(screen.getByRole('button', { name: 'Agregar evento' }));

    expect(guardados()[0].notes).toBe('Llevar exámenes\nAyuno de 8 horas');
    expect(within(lista()).getByText(/llevar exámenes/i).textContent).toBe('Llevar exámenes\nAyuno de 8 horas');
  });

  // Técnica: partición de equivalencia (vacío, solo espacios).
  it.each([['vaciado', ''], ['con solo espacios', '   ']])('un campo %s quita las notas', async (_caso, resto) => {
    const user = userEvent.setup();
    sembrar({ notes: 'Antiguas' });
    montar(vista);
    await user.click(editar('Control'));
    await user.clear(notas());
    if (resto) await user.type(notas(), resto);
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(guardados()[0]).not.toHaveProperty('notes');
  });

  it('escribir y borrar en un evento sin notas no cuenta como cambio', async () => {
    const pregunta = simularConfirmacion(false);
    const user = userEvent.setup();
    sembrar();
    montar(vista);
    await user.click(editar('Control'));
    await user.type(notas(), 'x{Backspace}');

    await user.click(screen.getByRole('button', { name: /cancelar edición/i }));

    expect(pregunta).not.toHaveBeenCalled();
  });

  it('un evento nuevo con notas y sin título se pregunta antes de descartar', async () => {
    const pregunta = simularConfirmacion(false);
    const user = userEvent.setup();
    sembrar();
    montar(vista);
    await user.type(notas(), 'Idea suelta');

    await user.click(editar('Control'));

    expect(pregunta).toHaveBeenCalledWith({ mensaje: '¿Descartar los cambios sin guardar del evento sin título?', boton: 'Descartar' });
    expect(notas()).toHaveValue('Idea suelta');
  });

  it('cambiar solo un día de la serie conserva las notas en ambos', async () => {
    const user = userEvent.setup();
    sembrar({ notes: 'De la serie', recurrence: { daysOfWeek: [0, 1, 2, 3, 4, 5, 6] } });
    montar(vista);
    await user.click(editar('Control'));
    await user.click(screen.getByRole('checkbox', { name: /cambiar solo el/i }));
    await user.type(tituloEvento(), ' de hoy');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(guardados().length).toBeGreaterThan(1);
    expect(guardados().map(e => e.notes)).toEqual(guardados().map(() => 'De la serie'));
  });
});
