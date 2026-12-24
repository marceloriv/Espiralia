import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AgendaView } from '../components/AgendaView';
import { StorageService } from '../services/storage';
import type { AgendaEvent } from '../types';
import { toLocalDateStr, addDaysToDateStr } from '../utils/localDate';
import { simularConfirmacion } from './confirmacion';

interface Cambio {
  event: { id: string; start: Date; end: Date | null; allDay: boolean };
  revert: () => void;
}

// jsdom no puede arrastrar: se sustituye el calendario y se llama a su aviso de arrastre.
const calendario = vi.hoisted(() => ({ soltar: (_info: unknown): void => undefined }));
vi.mock('@fullcalendar/react', () => ({
  default: (props: { eventDrop: (info: unknown) => void }) => {
    calendario.soltar = props.eventDrop;
    return null;
  },
}));

const profileId = 'p-arrastre';
const hoy = toLocalDateStr(new Date());
const a = (fecha: string, hora: string) => new Date(`${fecha}T${hora}:00`);

const arrastrar = (id: string, fecha: string, inicio: string, termino: string | null) => {
  const revert = vi.fn();
  const info: Cambio = { event: { id, start: a(fecha, inicio), end: termino ? a(fecha, termino) : null, allDay: false }, revert };
  act(() => calendario.soltar(info));
  return revert;
};

const titulo = () => screen.getByPlaceholderText(/título del evento/i);
const inicio = () => screen.getByLabelText('Hora de inicio');
const editar = (nombre: string) => screen.getByRole('button', { name: `editar ${nombre}` });
const guardar = () => screen.getByRole('button', { name: 'Guardar cambios' });
const evento = (id: string) => StorageService.getEvents(profileId).find(e => e.id === id);
const sembrar = (id: string, title: string, extra: Partial<AgendaEvent> = {}) =>
  StorageService.saveEvent({ id, profileId, title, date: hoy, startTime: '09:00', endTime: '10:00', ...extra });
const diaria = { recurrence: { daysOfWeek: [0, 1, 2, 3, 4, 5, 6] } };

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
  sembrar('ev-a', 'Control');
  sembrar('ev-b', 'Cena', { startTime: '21:00', endTime: '22:00' });
});

// Técnica: tabla de decisión (evento arrastrado × formulario con o sin cambios × se guarda o se rechaza).
describe('arrastrar el evento que se está editando', () => {
  const abrir = async () => {
    const user = userEvent.setup();
    render(<AgendaView profileId={profileId} />);
    await user.click(editar('Control'));
    return user;
  };

  it('sin cambios en el formulario, toma las horas nuevas y pulsar otro no pregunta', async () => {
    const pregunta = simularConfirmacion(false);
    const user = await abrir();

    arrastrar('ev-a', hoy, '11:00', '12:30');

    expect(inicio()).toHaveValue('11:00');
    expect(screen.getByLabelText('Hora de término')).toHaveValue('12:30');
    await user.click(editar('Cena'));
    expect(pregunta).not.toHaveBeenCalled();
  });

  it('con un título a medias lo conserva y guardar deja ambos cambios', async () => {
    const user = await abrir();
    await user.clear(titulo());
    await user.type(titulo(), 'Control dental');
    const manana = addDaysToDateStr(hoy, 1);

    arrastrar('ev-a', manana, '11:00', '12:00');
    expect(titulo()).toHaveValue('Control dental');
    await user.click(guardar());

    expect(evento('ev-a')).toMatchObject({ title: 'Control dental', date: manana, startTime: '11:00', endTime: '12:00' });
  });

  it('un arrastre rechazado no toca el formulario', async () => {
    await abrir();

    // Termina otro día: el modelo no lo admite.
    const revert = vi.fn();
    act(() => calendario.soltar({ event: { id: 'ev-a', start: a(hoy, '11:00'), end: a(addDaysToDateStr(hoy, 1), '12:00'), allDay: false }, revert }));

    expect(revert).toHaveBeenCalled();
    expect(inicio()).toHaveValue('09:00');
  });

  it('un arrastre que no se pudo guardar no toca el formulario', async () => {
    await abrir();
    vi.spyOn(StorageService, 'saveEvent').mockReturnValue(false);

    arrastrar('ev-a', hoy, '11:00', '12:00');

    expect(inicio()).toHaveValue('09:00');
  });

  it('arrastrar otro evento deja el formulario intacto', async () => {
    await abrir();

    arrastrar('ev-b', hoy, '18:00', '19:00');

    expect(titulo()).toHaveValue('Control');
    expect(inicio()).toHaveValue('09:00');
  });

  it('desmarca «Cambiar solo el» si ese día ya no es de la serie movida', async () => {
    sembrar('ev-s', 'Natación', { recurrence: { daysOfWeek: [new Date(`${hoy}T00:00:00`).getDay()] } });
    const user = userEvent.setup();
    render(<AgendaView profileId={profileId} />);
    await user.click(editar('Natación'));
    await user.click(screen.getByRole('checkbox', { name: /cambiar solo el/i }));

    arrastrar('ev-s', addDaysToDateStr(hoy, 1), '09:00', '10:00');

    expect(screen.queryByRole('checkbox', { name: /cambiar solo el/i })).not.toBeInTheDocument();
    expect(screen.getByText('Los cambios se aplican a todas las repeticiones.')).toBeInTheDocument();
    await user.click(guardar());
    expect(StorageService.getEvents(profileId).filter(e => e.title === 'Natación')).toHaveLength(1);
  });
});

describe('quitar un día de la serie que se está editando', () => {
  const AVISO = 'También se descartan los cambios sin guardar del formulario.';
  const quitar = () => screen.getByRole('button', { name: `quitar Natación del ${hoy}` });

  // Técnica: tabla de decisión (con o sin cambios × confirma o no).
  it.each([
    ['sin cambios no menciona el formulario', false, false],
    ['con cambios avisa que se descartan', true, true],
  ])('%s; cancelar conserva el borrador', async (_caso, cambia, avisa) => {
    sembrar('ev-s', 'Natación', diaria);
    const pregunta = simularConfirmacion(false);
    const user = userEvent.setup();
    render(<AgendaView profileId={profileId} />);
    await user.click(editar('Natación'));
    if (cambia) await user.type(titulo(), ' larga');

    await user.click(quitar());

    expect(pregunta.mock.calls[0][0].mensaje.endsWith(AVISO)).toBe(avisa);
    expect(titulo()).toHaveValue(cambia ? 'Natación larga' : 'Natación');
  });

  it('un borrador de otro evento no se menciona ni se descarta', async () => {
    sembrar('ev-s', 'Natación', diaria);
    const pregunta = simularConfirmacion(true);
    const user = userEvent.setup();
    render(<AgendaView profileId={profileId} />);
    await user.type(titulo(), 'Otra cosa');

    await user.click(quitar());

    expect(pregunta.mock.calls[0][0].mensaje).not.toContain(AVISO);
    expect(titulo()).toHaveValue('Otra cosa');
  });
});
