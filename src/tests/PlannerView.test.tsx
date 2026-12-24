import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { sileo } from 'sileo';
import { PlannerView } from '../components/PlannerView';
import { StorageService } from '../services/storage';
import { SessionNavProvider } from '../utils/SessionNavProvider';
import { useSessionNavigation } from '../utils/sessionNavigation';
import { isoWeekKey } from '../utils/localDate';
import { simularConfirmacion } from './confirmacion';

describe('PlannerView integración semanal y metas', () => {
  const profileId = 'p-planner';

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('renderiza las columnas de los 7 días (Lunes a Domingo) y el drawer de metas', () => {
    render(<PlannerView profileId={profileId} />);

    expect(screen.getByRole('heading', { level: 2, name: /planner semanal/i })).toBeInTheDocument();
    expect(screen.getByText('Lunes')).toBeInTheDocument();
    expect(screen.getByText('Martes')).toBeInTheDocument();
    expect(screen.getByText('Miércoles')).toBeInTheDocument();
    expect(screen.getByText('Jueves')).toBeInTheDocument();
    expect(screen.getByText('Viernes')).toBeInTheDocument();
    expect(screen.getByText('Sábado')).toBeInTheDocument();
    expect(screen.getByText('Domingo')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Metas' })).toBeInTheDocument();
  });

  it('permite abrir modal y registrar un nuevo bloque para un día específico', async () => {
    const successSpy = vi.spyOn(sileo, 'success');
    const user = userEvent.setup();

    render(<PlannerView profileId={profileId} />);

    // Click en + Bloque en la columna Lunes
    const addLunesBtn = screen.getByRole('button', { name: /agregar bloque lunes/i });
    await user.click(addLunesBtn);

    expect(screen.getByRole('heading', { name: /nuevo bloque de enfoque/i })).toBeInTheDocument();

    const titleInput = screen.getByLabelText(/título del bloque/i);
    await user.type(titleInput, 'Sesión teórica Clase B');

    const saveBtn = screen.getByRole('button', { name: /guardar bloque/i });
    await user.click(saveBtn);

    expect(screen.getByText('Sesión teórica Clase B')).toBeInTheDocument();
    expect(successSpy).toHaveBeenCalledWith({ title: 'Bloque de enfoque guardado' });
  });

  it('muestra bloques legados en la columna "Sin día asignado" y permite completarlos', async () => {
    const user = userEvent.setup();
    StorageService.savePlanner({
      id: 'pb-legacy-1',
      profileId,
      period: 'semanal',
      timeSlot: 'tarde',
      title: 'Bloque legado sin día',
      priority: 'media',
      completed: false,
    });

    render(<PlannerView profileId={profileId} />);

    expect(screen.getByText('Sin día asignado')).toBeInTheDocument();
    expect(screen.getByText('Bloque legado sin día')).toBeInTheDocument();

    const checkbox = screen.getByRole('checkbox', { name: /completar bloque legado sin día/i });
    expect(checkbox).not.toBeChecked();

    await user.click(checkbox);
    expect(checkbox).toBeChecked();
  });

  it('calcula y actualiza el medidor de cumplimiento semanal', async () => {
    const user = userEvent.setup();
    StorageService.savePlanner({
      id: 'pb-1',
      profileId,
      period: 'semanal',
      timeSlot: 'mañana',
      title: 'Bloque 1',
      priority: 'alta',
      completed: true,
      dayOfWeek: 1,
    });
    StorageService.savePlanner({
      id: 'pb-2',
      profileId,
      period: 'semanal',
      timeSlot: 'tarde',
      title: 'Bloque 2',
      priority: 'media',
      completed: false,
      dayOfWeek: 1,
    });

    render(<PlannerView profileId={profileId} />);

    // 1 de 2 completados = 50%
    expect(screen.getByText(/50%/)).toBeInTheDocument();

    const checkbox = screen.getByRole('checkbox', { name: /completar bloque 2/i });
    await user.click(checkbox);

    // 2 de 2 completados = 100%
    expect(screen.getByText(/100%/)).toBeInTheDocument();
  });

  it('permite navegar entre semanas y restablecer con el botón Hoy', async () => {
    const user = userEvent.setup();
    render(<PlannerView profileId={profileId} />);

    const nextWeekBtn = screen.getByRole('button', { name: /semana siguiente/i });
    const todayBtn = screen.getByRole('button', { name: /hoy/i });

    const initialLabel = screen.getByText(/–/i).textContent;

    await user.click(nextWeekBtn);
    expect(screen.getByText(/–/i).textContent).not.toBe(initialLabel);

    await user.click(todayBtn);
    expect(screen.getByText(/–/i).textContent).toBe(initialLabel);
  });

  it('inicializa correctamente el día en modal y limpia campos entre aperturas', async () => {
    const user = userEvent.setup();
    render(<PlannerView profileId={profileId} />);

    // Abrir desde Miércoles
    const addMiercolesBtn = screen.getByRole('button', { name: /agregar bloque miércoles/i });
    await user.click(addMiercolesBtn);

    const daySelect = screen.getByLabelText(/día de la semana/i) as HTMLSelectElement;
    expect(daySelect.value).toBe('3'); // Miércoles = 3

    const titleInput = screen.getByLabelText(/título del bloque/i);
    await user.type(titleInput, 'Lectura miércoles');

    const cancelBtn = screen.getByRole('button', { name: /cancelar/i });
    await user.click(cancelBtn);

    // Abrir ahora desde Jueves
    const addJuevesBtn = screen.getByRole('button', { name: /agregar bloque jueves/i });
    await user.click(addJuevesBtn);

    const daySelectJueves = screen.getByLabelText(/día de la semana/i) as HTMLSelectElement;
    expect(daySelectJueves.value).toBe('4'); // Jueves = 4

    const titleInputJueves = screen.getByLabelText(/título del bloque/i) as HTMLInputElement;
    expect(titleInputJueves.value).toBe(''); // Limpio
  });

  it('permite filtrar bloques por prioridad en el sub-header', async () => {
    const user = userEvent.setup();
    StorageService.savePlanner({
      id: 'pb-alta',
      profileId,
      period: 'semanal',
      timeSlot: 'mañana',
      title: 'Bloque Alta Prioridad',
      priority: 'alta',
      completed: false,
      dayOfWeek: 1,
    });
    StorageService.savePlanner({
      id: 'pb-baja',
      profileId,
      period: 'semanal',
      timeSlot: 'tarde',
      title: 'Bloque Baja Prioridad',
      priority: 'baja',
      completed: false,
      dayOfWeek: 1,
    });

    render(<PlannerView profileId={profileId} />);

    expect(screen.getByText('Bloque Alta Prioridad')).toBeInTheDocument();
    expect(screen.getByText('Bloque Baja Prioridad')).toBeInTheDocument();

    const altaPill = screen.getByRole('button', { name: /prioridad alta/i });
    await user.click(altaPill);

    expect(screen.getByText('Bloque Alta Prioridad')).toBeInTheDocument();
    expect(screen.queryByText('Bloque Baja Prioridad')).not.toBeInTheDocument();

    const todasPill = screen.getByRole('button', { name: /todas las prioridades/i });
    await user.click(todasPill);

    expect(screen.getByText('Bloque Alta Prioridad')).toBeInTheDocument();
    expect(screen.getByText('Bloque Baja Prioridad')).toBeInTheDocument();
  });

  it('renderiza la cabecera focus plan, rejilla semanal de 7 columnas y top priorities con clip', () => {
    render(<PlannerView profileId={profileId} />);

    expect(screen.getByRole('heading', { level: 1, name: /plan de enfoque y agenda semanal\./i })).toBeInTheDocument();
    expect(screen.getByText(/prioridades de la semana/i)).toBeInTheDocument();
    expect(screen.getByText(/hábitos de la semana/i)).toBeInTheDocument();
    expect(screen.getByText(/disciplina hoy, paz mañana/i)).toBeInTheDocument();
  });

  it('muestra la semana ISO en una pieza de Papel y no conserva los ornamentos de plano técnico', () => {
    const { container } = render(<PlannerView profileId={profileId} />);

    expect(screen.getByText(/^Semana \d{1,2}$/)).toBeInTheDocument();
    expect(container.querySelector('[class*="satinBookmarkRibbon"]')).toBeNull();
    expect(container.querySelector('[class*="registrationCross"]')).toBeNull();
    expect(container.querySelector('[class*="brassClip"]')).toBeNull();
    expect(screen.queryByText(/recordatorios y notas rápidas/i)).not.toBeInTheDocument();
  });

  it('pone la semana en un Pliego y las metas en un Papel salvia', () => {
    const { container } = render(<PlannerView profileId={profileId} />);

    const grid = screen.getByRole('region', { name: /grilla semanal/i });
    expect(grid.querySelector('svg')).not.toBeNull();
    expect(container.querySelector('[data-tinte="salvia"]')).not.toBeNull();
  });

  describe('Hábitos y energía reales', () => {
    it('sin hábitos muestra un estado vacío y no inventa "Lectura 25 min"', () => {
      render(<PlannerView profileId={profileId} />);

      expect(screen.getByText(/sin hábitos registrados/i)).toBeInTheDocument();
      expect(screen.queryByText(/lectura 25 min/i)).not.toBeInTheDocument();
    });

    it('marca un día de un hábito del Dashboard y lo guarda en la clave de hábitos', async () => {
      const user = userEvent.setup();
      StorageService.saveHabit({
        id: 'h-1',
        profileId,
        name: 'Caminar',
        daysCompleted: [false, false, false, false, false, false, false],
      });
      render(<PlannerView profileId={profileId} />);

      const miercoles = screen.getByRole('button', { name: 'Caminar: miércoles' });
      expect(miercoles).toHaveAttribute('aria-pressed', 'false');
      await user.click(miercoles);

      expect(miercoles).toHaveAttribute('aria-pressed', 'true');
      expect(StorageService.getHabits(profileId)[0].daysCompleted[2]).toBe(true);
    });

    it('guarda la energía del día con los mismos valores que To-Do y la recuerda al recargar', async () => {
      const user = userEvent.setup();
      const hoy = new Date();
      const hoyStr = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
      const { unmount } = render(<PlannerView profileId={profileId} />);

      await user.click(screen.getByRole('button', { name: 'Energía Baja' }));
      expect(StorageService.getTodayMood(profileId, hoyStr)).toBe('☁️');
      unmount();

      render(<PlannerView profileId={profileId} />);
      expect(screen.getByRole('button', { name: 'Energía Baja' })).toHaveAttribute('aria-pressed', 'true');
    });
  });

  describe('Eje de horas', () => {
    // Técnica: partición de equivalencia (con hora desordenada / sin hora).
    it('ordena los bloques del día por hora y deja al final los que no tienen', () => {
      const base = { profileId, period: 'semanal' as const, priority: 'media' as const, completed: false, dayOfWeek: 1 as const };
      StorageService.savePlanner({ ...base, id: 'pb-t', timeSlot: 'tarde', title: 'Revisión', time: '15:00' });
      StorageService.savePlanner({ ...base, id: 'pb-s', timeSlot: 'noche', title: 'Sin hora' });
      StorageService.savePlanner({ ...base, id: 'pb-m', timeSlot: 'mañana', title: 'Lectura', time: '08:30' });

      render(<PlannerView profileId={profileId} />);

      const lunes = within(screen.getByRole('region', { name: 'Columna Lunes' }));
      const orden = lunes.getAllByRole('checkbox').map(c => c.getAttribute('aria-label'));
      expect(orden).toEqual(['Completar Lectura', 'Completar Revisión', 'Completar Sin hora']);
      expect(lunes.getByText('08:30').tagName).toBe('TIME');
    });
  });

  describe('Columna de hoy', () => {
    it('marca solo la columna del día actual con aria-current y la etiqueta "Hoy"', () => {
      render(<PlannerView profileId={profileId} />);

      const hoy = screen.getAllByRole('region').filter(el => el.getAttribute('aria-current') === 'date');
      expect(hoy).toHaveLength(1);
      const nombres = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
      expect(hoy[0]).toHaveAttribute('aria-label', `Columna ${nombres[new Date().getDay()]}`);
      expect(hoy[0]).toHaveTextContent('Hoy');
    });

    it('en otra semana ninguna columna se marca como hoy', async () => {
      const user = userEvent.setup();
      render(<PlannerView profileId={profileId} />);

      await user.click(screen.getByRole('button', { name: /semana siguiente/i }));

      expect(screen.queryAllByRole('region').filter(el => el.getAttribute('aria-current') === 'date')).toHaveLength(0);
    });
  });

  describe('semanas reales', () => {
    it('un bloque de esta semana no se repite en la siguiente', async () => {
      const user = userEvent.setup();
      StorageService.savePlanner({
        id: 'blk-semana', profileId, period: 'semanal', timeSlot: 'mañana', title: 'Taller de tesis',
        priority: 'media', completed: false, dayOfWeek: 1, weekKey: isoWeekKey(new Date()),
      });
      render(<PlannerView profileId={profileId} />);
      expect(screen.getByText('Taller de tesis')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /semana siguiente/i }));
      expect(screen.queryByText('Taller de tesis')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Hoy' }));
      expect(screen.getByText('Taller de tesis')).toBeInTheDocument();
    });

    it('un bloque creado en otra semana queda en esa semana', async () => {
      const user = userEvent.setup();
      render(<PlannerView profileId={profileId} />);

      await user.click(screen.getByRole('button', { name: /semana siguiente/i }));
      await user.click(screen.getByRole('button', { name: /agregar bloque lunes/i }));
      await user.type(screen.getByLabelText(/título del bloque/i), 'Repaso futuro');
      await user.click(screen.getByRole('button', { name: /guardar bloque/i }));

      const siguiente = new Date();
      siguiente.setDate(siguiente.getDate() + 7);
      expect(StorageService.getPlanner(profileId)[0].weekKey).toBe(isoWeekKey(siguiente));
    });

    it('fuera de la semana en curso los hábitos no se pueden marcar', async () => {
      const user = userEvent.setup();
      StorageService.saveHabit({ id: 'h-1', profileId, name: 'Caminar', daysCompleted: [true, false, false, false, false, false, false] });
      render(<PlannerView profileId={profileId} />);

      await user.click(screen.getByRole('button', { name: /semana anterior/i }));

      const lunes = screen.getByRole('button', { name: 'Caminar: lunes' });
      expect(lunes).toBeDisabled();
      expect(lunes).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getByText(/los hábitos se marcan en la semana en curso/i)).toBeInTheDocument();
    });
  });

  describe('edición y borrado de bloques', () => {
    const seedBlock = () =>
      StorageService.savePlanner({
        id: 'blk-edit', profileId, period: 'semanal', timeSlot: 'mañana', title: 'Leer',
        priority: 'media', completed: false, dayOfWeek: 1, weekKey: isoWeekKey(new Date()),
      });

    it('edita un bloque existente sin crear otro', async () => {
      const user = userEvent.setup();
      seedBlock();
      render(<PlannerView profileId={profileId} />);

      await user.click(screen.getByRole('button', { name: 'Editar Leer' }));
      expect(screen.getByRole('heading', { name: /editar bloque de enfoque/i })).toBeInTheDocument();
      const titulo = screen.getByLabelText(/título del bloque/i);
      await user.clear(titulo);
      await user.type(titulo, 'Leer capítulo 4');
      await user.click(screen.getByRole('button', { name: /guardar bloque/i }));

      expect(StorageService.getPlanner(profileId)).toEqual([expect.objectContaining({ id: 'blk-edit', title: 'Leer capítulo 4' })]);
    });

    it('borrar un bloque pide confirmación', async () => {
      const user = userEvent.setup();
      seedBlock();
      simularConfirmacion(false);
      render(<PlannerView profileId={profileId} />);

      await user.click(screen.getByRole('button', { name: 'Eliminar Leer' }));

      expect(StorageService.getPlanner(profileId)).toHaveLength(1);
    });

    it('no muestra píldoras de área que no filtran ni son las del perfil', () => {
      render(<PlannerView profileId={profileId} />);
      expect(screen.queryByText('01. Estudios')).not.toBeInTheDocument();
    });
  });

  describe('Limpiar semana', () => {
    const seed = () =>
      StorageService.savePlanner({
        id: 'blk-1', profileId, period: 'semanal', timeSlot: 'mañana', title: 'Leer capítulo 3',
        priority: 'media', completed: false, dayOfWeek: 1,
      });

    it('borra los bloques de la semana tras confirmar', async () => {
      const user = userEvent.setup();
      seed();
      simularConfirmacion(true);
      render(<PlannerView profileId={profileId} />);

      await user.click(screen.getByRole('button', { name: /limpiar semana/i }));

      expect(StorageService.getPlanner(profileId)).toEqual([]);
      expect(screen.queryByText('Leer capítulo 3')).not.toBeInTheDocument();
    });

    it('no borra nada si se cancela la confirmación', async () => {
      const user = userEvent.setup();
      seed();
      simularConfirmacion(false);
      render(<PlannerView profileId={profileId} />);

      await user.click(screen.getByRole('button', { name: /limpiar semana/i }));

      expect(StorageService.getPlanner(profileId)).toHaveLength(1);
    });
  });

  describe('Sesión y aterrizaje en PlannerView', () => {
    it('aterriza en bloque semanal de otra semana y abre modal al saltar a bloque mensual', async () => {
      const user = userEvent.setup();
      const nextWeek = new Date();
      nextWeek.setDate(nextWeek.getDate() + 7);
      const nextWeekKey = isoWeekKey(nextWeek);

      StorageService.savePlanner({
        id: 'pb-next',
        profileId,
        period: 'semanal',
        timeSlot: 'mañana',
        title: 'Bloque semana siguiente',
        priority: 'baja',
        completed: false,
        dayOfWeek: 1,
        weekKey: nextWeekKey,
      });
      StorageService.savePlanner({
        id: 'pb-mensual',
        profileId,
        period: 'mensual',
        timeSlot: 'meta',
        title: 'Objetivo mensual',
        priority: 'alta',
        completed: false,
        weekKey: '2026-W01',
      });

      const Harness: React.FC = () => {
        const nav = useSessionNavigation();
        return (
          <div>
            <button
              type="button"
              onClick={() => nav?.setPendingJump({ targetView: 'planner', entityType: 'planner', entityId: 'pb-next' })}
            >
              Saltar semanal
            </button>
            <button
              type="button"
              onClick={() => nav?.setPendingJump({ targetView: 'planner', entityType: 'planner', entityId: 'pb-mensual' })}
            >
              Saltar mensual
            </button>
            <PlannerView profileId={profileId} />
          </div>
        );
      };

      render(
        <SessionNavProvider key={profileId}>
          <Harness />
        </SessionNavProvider>,
      );

      await user.click(screen.getByRole('button', { name: 'Saltar semanal' }));
      await waitFor(() => {
        const card = document.querySelector('[data-focus-id="planner:pb-next"]');
        expect(card).not.toBeNull();
        expect(document.activeElement).toBe(card);
      });

      await user.click(screen.getByRole('button', { name: 'Saltar mensual' }));
      expect(await screen.findByRole('heading', { name: /editar bloque de enfoque/i })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /guardar bloque/i }));
      expect(StorageService.getPlanner(profileId).find(b => b.id === 'pb-mensual')?.weekKey).toBe('2026-W01');
    });
  });
});

// WCAG 2.4.11: Chrome no desplaza un control que ya asoma, aunque quede bajo el desvanecido del borde.
describe('PlannerView: el foco de teclado no queda oculto en la grilla', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('trae a la vista el control al que se llega con Tab, y no con el ratón', async () => {
    const traer = vi.fn();
    Element.prototype.scrollIntoView = traer;
    const user = userEvent.setup();
    render(<PlannerView profileId="p-planner" />);
    const agregar = within(screen.getByRole('region', { name: 'Grilla semanal de bloques' })).getAllByRole('button')[0];

    await user.click(agregar);
    await user.keyboard('{Escape}');
    traer.mockClear();
    await user.tab();

    expect(traer).toHaveBeenLastCalledWith({ block: 'nearest', inline: 'nearest' });
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  });
});
