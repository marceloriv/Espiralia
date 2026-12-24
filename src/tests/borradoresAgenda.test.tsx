import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AgendaView } from '../components/AgendaView';
import { StorageService } from '../services/storage';
import { toLocalDateStr, addDaysToDateStr } from '../utils/localDate';
import { crearDesdeAccionRapida, enElAlmacenamiento, irYVolver, montar, montarConBarra, perfil } from './cuaderno';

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
