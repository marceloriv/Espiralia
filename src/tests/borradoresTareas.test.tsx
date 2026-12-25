import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { sileo } from 'sileo';
import { App } from '../App';
import { TodoView } from '../components/TodoView';
import { StorageService } from '../services/storage';
import { crearDesdeAccionRapida, enElAlmacenamiento, irYVolver, montar, montarConBarra, perfil } from './cuaderno';
import { simularConfirmacion } from './confirmacion';

const tareaNueva = () => screen.getByLabelText('¿Qué tienes pendiente?');
const vista = <TodoView profileId={perfil.id} />;

describe('borradores de To-Do', () => {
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
    await user.type(tareaNueva(), 'Borrador secreto');

    await irYVolver(user);

    expect(tareaNueva()).toHaveValue('Borrador secreto');
    expect(enElAlmacenamiento()).not.toContain('Borrador secreto');
  });

  it('conserva lo escrito cuando Acción Rápida refresca el contenido', async () => {
    const user = userEvent.setup();
    montarConBarra('todo', vista);
    await user.type(tareaNueva(), 'Borrador secreto');

    await crearDesdeAccionRapida(user);

    expect(tareaNueva()).toHaveValue('Borrador secreto');
  });

  it('conserva área, prioridad y fecha, y al agregar limpia solo título y fecha', async () => {
    const user = userEvent.setup();
    montar(vista);
    const area = StorageService.getAreas(perfil.id)[1];
    await user.type(tareaNueva(), 'Informe');
    await user.selectOptions(screen.getByLabelText('Área de la tarea'), area.id);
    await user.selectOptions(screen.getByLabelText('Prioridad de la tarea'), 'alta');
    await user.type(screen.getByLabelText('Fecha de vencimiento'), '2026-12-31');

    await irYVolver(user);
    expect(screen.getByLabelText('Área de la tarea')).toHaveValue(area.id);
    await user.click(screen.getByRole('button', { name: 'Añadir' }));

    expect(StorageService.getTodos(perfil.id)[0]).toMatchObject({ title: 'Informe', areaId: area.id, priority: 'alta', dueDate: '2026-12-31' });
    expect(tareaNueva()).toHaveValue('');
    expect(screen.getByLabelText('Fecha de vencimiento')).toHaveValue('');
    expect(screen.getByLabelText('Área de la tarea')).toHaveValue(area.id);
    expect(screen.getByLabelText('Prioridad de la tarea')).toHaveValue('alta');
  });

  it('si el área del borrador ya no existe, usa la primera', async () => {
    const user = userEvent.setup();
    montar(vista);
    const [primera, segunda] = StorageService.getAreas(perfil.id);
    await user.type(tareaNueva(), 'Huérfana');
    await user.selectOptions(screen.getByLabelText('Área de la tarea'), segunda.id);
    await user.click(screen.getByRole('button', { name: 'salir de la vista' }));
    StorageService.deleteArea(perfil.id, segunda.id);
    await user.click(screen.getByRole('button', { name: 'volver a la vista' }));

    await user.click(screen.getByRole('button', { name: 'Añadir' }));

    expect(StorageService.getTodos(perfil.id)[0].areaId).toBe(primera.id);
  });

  // Técnica: tabla de decisión (se vuelve a entrar con el mismo perfil o con otro).
  it.each([
    ['el mismo perfil', 'Francisca'],
    ['otro perfil', 'Ignacio'],
  ])('bloquear y entrar con %s no muestra borradores', async (_caso, nombre) => {
    StorageService.saveProfile({ id: 'p-otro', name: 'Ignacio', avatar: 'I', createdAt: '2026-10-09' });
    StorageService.setActiveProfileId(perfil.id);
    window.location.hash = '#/todo';
    vi.spyOn(sileo, 'success').mockImplementation(() => '');
    const user = userEvent.setup();
    render(<App />);
    await user.type(await screen.findByLabelText('¿Qué tienes pendiente?', {}, { timeout: 10000 }), 'Borrador secreto');

    await user.click(screen.getAllByRole('button', { name: /cambiar perfil/i })[0]);
    await user.click(await screen.findByRole('button', { name: new RegExp(nombre, 'i') }));
    await user.click((await screen.findAllByRole('link', { name: /to-do/i }, { timeout: 10000 }).catch(() => screen.findAllByRole('button', { name: /to-do/i })))[0]);

    expect(await screen.findByLabelText('¿Qué tienes pendiente?', {}, { timeout: 10000 })).toHaveValue('');
    expect(enElAlmacenamiento()).not.toContain('Borrador secreto');
  });

  it('restaurar en la Bóveda descarta los borradores', async () => {
    const user = userEvent.setup();
    const respaldo = { version: 1, createdAt: '2026-10-20T00:00:00.000Z', profile: perfil, events: [], planner: [], goals: [], todos: [], areas: [], notes: [], folders: [], links: [] };
    montarConBarra('todo', vista);
    await user.type(tareaNueva(), 'Borrador secreto');

    await user.click(screen.getByRole('button', { name: /bóveda offline/i }));
    await user.click(screen.getByRole('button', { name: /restaurar \/ importar/i }));
    await user.upload(screen.getByLabelText(/seleccionar archivo de respaldo/i), new File([JSON.stringify(respaldo)], 'r.json', { type: 'application/json' }));
    simularConfirmacion(true);
    await user.click(await screen.findByRole('radio', { name: /sobrescribir datos/i }));
    await user.click(screen.getByRole('button', { name: /restaurar datos ahora/i }));

    await waitFor(() => expect(tareaNueva()).toHaveValue(''));
  });
});

describe('borradores del espacio de un área', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.location.hash = '';
    vi.restoreAllMocks();
    StorageService.saveProfile(perfil);
  });

  const irAlArea = (user: UserEvent, nombre: string) => user.click(screen.getByRole('button', { name: `Área ${nombre}` }));
  const tarea = () => screen.getByPlaceholderText(/nueva tarea para/i);
  const evento = () => screen.queryByRole('textbox', { name: /título del evento para/i });
  const agendar = () => screen.getByRole('button', { name: /agendar compromiso/i });

  it('cada área conserva lo suyo al cambiar de área o de vista y no lo deja en el almacenamiento', async () => {
    const user = userEvent.setup();
    montar(vista);
    await irAlArea(user, 'Estudios');
    await user.type(tarea(), 'Leer capítulo');
    await user.click(agendar());
    expect(evento()).toHaveFocus();
    await user.type(evento()!, 'Ensayo oral');

    await irAlArea(user, 'Personal');
    expect(tarea()).toHaveValue('');
    expect(evento()).not.toBeInTheDocument();
    await user.type(tarea(), 'Regar');

    await irAlArea(user, 'Estudios');
    expect(tarea()).toHaveValue('Leer capítulo');
    expect(evento()).toHaveValue('Ensayo oral');
    expect(evento()).not.toHaveFocus();

    await irYVolver(user);
    expect(tarea()).toHaveValue('Leer capítulo');
    expect(evento()).toHaveValue('Ensayo oral');
    expect(evento()).not.toHaveFocus();
    expect(enElAlmacenamiento()).not.toContain('Ensayo oral');
  });

  it('borrar todo el texto mientras se escribe no cierra el formulario de evento', async () => {
    const user = userEvent.setup();
    montar(vista);
    await irAlArea(user, 'Estudios');
    await user.click(agendar());
    await user.type(evento()!, 'x');
    await irYVolver(user);

    await user.clear(evento()!);

    expect(evento()).toHaveValue('');
    expect(evento()).toHaveFocus();
  });

  // Técnica: tabla de decisión (guardar tarea, guardar evento o cancelar × qué borrador se limpia).
  it('guardar la tarea limpia solo su campo; guardar o cancelar el evento, solo el suyo', async () => {
    const user = userEvent.setup();
    montar(vista);
    await irAlArea(user, 'Estudios');
    await user.type(tarea(), 'Primera tarea');
    await user.click(agendar());
    await user.type(evento()!, 'Ensayo{Enter}');
    expect(tarea()).toHaveValue('Primera tarea');
    expect(evento()).not.toBeInTheDocument();

    await user.click(agendar());
    await user.type(evento()!, 'Otro');
    await user.type(tarea(), '{Enter}');
    expect(tarea()).toHaveValue('');
    expect(evento()).toHaveValue('Otro');

    await user.type(tarea(), 'Se queda');
    await user.click(screen.getByRole('button', { name: 'Cancelar evento nuevo' }));
    expect(evento()).not.toBeInTheDocument();
    expect(tarea()).toHaveValue('Se queda');
    await irYVolver(user);
    expect(evento()).not.toBeInTheDocument();
  });
});
