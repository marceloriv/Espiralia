import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DashboardView } from '../components/DashboardView';
import { StorageService } from '../services/storage';
import { toLocalDateStr } from '../utils/localDate';
import type { Profile, TodoItem } from '../types';

const profile: Profile = { id: 'p-dash', name: 'Andrés', avatar: 'A', createdAt: '2026-10-09' };

const saveTodo = (patch: Partial<TodoItem> & Pick<TodoItem, 'id' | 'title'>) => {
  const statusDefault = patch.completed ? 'completada' : 'pendiente';
  const { areaId = 'area-1', status = statusDefault, ...rest } = patch;
  return StorageService.saveTodo({
    profileId: profile.id,
    areaId,
    category: 'General',
    priority: 'alta',
    status,
    completed: patch.completed ?? (status === 'completada'),
    createdAt: '2026-10-09',
    ...rest,
  });
};

const renderDashboard = (onNavigate = vi.fn()) => {
  render(<DashboardView profile={profile} onNavigate={onNavigate} />);
  return onNavigate;
};

describe('DashboardView', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // Técnica: valor límite representativo (09:00 cae en "Buen día").
  it('saluda según la hora y muestra los chips de resumen', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 10, 9, 0));
    saveTodo({ id: 't1', title: 'Crítica uno' });
    saveTodo({ id: 't2', title: 'Crítica dos' });
    saveTodo({ id: 't3', title: 'Normal', priority: 'media' });
    saveTodo({ id: 't4', title: 'Hecha', completed: true });

    renderDashboard();

    expect(screen.getByRole('heading', { level: 2, name: 'Buen día, Andrés.' })).toBeInTheDocument();
    const heroDate = screen.getByText(/octubre/i);
    expect(heroDate.textContent).not.toMatch(/De Octubre/);
    const chips = within(screen.getByRole('list', { name: /resumen/i }));
    expect(chips.getByText('3 pendientes')).toBeInTheDocument();
    expect(chips.getByText('2 críticos')).toBeInTheDocument();
  });

  it('los atajos llevan a To-Do y a Agenda', async () => {
    const user = userEvent.setup();
    const onNavigate = renderDashboard();

    await user.click(screen.getByRole('button', { name: /nueva tarea/i }));
    await user.click(screen.getByRole('button', { name: /nuevo evento/i }));

    expect(onNavigate).toHaveBeenNthCalledWith(1, 'todo');
    expect(onNavigate).toHaveBeenNthCalledWith(2, 'agenda');
  });

  // Técnica: partición de equivalencia (con hora, serie de hoy, otro perfil).
  it('lista los eventos de hoy ordenados, con badge de categoría e incluyendo series', () => {
    const today = toLocalDateStr(new Date());
    StorageService.saveEvent({ id: 'e2', profileId: profile.id, title: 'Reunión', date: today, startTime: '11:00', category: 'trabajo' });
    StorageService.saveEvent({ id: 'e1', profileId: profile.id, title: 'Clase', date: today, startTime: '09:00', category: 'estudio' });
    StorageService.saveEvent({
      id: 's1',
      profileId: profile.id,
      title: 'Gimnasio',
      date: today,
      startTime: '20:00',
      recurrence: { daysOfWeek: [new Date().getDay()] },
    });
    StorageService.saveEvent({ id: 'o1', profileId: 'p-otro', title: 'Ajeno', date: today, startTime: '10:00' });

    renderDashboard();

    const list = within(screen.getByRole('list', { name: /eventos de hoy/i }));
    expect(list.getAllByRole('listitem').map(li => li.textContent)).toEqual([
      expect.stringContaining('Clase'),
      expect.stringContaining('Reunión'),
      expect.stringContaining('Gimnasio'),
    ]);
    expect(list.getByText('Estudio')).toBeInTheDocument();
    expect(screen.queryByText('Ajeno')).not.toBeInTheDocument();
  });

  // Review Focus 5.
  it('muestra solo críticos y completar uno lo persiste y lo saca de la lista', async () => {
    const user = userEvent.setup();
    saveTodo({ id: 'c1', title: 'Pagar arriendo' });
    saveTodo({ id: 'n1', title: 'Leer', priority: 'media' });

    renderDashboard();

    const critical = within(screen.getByRole('list', { name: /no olvidar/i }));
    expect(critical.getByText('Pagar arriendo')).toBeInTheDocument();
    expect(critical.queryByText('Leer')).not.toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: /completar pagar arriendo/i }));

    expect(StorageService.getTodos(profile.id).find(t => t.id === 'c1')?.completed).toBe(true);
    expect(screen.getByText(/todo al día • ninguna tarea crítica pendiente/i)).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: /resumen/i })).getByText('0 críticos')).toBeInTheDocument();
  });

  it('la casilla de «No olvidar» tiene una zona pulsable propia', async () => {
    const user = userEvent.setup();
    saveTodo({ id: 'c1', title: 'Pagar arriendo' });
    renderDashboard();
    const casilla = screen.getByRole('checkbox', { name: 'completar Pagar arriendo' });

    const zona = casilla.closest('label');
    expect(zona).not.toBeNull();
    await user.click(zona as HTMLElement);

    expect(StorageService.getTodos(profile.id).find(t => t.id === 'c1')?.completed).toBe(true);
  });

  it('muestra el planner semanal y los empty states', () => {
    StorageService.savePlanner({
      id: 'b1',
      profileId: profile.id,
      period: 'semanal',
      timeSlot: 'mañana',
      title: 'Bloque de foco',
      priority: 'alta',
      completed: false,
    });

    renderDashboard();

    expect(within(screen.getByRole('list', { name: /planner/i })).getByText('Bloque de foco')).toBeInTheDocument();
    expect(screen.getByText(/día despejado • sin eventos agendados para hoy/i)).toBeInTheDocument();
    expect(screen.getByText(/todo al día • ninguna tarea crítica pendiente/i)).toBeInTheDocument();
  });

  // El contador y la lista muestran todos los bloques semanales: el tope de 4 ocultaba los del domingo.
  // Técnica: valor límite (6 > el antiguo tope de 4).
  it('lista todos los bloques semanales y no solo los 4 primeros', () => {
    for (let i = 1; i <= 6; i++) {
      StorageService.savePlanner({
        id: `b${i}`,
        profileId: profile.id,
        period: 'semanal',
        timeSlot: 'mañana',
        title: `Bloque ${i}`,
        priority: 'media',
        completed: false,
      });
    }

    renderDashboard();

    expect(screen.getByText('6 bloques')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: /planner/i })).getAllByRole('listitem')).toHaveLength(6);
  });

  it('hidrata los datos de almacenamiento sincronicamente en el render inicial sin flash vacio', () => {
    saveTodo({ id: 't-sync', title: 'Verificacion sincrona CLS' });
    const { container } = render(<DashboardView profile={profile} onNavigate={vi.fn()} />);
    expect(container.textContent).toContain('Verificacion sincrona CLS');
  });

  it('conserva la sección de métricas con ambos gráficos', () => {
    saveTodo({ id: 't-chart', title: 'Tarea con métrica', category: 'Trabajo', completed: true });

    renderDashboard();

    expect(screen.getByRole('heading', { name: /métricas y rendimiento/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/cumplimiento de tareas: 1 de 1 completadas \(100%\)/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/distribución de actividades por categoría/i)).toBeInTheDocument();
  });

  it('muestra la sección de áreas temáticas clave con sus tarjetas y progreso', () => {
    const areas = StorageService.getAreas(profile.id);
    const estudiosArea = areas.find(a => a.name === 'Estudios')!;
    saveTodo({ id: 't-area-1', title: 'Tarea de estudio', areaId: estudiosArea.id, completed: false });
    saveTodo({ id: 't-area-2', title: 'Tarea completada', areaId: estudiosArea.id, completed: true });

    renderDashboard();

    const areasSection = screen.getByRole('region', { name: /áreas temáticas clave/i });
    expect(within(areasSection).getAllByText('Estudios')[0]).toBeInTheDocument();
    expect(within(areasSection).getByText('50%')).toBeInTheDocument();
    expect(within(areasSection).getByText('1 pendiente')).toBeInTheDocument();
  });

  it('no muestra bloques de features no implementadas', () => {
    renderDashboard();
    for (const label of [/documentos confidenciales/i, /cifrado cuántico/i]) {
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    }
  });

  it('renderiza el dashboard completo con cabecera editorial, bento de serenidad, today focus y reflexion nocturna', () => {
    renderDashboard();

    expect(screen.getByRole('heading', { level: 1 })).toHaveAccessibleName(/\d{1,2} de [a-záéíóú]+/i);
    expect(screen.getByText(/foco principal de hoy/i)).toBeInTheDocument();
    expect(screen.getByText(/prioridades de hoy/i)).toBeInTheDocument();
    // Con el día vacío, Horario, Recordatorios y Planner se juntan en el aviso «Hoy está despejado».
    expect(screen.getByText(/horario de hoy|hoy está despejado/i)).toBeInTheDocument();
    expect(screen.getByText(/progreso por áreas temáticas/i)).toBeInTheDocument();
    expect(screen.getByText(/reflexión del día/i)).toBeInTheDocument();
  });

  it('Planner de la semana muestra los bloques del domingo, con su día y de lunes a domingo', () => {
    const base = { profileId: 'p-dash-semana', period: 'semanal' as const, timeSlot: 'mañana' as const, priority: 'media' as const, completed: false };
    StorageService.savePlanner({ ...base, id: 'b-dom', title: 'Revisar la semana', dayOfWeek: 0 });
    for (const [n, dia] of [[1, 1], [2, 2], [3, 3], [4, 4], [5, 5]] as const) {
      StorageService.savePlanner({ ...base, id: `b-${n}`, title: `Bloque ${n}`, dayOfWeek: dia });
    }
    render(<DashboardView profile={{ id: 'p-dash-semana', name: 'Ana', avatar: 'A', createdAt: '2026-10-01' }} onNavigate={() => {}} />);

    const lista = screen.getByRole('list', { name: /planner de la semana/i });
    const filas = Array.from(lista.querySelectorAll('li'));
    expect(filas).toHaveLength(6);
    expect(filas[0]).toHaveTextContent('Lun');
    expect(filas[filas.length - 1]).toHaveTextContent('Dom');
    expect(filas[filas.length - 1]).toHaveTextContent('Revisar la semana');
  });
});

// La fase lunar, el estado "Estable", el ánimo y el foco fijado eran fijos o se perdían al salir.
describe('DashboardView: registros del día', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.useRealTimers());

  it('muestra la fase lunar del día, no una fija, y no inventa un estado', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 26, 12));
    renderDashboard();

    expect(screen.getByText('Luna llena')).toBeInTheDocument();
    expect(screen.queryByText('Luna Creciente')).not.toBeInTheDocument();
    expect(screen.queryByText('Estable')).not.toBeInTheDocument();
  });

  it('el ánimo elegido se guarda y sigue al volver al Dashboard', async () => {
    const user = userEvent.setup();
    const animo = () => within(screen.getByRole('group', { name: /ánimo de hoy/i }));
    renderDashboard();

    await user.click(animo().getByRole('button', { name: /neutra/i }));
    document.body.innerHTML = '';
    renderDashboard();

    expect(animo().getByRole('button', { name: /neutra/i })).toHaveAttribute('aria-pressed', 'true');
    expect(StorageService.getTodayDisposition(profile.id, toLocalDateStr(new Date()))).toBe('neutra');
  });

  it('el foco fijado del día se guarda y sigue al volver al Dashboard', async () => {
    const user = userEvent.setup();
    saveTodo({ id: 't-urgente', title: 'Entregar informe' });
    saveTodo({ id: 't-elegida', title: 'Leer capítulo 3', priority: 'baja' });
    renderDashboard();

    await user.click(screen.getByRole('button', { name: /cambiar foco/i }));
    await user.click(within(screen.getByRole('dialog', { name: /seleccionar foco/i })).getByRole('button', { name: /leer capítulo 3/i }));
    document.body.innerHTML = '';
    renderDashboard();

    expect(StorageService.getTodayFocus(profile.id, toLocalDateStr(new Date()))).toBe('t-elegida');
    expect(screen.getByRole('heading', { level: 3, name: 'Leer capítulo 3' })).toBeInTheDocument();
  });
});
