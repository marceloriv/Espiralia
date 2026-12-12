import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AreaIntegratedWorkspace } from '../components/todo/AreaIntegratedWorkspace';
import { StorageService } from '../services/storage';
import type { Area } from '../types';
import { simularConfirmacion, conMensaje } from './confirmacion';

describe('AreaIntegratedWorkspace', () => {
  const profileId = 'p-area-1';
  const area: Area = {
    id: 'area-estudios',
    profileId,
    name: 'Estudios',
    color: '#3b82f6',
    createdAt: '2026-10-10',
  };

  beforeEach(() => {
    localStorage.clear();
  });

  it('despliega simultáneamente las 3 secciones: Tareas, Agenda Contextual y Notas/Recursos', () => {
    render(<AreaIntegratedWorkspace area={area} profileId={profileId} />);
    expect(screen.getByRole('heading', { name: /tareas de estudios/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /agenda de estudios/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /notas & recursos/i })).toBeInTheDocument();
  });

  it('el formulario rápido de evento tiene nombre accesible en el campo y en el botón de cancelar', async () => {
    const user = userEvent.setup();
    render(<AreaIntegratedWorkspace area={area} profileId={profileId} />);

    await user.click(screen.getByRole('button', { name: /agendar compromiso para estudios/i }));

    expect(screen.getByRole('textbox', { name: 'Título del evento para Estudios' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancelar evento nuevo' }));
    expect(screen.queryByRole('textbox', { name: /título del evento/i })).not.toBeInTheDocument();
  });

  it('permite agregar una tarea directamente al área activa', async () => {
    const user = userEvent.setup();
    render(<AreaIntegratedWorkspace area={area} profileId={profileId} />);

    const input = screen.getByPlaceholderText(/nueva tarea para estudios/i);
    await user.type(input, 'Repasar señales de tránsito{enter}');

    expect(screen.getByText('Repasar señales de tránsito')).toBeInTheDocument();
    const todos = StorageService.getTodos(profileId);
    expect(todos.some(t => t.title === 'Repasar señales de tránsito' && t.areaId === area.id)).toBe(true);
  });

  // Mismo criterio que la lista principal de To-Do: borrar pide confirmación.
  it('borrar una tarea del área pide confirmación y respeta el cancelar', async () => {
    const user = userEvent.setup();
    const confirmSpy = simularConfirmacion(false);
    StorageService.saveTodo({ id: 't-ws', profileId, title: 'Leer apunte', areaId: area.id, priority: 'media', status: 'pendiente', createdAt: '2026-10-10' });
    render(<AreaIntegratedWorkspace area={area} profileId={profileId} />);

    await user.click(screen.getByRole('button', { name: 'Eliminar Leer apunte' }));
    expect(confirmSpy).toHaveBeenCalledWith(conMensaje('Leer apunte'));
    expect(StorageService.getTodos(profileId)).toHaveLength(1);

    simularConfirmacion(true);
    await user.click(screen.getByRole('button', { name: 'Eliminar Leer apunte' }));
    expect(StorageService.getTodos(profileId)).toHaveLength(0);
    confirmSpy.mockRestore();
  });

  it('muestra eventos contextuales asociados al área o categoría', () => {
    StorageService.saveEvent({
      id: 'ev-test',
      profileId,
      title: 'Práctica en circuito',
      date: '2026-10-22',
      startTime: '11:00',
      category: 'estudio',
    });

    render(<AreaIntegratedWorkspace area={area} profileId={profileId} />);
    expect(screen.getByText('Práctica en circuito')).toBeInTheDocument();
    expect(screen.getByText('11:00')).toBeInTheDocument();
  });

  it('muestra notas y vínculos asociados al área', () => {
    StorageService.saveNote({
      id: 'n-test',
      profileId,
      areaId: area.id,
      title: 'Resumen Ley Emilia',
      content: 'Puntos clave sobre tolerancia cero',
      createdAt: '2026-10-10',
      updatedAt: '2026-10-10',
    });
    StorageService.saveLink({
      id: 'l-test',
      profileId,
      areaId: area.id,
      title: 'Simulador Conaset',
      url: 'https://conaset.cl/simulador',
      createdAt: '2026-10-10',
    });

    render(<AreaIntegratedWorkspace area={area} profileId={profileId} />);
    expect(screen.getByText('Resumen Ley Emilia')).toBeInTheDocument();
    expect(screen.getByText('Simulador Conaset')).toBeInTheDocument();
  });

  it.each([
    ['Trabajo', 'trabajo'],
    ['Urgente', 'urgente'],
  ] as const)('agenda un evento rápido en el área %s con categoría %s y lo mantiene visible', async (areaName, expectedCategory) => {
    const user = userEvent.setup();
    const customArea: Area = {
      id: `area-${expectedCategory}`,
      profileId,
      name: areaName,
      color: '#0f766e',
      createdAt: '2026-10-10',
    };

    render(<AreaIntegratedWorkspace area={customArea} profileId={profileId} />);
    await user.click(screen.getByRole('button', { name: new RegExp(`agendar compromiso para ${areaName}`, 'i') }));
    const titleInput = screen.getByRole('textbox', { name: `Título del evento para ${areaName}` });
    await user.type(titleInput, `Hito ${areaName}{enter}`);

    expect(screen.getByText(`Hito ${areaName}`)).toBeInTheDocument();
    expect(StorageService.getEvents(profileId)[0]?.category).toBe(expectedCategory);
  });
});
