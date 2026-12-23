import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { sileo } from 'sileo';
import { TodoView } from '../components/TodoView';
import { StorageService } from '../services/storage';
import { SessionNavProvider } from '../utils/SessionNavProvider';
import { useSessionNavigation } from '../utils/sessionNavigation';
import { toLocalDateStr } from '../utils/localDate';
import { simularConfirmacion, conMensaje } from './confirmacion';

describe('TodoView', () => {
  const profileId = 'p-test';

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  });

  it('renderiza la cabecera to-do, solapas manila con marcas de agua numericas, entrada rapida y agenda asociada', () => {
    render(<TodoView profileId={profileId} />);

    expect(screen.getByRole('heading', { level: 1, name: /to-do & áreas integradas\./i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /área estudios/i })).toBeInTheDocument();
    expect(screen.getByText(/entrada rápida/i)).toBeInTheDocument();
    expect(screen.getByText(/agenda asociada/i)).toBeInTheDocument();
    expect(screen.getByText(/disciplina hoy,\s*paz mañana/i)).toBeInTheDocument();
  });

  it('permite agregar, alternar y filtrar tareas', async () => {
    const successSpy = vi.spyOn(sileo, 'success');
    const infoSpy = vi.spyOn(sileo, 'info');
    const user = userEvent.setup();

    render(<TodoView profileId={profileId} />);

    expect(screen.getByText(/^Semana \d{1,2}$/)).toBeInTheDocument();

    const input = screen.getByPlaceholderText(/¿qué tienes pendiente\?/i);
    await user.type(input, 'Comprar insumos{enter}');

    expect(screen.getByText('Comprar insumos')).toBeInTheDocument();
    expect(successSpy).toHaveBeenCalledWith({ title: 'Tarea agregada exitosamente' });

    // Toggle completed
    const checkbox = screen.getByRole('checkbox', { name: /completar comprar insumos/i });
    expect(checkbox).not.toBeChecked();
    await user.click(checkbox);
    expect(checkbox).toBeChecked();
    expect(infoSpy).toHaveBeenCalledWith({ title: 'Tarea completada' });

    // Filter pendientes -> no debe aparecer
    const statusFilters = screen.getByRole('region', { name: /filtro de estados/i });
    const pendingFilter = within(statusFilters).getByRole('button', { name: /pendientes/i });
    await user.click(pendingFilter);
    expect(pendingFilter).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Comprar insumos')).not.toBeInTheDocument();

    // Filter completadas -> sí debe aparecer
    const completedFilter = within(statusFilters).getByRole('button', { name: /completadas/i });
    await user.click(completedFilter);
    expect(completedFilter).toHaveAttribute('aria-pressed', 'true');
    expect(pendingFilter).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('Comprar insumos')).toBeInTheDocument();
  });

  it('permite eliminar una tarea tras confirmar', async () => {
    const successSpy = vi.spyOn(sileo, 'success');
    const confirmSpy = simularConfirmacion(true);
    const user = userEvent.setup();
    const areas = StorageService.getAreas(profileId);
    StorageService.saveTodo({
      id: 't-del',
      profileId,
      title: 'Tarea a borrar',
      areaId: areas[0].id,
      priority: 'baja',
      status: 'pendiente',
      completed: false,
      createdAt: '2026-10-09',
    });

    render(<TodoView profileId={profileId} />);

    expect(screen.getByText('Tarea a borrar')).toBeInTheDocument();

    const deleteBtn = screen.getByRole('button', { name: /eliminar tarea a borrar/i });
    await user.click(deleteBtn);

    expect(confirmSpy).toHaveBeenCalledWith(conMensaje('Tarea a borrar'));
    expect(screen.queryByText('Tarea a borrar')).not.toBeInTheDocument();
    expect(successSpy).toHaveBeenCalledWith({ title: 'Tarea eliminada' });
    expect(StorageService.getTodos(profileId)).toEqual([]);
  });

  // Sin registro del día no se muestra una energía elegida: antes aparecía "Alta" sin que nadie la marcara.
  it('sin energía registrada hoy muestra "Sin registrar" y ningún nivel elegido', () => {
    render(<TodoView profileId={profileId} />);

    expect(screen.getByText('Sin registrar')).toBeInTheDocument();
    for (const nivel of ['Baja', 'Suave', 'Media', 'Alta', 'Plena']) {
      expect(screen.getByRole('button', { name: `Nivel ${nivel}` })).toHaveAttribute('aria-pressed', 'false');
    }
  });

  it('no borra la tarea si se cancela la confirmación', async () => {
    simularConfirmacion(false);
    const user = userEvent.setup();
    StorageService.saveTodo({ id: 't-keep', profileId, title: 'Se queda', areaId: StorageService.getAreas(profileId)[0].id, priority: 'baja', status: 'pendiente', createdAt: '2026-10-09' });
    render(<TodoView profileId={profileId} />);

    await user.click(screen.getByRole('button', { name: /eliminar se queda/i }));

    expect(StorageService.getTodos(profileId)).toHaveLength(1);
  });

  // Antes solo se podía cambiar la fecha de una tarea, y las áreas se creaban pero no se podían renombrar ni borrar.
  describe('edición de tareas y áreas', () => {
    const area = (nombre: string) => StorageService.getAreas(profileId).find(a => a.name === nombre)!;

    it('edita el título, la prioridad y el área de una tarea', async () => {
      const user = userEvent.setup();
      StorageService.saveTodo({ id: 't-edit', profileId, title: 'Borrador', areaId: area('Estudios').id, priority: 'baja', status: 'pendiente', createdAt: '2026-10-09' });
      render(<TodoView profileId={profileId} />);

      await user.click(screen.getByRole('button', { name: /editar borrador/i }));
      const dialogo = within(screen.getByRole('dialog', { name: /editar tarea/i }));
      await user.clear(dialogo.getByLabelText(/título/i));
      await user.type(dialogo.getByLabelText(/título/i), 'Informe final');
      await user.selectOptions(dialogo.getByLabelText(/prioridad/i), 'alta');
      await user.selectOptions(dialogo.getByLabelText(/área/i), area('Personal').id);
      await user.click(dialogo.getByRole('button', { name: /guardar cambios/i }));

      expect(StorageService.getTodos(profileId)[0]).toMatchObject({ title: 'Informe final', priority: 'alta', areaId: area('Personal').id });
      // Aparece en la lista y, por ser alta, también en Prioridades clave.
      expect(screen.getAllByText('Informe final').length).toBeGreaterThan(0);
      expect(screen.queryByText('Borrador')).not.toBeInTheDocument();
    });

    it('renombra un área', async () => {
      const user = userEvent.setup();
      render(<TodoView profileId={profileId} />);

      await user.click(screen.getByRole('button', { name: /área estudios/i }));
      await user.click(screen.getByRole('button', { name: /editar área estudios/i }));
      const dialogo = within(screen.getByRole('dialog', { name: /editar área temática/i }));
      await user.clear(dialogo.getByLabelText(/nombre del área/i));
      await user.type(dialogo.getByLabelText(/nombre del área/i), 'Tesis');
      await user.click(dialogo.getByRole('button', { name: /guardar área/i }));

      expect(StorageService.getAreas(profileId).map(a => a.name)).toContain('Tesis');
      expect(screen.getByRole('button', { name: 'Área Tesis' })).toBeInTheDocument();
    });

    it('borrar un área pasa sus tareas a General', async () => {
      simularConfirmacion(true);
      const user = userEvent.setup();
      StorageService.saveTodo({ id: 't-area', profileId, title: 'Leer paper', areaId: area('Estudios').id, priority: 'media', status: 'pendiente', createdAt: '2026-10-09' });
      render(<TodoView profileId={profileId} />);

      await user.click(screen.getByRole('button', { name: /área estudios/i }));
      await user.click(screen.getByRole('button', { name: /editar área estudios/i }));
      await user.click(within(screen.getByRole('dialog', { name: /editar área temática/i })).getByRole('button', { name: /eliminar área/i }));

      expect(StorageService.getAreas(profileId).map(a => a.name)).not.toContain('Estudios');
      expect(StorageService.getTodos(profileId)[0].areaId).toBe(area('General').id);
    });

    it('no deja borrar la última área', async () => {
      const user = userEvent.setup();
      localStorage.setItem(`espiralia_${profileId}_areas`, JSON.stringify([{ id: 'area-unica', profileId, name: 'Única', color: '#e8a55a', createdAt: '2026-10-09' }]));
      render(<TodoView profileId={profileId} />);

      await user.click(screen.getByRole('button', { name: /área única/i }));
      await user.click(screen.getByRole('button', { name: /editar área única/i }));

      expect(within(screen.getByRole('dialog', { name: /editar área temática/i })).getByRole('button', { name: /eliminar área/i })).toBeDisabled();
    });
  });

  it('muestra mensajes explicativos contextuales cuando la lista esta vacia', async () => {
    const user = userEvent.setup();
    render(<TodoView profileId={profileId} />);

    expect(screen.getByText(/aún no has agregado tareas/i)).toBeInTheDocument();
    expect(screen.getByText(/usa el formulario superior para crear tu primera tarea/i)).toBeInTheDocument();

    const input = screen.getByPlaceholderText(/¿qué tienes pendiente\?/i);
    await user.type(input, 'Tarea de prueba{enter}');

    const statusFilters = screen.getByRole('region', { name: /filtro de estados/i });
    const completedFilter = within(statusFilters).getByRole('button', { name: /completadas/i });
    await user.click(completedFilter);

    expect(screen.getByText(/sin tareas completadas aún/i)).toBeInTheDocument();

    const allFilter = within(statusFilters).getByRole('button', { name: /todas/i });
    await user.click(allFilter);

    const checkbox = screen.getByRole('checkbox', { name: /completar tarea de prueba/i });
    await user.click(checkbox);

    await user.click(within(statusFilters).getByRole('button', { name: /pendientes/i }));
    expect(screen.getByText(/¡todo al día!/i)).toBeInTheDocument();
  });

  it('renderiza barra de áreas temáticas con conteos y permite filtrar por área', async () => {
    const user = userEvent.setup();
    const areas = StorageService.getAreas(profileId);
    const estudios = areas.find(a => a.name === 'Estudios')!;
    const personal = areas.find(a => a.name === 'Personal')!;

    StorageService.saveTodo({
      id: 't-w',
      profileId,
      title: 'Reporte trimestral',
      areaId: estudios.id,
      priority: 'alta',
      status: 'pendiente',
      createdAt: '2026-10-10',
    });
    StorageService.saveTodo({
      id: 't-p',
      profileId,
      title: 'Comprar frutas',
      areaId: personal.id,
      priority: 'media',
      status: 'pendiente',
      createdAt: '2026-10-10',
    });

    render(<TodoView profileId={profileId} />);

    // Barra de áreas
    const areaNav = screen.getByRole('region', { name: /áreas temáticas/i });
    expect(within(areaNav).getByText('Estudios')).toBeInTheDocument();
    expect(within(areaNav).getByText('Personal')).toBeInTheDocument();

    // Filtra por Estudios
    await user.click(within(areaNav).getByRole('button', { name: /área estudios/i }));
    expect(screen.getByText('Reporte trimestral')).toBeInTheDocument();
    expect(screen.queryByText('Comprar frutas')).not.toBeInTheDocument();

    // Filtra por Personal
    await user.click(within(areaNav).getByRole('button', { name: /área personal/i }));
    expect(screen.queryByText('Reporte trimestral')).not.toBeInTheDocument();
    expect(screen.getByText('Comprar frutas')).toBeInTheDocument();

    // Filtra por Todas las áreas
    await user.click(within(areaNav).getByRole('button', { name: /todas las áreas/i }));
    expect(screen.getAllByText('Reporte trimestral')[0]).toBeInTheDocument();
    expect(screen.getByText('Comprar frutas')).toBeInTheDocument();
  });

  it('permite marcar tarea como en_progreso y filtrar por estado en progreso', async () => {
    const user = userEvent.setup();
    const areas = StorageService.getAreas(profileId);

    StorageService.saveTodo({
      id: 't-prog',
      profileId,
      title: 'Escribir artículo',
      areaId: areas[0].id,
      priority: 'alta',
      status: 'pendiente',
      createdAt: '2026-10-10',
    });

    render(<TodoView profileId={profileId} />);

    const statusPill = screen.getByRole('button', { name: /estado: pendiente/i });
    await user.click(statusPill);

    expect(screen.getByRole('button', { name: /estado: en progreso/i })).toBeInTheDocument();
    expect(StorageService.getTodos(profileId)[0].status).toBe('en_progreso');

    // Filtro "En progreso"
    const statusFilters = screen.getByRole('region', { name: /filtro de estados/i });
    const progFilter = within(statusFilters).getByRole('button', { name: /en progreso/i });
    await user.click(progFilter);
    expect(screen.getAllByText('Escribir artículo')[0]).toBeInTheDocument();

    // Filtro "Pendientes" no la debe mostrar en lista detallada
    const pendFilter = within(statusFilters).getByRole('button', { name: /pendientes/i });
    await user.click(pendFilter);
    const detailedSection = screen.getByText(/tareas que importan/i).closest('div')!;
    expect(within(detailedSection).queryByText('Escribir artículo')).not.toBeInTheDocument();
  });

  it('permite asignar fecha de vencimiento al crear y editarla en la tarjeta', async () => {
    const user = userEvent.setup();
    render(<TodoView profileId={profileId} />);

    const input = screen.getByPlaceholderText(/¿qué tienes pendiente\?/i);
    await user.type(input, 'Pagar cuentas');

    const dateInput = screen.getByLabelText(/fecha de vencimiento/i);
    await user.type(dateInput, '2026-10-25');

    const addBtn = screen.getByRole('button', { name: /añadir/i });
    await user.click(addBtn);

    expect(screen.getByText('Pagar cuentas')).toBeInTheDocument();
    const todo = StorageService.getTodos(profileId).find(t => t.title === 'Pagar cuentas');
    expect(todo?.dueDate).toBe('2026-10-25');

    // Píldora de vencimiento en la tarjeta
    const duePill = screen.getByRole('button', { name: /vencimiento: 2026-10-25/i });
    expect(duePill).toBeInTheDocument();
  });

  it('permite crear una nueva área temática desde el modal de gestión', async () => {
    const user = userEvent.setup();
    render(<TodoView profileId={profileId} />);

    const newAreaBtn = screen.getByRole('button', { name: /crear área/i });
    await user.click(newAreaBtn);

    const dialog = screen.getByRole('dialog', { name: /nueva área temática/i });
    expect(dialog).toBeInTheDocument();

    const nameInput = within(dialog).getByLabelText(/nombre del área/i);
    await user.type(nameInput, 'Nutrición');

    const saveBtn = within(dialog).getByRole('button', { name: /guardar área/i });
    await user.click(saveBtn);

    const areaNav = screen.getByRole('region', { name: /áreas temáticas/i });
    expect(within(areaNav).getByText('Nutrición')).toBeInTheDocument();
    expect(StorageService.getAreas(profileId).some(a => a.name === 'Nutrición')).toBe(true);
  });

  it('mantiene estricto aislamiento de áreas y tareas entre dos perfiles', () => {
    StorageService.getAreas('perfil-1');
    StorageService.saveArea({
      id: 'a-excl',
      profileId: 'perfil-1',
      name: 'Solo Perfil 1',
      color: '#ff0000',
      createdAt: '2026-10-10',
    });
    StorageService.saveTodo({
      id: 't-p1',
      profileId: 'perfil-1',
      title: 'Tarea confidencial 1',
      areaId: 'a-excl',
      priority: 'alta',
      status: 'pendiente',
      createdAt: '2026-10-10',
    });

    render(<TodoView profileId="perfil-2" />);

    expect(screen.queryByText('Solo Perfil 1')).not.toBeInTheDocument();
    expect(screen.queryByText('Tarea confidencial 1')).not.toBeInTheDocument();
  });

  describe('Agenda Asociada y Energía Diaria en TodoView', () => {
    it('conecta Agenda Asociada a los eventos reales del perfil y elimina eventos estáticos de mock', () => {
      StorageService.saveEvent({
        id: 'ev-real-1',
        profileId,
        title: 'Revisión Técnica de Vehículo',
        date: toLocalDateStr(new Date()),
        startTime: '10:00',
        endTime: '11:00',
        category: 'personal',
      });

      render(<TodoView profileId={profileId} />);

      expect(screen.getByText('Revisión Técnica de Vehículo')).toBeInTheDocument();
      expect(screen.queryByText(/Simulacro Conaset & Práctica en Calle/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Sesión Terapia Clínica Presencial/i)).not.toBeInTheDocument();
    });

    // Hallazgo 19 de la auditoría 002: "MIÉ" en ámbar #e8a55a sobre el papel quedaba cerca de 2.1:1.
    // Los tokens de texto se redefinen dentro del Papel y textTokensContrast los mide sobre cada tinte.
    it('escribe el día de cada hito con un token de texto, no con el acento de su categoría', () => {
      const hoy = toLocalDateStr(new Date());
      StorageService.saveEvent({ id: 'ev-u', profileId, title: 'Hito urgente', date: hoy, category: 'urgente' });
      StorageService.saveEvent({ id: 'ev-t', profileId, title: 'Hito de trabajo', date: hoy, category: 'trabajo' });
      StorageService.saveEvent({ id: 'ev-p', profileId, title: 'Hito personal', date: hoy, category: 'personal' });

      render(<TodoView profileId={profileId} />);

      const dia = (titulo: string) =>
        screen.getByRole('heading', { level: 4, name: titulo }).closest('[style]')!.querySelector('span')!.style.color;
      expect(dia('Hito urgente')).toBe('var(--color-text-error)');
      expect(dia('Hito de trabajo')).toBe('var(--color-text-teal)');
      expect(dia('Hito personal')).toBe('var(--color-text-amber)');
    });

    it('no muestra en Próximos hitos los eventos que ya pasaron', () => {
      StorageService.saveEvent({ id: 'ev-pasado', profileId, title: 'Evento de la semana pasada', date: '2000-01-05' });

      render(<TodoView profileId={profileId} />);

      expect(screen.queryByText('Evento de la semana pasada')).not.toBeInTheDocument();
      expect(screen.getByText(/sin eventos agendados próximamente/i)).toBeInTheDocument();
    });

    it('el enlace a la vista semanal navega a Agenda', async () => {
      const user = userEvent.setup();
      const onNavigate = vi.fn();
      render(<TodoView profileId={profileId} onNavigate={onNavigate} />);

      await user.click(screen.getByRole('button', { name: /ver vista semanal extendida en agenda/i }));

      expect(onNavigate).toHaveBeenCalledWith('agenda');
    });

    it('persiste el nivel de energía diario seleccionado en StorageService', async () => {
      const { toLocalDateStr } = await import('../../src/utils/localDate');
      const user = userEvent.setup();
      render(<TodoView profileId={profileId} />);

      const sunBtn = screen.getByRole('button', { name: /nivel plena/i });
      await user.click(sunBtn);

      const todayStr = toLocalDateStr(new Date());
      expect(StorageService.getTodayMood(profileId, todayStr)).toBe('☀️');
    });

    it('conecta Top Priorities a las tareas críticas reales y elimina mocks de conaset', async () => {
      const user = userEvent.setup();
      StorageService.saveTodo({
        id: 'todo-crit-real',
        profileId,
        areaId: 'default',
        title: 'Presentación Directorio Q4',
        priority: 'alta',
        status: 'pendiente',
        completed: false,
        createdAt: '2026-10-17',
      });

      render(<TodoView profileId={profileId} />);

      expect(screen.getByRole('heading', { level: 4, name: 'Presentación Directorio Q4' })).toBeInTheDocument();
      expect(screen.queryByText(/Estudio Conaset: Repasar señales de prioridad/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Llevar libreta física de desahogo a consulta/i)).not.toBeInTheDocument();

      const checkbox = screen.getByRole('button', { name: /completar prioridad presentación directorio q4/i });
      await user.click(checkbox);

      expect(StorageService.getTodos(profileId).find(t => t.id === 'todo-crit-real')?.completed).toBe(true);
    });

    it('Top Priorities muestra estado limpio cuando no hay tareas críticas pendientes', () => {
      render(<TodoView profileId={profileId} />);
      expect(screen.getByText(/todo al día • ninguna prioridad crítica pendiente/i)).toBeInTheDocument();
      expect(screen.queryByText(/Estudio Conaset/i)).not.toBeInTheDocument();
    });

    it('pone el sello carmín al completar tarea y no conserva grapas ni relleno de ejemplo', () => {
      StorageService.saveTodo({
        id: 'todo-staple-test',
        profileId,
        areaId: 'default',
        title: 'Caligrafía y apunte escolar',
        priority: 'media',
        status: 'completada',
        completed: true,
        createdAt: '2026-10-18',
      });

      const { container } = render(<TodoView profileId={profileId} />);

      for (const ornamento of ['schoolStaplesBar', 'schoolMarginGuide', 'washiTape', 'tornEdge', 'metalClipAccent', 'metalPaperclipCorner']) {
        expect(container.querySelector(`[class*="${ornamento}"]`), ornamento).toBeNull();
      }
      expect(screen.queryByText(/antidistracciones/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/vaciado mental/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/small steps every day/i)).not.toBeInTheDocument();
      expect(container.querySelectorAll('[data-tinte="terracota"]').length).toBeGreaterThanOrEqual(2);
      expect(container.querySelector('[data-tinte="pizarra"]')).not.toBeNull();

      const stamp = container.querySelector('[class*="stampCompletedSeal"]');
      expect(stamp).toBeInTheDocument();
      expect(stamp).toHaveAttribute('aria-hidden', 'true');
      expect(stamp).toHaveTextContent('HECHO');
    });

    it('conserva el borrador y no muestra éxito si localStorage falla por cuota al crear tarea', async () => {
      const user = userEvent.setup();
      render(<TodoView profileId={profileId} />);
      const successSpy = vi.spyOn(sileo, 'success');
      const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('full', 'QuotaExceededError');
      });

      try {
        const input = screen.getByPlaceholderText(/¿qué tienes pendiente\?/i);
        await user.type(input, 'Tarea sin espacio{enter}');

        expect(successSpy).not.toHaveBeenCalled();
        expect(input).toHaveValue('Tarea sin espacio');
      } finally {
        setItemSpy.mockRestore();
      }
    });

    it('sincroniza el nivel de energía al cambiar de día tras medianoche', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 9, 26, 23, 55));
      StorageService.setTodayMood(profileId, '2026-10-26', '☀️');
      StorageService.setTodayMood(profileId, '2026-10-27', '☁️');

      render(<TodoView profileId={profileId} />);
      expect(screen.getByRole('button', { name: 'Nivel Plena' })).toHaveAttribute('aria-pressed', 'true');

      vi.setSystemTime(new Date(2026, 9, 27, 8, 0));
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });

      expect(screen.getByRole('button', { name: 'Nivel Plena' })).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getByRole('button', { name: 'Nivel Baja' })).toHaveAttribute('aria-pressed', 'true');
    });
  });

  describe('Sesión y aterrizaje en TodoView', () => {
    it('persiste filtros en memoria y aterriza desde salto saliendo de AreaIntegratedWorkspace', async () => {
      const user = userEvent.setup();
      const areas = StorageService.getAreas(profileId);
      StorageService.saveTodo({
        id: 't-land-1',
        profileId,
        title: 'Tarea completada oculta',
        areaId: areas[0].id,
        priority: 'alta',
        status: 'completada',
        completed: true,
        createdAt: '2026-10-15',
      });

      const Harness: React.FC = () => {
        const nav = useSessionNavigation();
        return (
          <div>
            <button
              type="button"
              onClick={() => nav?.setPendingJump({ targetView: 'todo', entityType: 'todo', entityId: 't-land-1' })}
            >
              Saltar a tarea
            </button>
            <TodoView profileId={profileId} />
          </div>
        );
      };

      const { rerender } = render(
        <SessionNavProvider key={profileId}>
          <Harness />
        </SessionNavProvider>,
      );

      const areaNav = screen.getByRole('region', { name: /áreas temáticas/i });
      await user.click(within(areaNav).getByRole('button', { name: new RegExp(areas[0].name, 'i') }));
      expect(screen.getByRole('heading', { name: new RegExp(`espacio de ${areas[0].name}`, 'i') })).toBeInTheDocument();

      // Remonta manteniendo área en sesión
      rerender(
        <SessionNavProvider key={profileId}>
          <Harness />
        </SessionNavProvider>,
      );
      expect(screen.getByRole('heading', { name: new RegExp(`espacio de ${areas[0].name}`, 'i') })).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Saltar a tarea' }));

      await waitFor(() => {
        const nodes = document.querySelectorAll('[data-focus-id="todo:t-land-1"]');
        expect(nodes).toHaveLength(1);
        expect(document.activeElement).toBe(nodes[0]);
      });
    });

    it('promueve tarea desde TodoEditModal a Planner y Agenda con Escape jerárquico y navegación directa', async () => {
      const user = userEvent.setup();
      const areas = StorageService.getAreas(profileId);
      const longTitle = `${'A'.repeat(125)} tarea larga`;
      StorageService.saveTodo({
        id: 't-promo-1',
        profileId,
        title: longTitle,
        areaId: areas[0].id,
        priority: 'alta',
        status: 'pendiente',
        createdAt: '2026-10-15',
      });

      const onNavigate = vi.fn();
      const JumpProbe: React.FC = () => {
        const nav = useSessionNavigation();
        return <span data-testid="promo-jump">{nav?.pendingJump ? `${nav.pendingJump.targetView}:${nav.pendingJump.entityId}` : 'none'}</span>;
      };

      render(
        <SessionNavProvider key={profileId}>
          <JumpProbe />
          <TodoView profileId={profileId} onNavigate={onNavigate} />
        </SessionNavProvider>,
      );

      await user.click(screen.getByRole('button', { name: new RegExp(`editar ${longTitle}`, 'i') }));
      const dialog = screen.getByRole('dialog', { name: /editar tarea/i });

      // Escape jerárquico: abre tira de Planner, primer Escape repliega devolviendo foco al botón
      const plannerTrigger = within(dialog).getByRole('button', { name: /llevar a planner/i });
      expect(plannerTrigger).toHaveAttribute('aria-expanded', 'false');
      await user.click(plannerTrigger);
      expect(plannerTrigger).toHaveAttribute('aria-expanded', 'true');
      await user.keyboard('{Escape}');
      expect(plannerTrigger).toHaveAttribute('aria-expanded', 'false');
      expect(document.activeElement).toBe(plannerTrigger);
      expect(screen.getByRole('dialog', { name: /editar tarea/i })).toBeInTheDocument();

      // Confirmar Planner con éxito
      await user.click(plannerTrigger);
      await user.click(within(dialog).getByRole('button', { name: /confirmar planner/i }));
      expect(StorageService.getPlanner(profileId)).toHaveLength(1);
      const viewPlannerBtn = within(dialog).getByRole('button', { name: /ver en planner/i });
      expect(viewPlannerBtn).not.toHaveAttribute('aria-expanded');

      // Abrir Agenda: muestra aviso de 120 chars, permite editar y confirmar
      const agendaTrigger = within(dialog).getByRole('button', { name: /agendar en agenda/i });
      await user.click(agendaTrigger);
      expect(within(dialog).getByText(/se ajustó a 120 caracteres/i)).toBeInTheDocument();
      await user.click(within(dialog).getByRole('button', { name: /confirmar agenda/i }));
      expect(StorageService.getEvents(profileId)).toHaveLength(1);

      await user.click(within(dialog).getByRole('button', { name: /ver en agenda/i }));
      expect(onNavigate).toHaveBeenCalledWith('agenda');
      expect(screen.getByTestId('promo-jump')).toHaveTextContent(/^agenda:/);
    });

    it('mantiene tira abierta con alerta si localStorage falla por cuota al promover a Planner', async () => {
      const user = userEvent.setup();
      const areas = StorageService.getAreas(profileId);
      StorageService.saveTodo({
        id: 't-quota',
        profileId,
        title: 'Tarea con cuota',
        areaId: areas[0].id,
        priority: 'media',
        status: 'pendiente',
        createdAt: '2026-10-15',
      });

      render(<TodoView profileId={profileId} />);
      await user.click(screen.getByRole('button', { name: /editar tarea con cuota/i }));
      const dialog = screen.getByRole('dialog', { name: /editar tarea/i });
      await user.click(within(dialog).getByRole('button', { name: /llevar a planner/i }));

      const savePlannerSpy = vi.spyOn(StorageService, 'savePlanner').mockReturnValue(false);
      try {
        await user.click(within(dialog).getByRole('button', { name: /confirmar planner/i }));
        expect(within(dialog).getByRole('alert')).toHaveTextContent(/no se pudo guardar el bloque/i);
        expect(within(dialog).getByRole('button', { name: /confirmar planner/i })).toBeInTheDocument();
      } finally {
        savePlannerSpy.mockRestore();
      }
    });

    const abrirEdicion = async (id: string) => {
      const user = userEvent.setup();
      StorageService.saveTodo({
        id,
        profileId,
        title: 'Con notas',
        areaId: StorageService.getAreas(profileId)[0].id,
        priority: 'media',
        status: 'pendiente',
        createdAt: '2026-10-15',
      });
      render(<TodoView profileId={profileId} />);
      await user.click(screen.getByRole('button', { name: /editar con notas/i }));
      return { user, dialog: screen.getByRole('dialog', { name: /editar tarea/i }) };
    };
    const campoNotas = (dialog: HTMLElement) => within(dialog).getByRole('textbox', { name: 'Notas (opcional)' });

    it('lleva las notas recortadas al bloque y al evento, y las vacía al abrir otro panel', async () => {
      const { user, dialog } = await abrirEdicion('t-notas');

      await user.click(within(dialog).getByRole('button', { name: /llevar a planner/i }));
      await user.type(campoNotas(dialog), '  Repasar el capítulo 3  ');
      await user.click(within(dialog).getByRole('button', { name: /confirmar planner/i }));
      expect(StorageService.getPlanner(profileId)[0].notes).toBe('Repasar el capítulo 3');

      await user.click(within(dialog).getByRole('button', { name: /agendar en agenda/i }));
      expect(campoNotas(dialog)).toHaveValue('');
      await user.type(campoNotas(dialog), '  Llevar apuntes  ');
      await user.click(within(dialog).getByRole('button', { name: /confirmar agenda/i }));
      expect(StorageService.getEvents(profileId)[0].notes).toBe('Llevar apuntes');
    });

    it('con doble clic en confirmar crea un solo bloque y un solo evento', async () => {
      const { user, dialog } = await abrirEdicion('t-doble');

      await user.click(within(dialog).getByRole('button', { name: /llevar a planner/i }));
      await user.dblClick(within(dialog).getByRole('button', { name: /confirmar planner/i }));
      await user.click(within(dialog).getByRole('button', { name: /agendar en agenda/i }));
      await user.dblClick(within(dialog).getByRole('button', { name: /confirmar agenda/i }));

      expect(StorageService.getPlanner(profileId)).toHaveLength(1);
      expect(StorageService.getEvents(profileId)).toHaveLength(1);
    });

    it('no guarda notes si solo hay espacios', async () => {
      const { user, dialog } = await abrirEdicion('t-espacios');

      await user.click(within(dialog).getByRole('button', { name: /llevar a planner/i }));
      await user.type(campoNotas(dialog), '   ');
      await user.click(within(dialog).getByRole('button', { name: /confirmar planner/i }));

      expect(StorageService.getPlanner(profileId)[0]).not.toHaveProperty('notes');
    });

    it('conserva las notas escritas si falla el guardado por cuota', async () => {
      const { user, dialog } = await abrirEdicion('t-cuota-notas');

      await user.click(within(dialog).getByRole('button', { name: /agendar en agenda/i }));
      await user.type(campoNotas(dialog), 'No perder esto');
      const spy = vi.spyOn(StorageService, 'saveEvent').mockReturnValue(false);
      try {
        await user.click(within(dialog).getByRole('button', { name: /confirmar agenda/i }));
        expect(within(dialog).getByRole('alert')).toBeInTheDocument();
        expect(campoNotas(dialog)).toHaveValue('No perder esto');
      } finally {
        spy.mockRestore();
      }
    });
  });
});
