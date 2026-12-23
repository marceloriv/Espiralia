import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NotesView } from '../components/NotesView';
import { StorageService } from '../services/storage';
import { SessionNavProvider } from '../utils/SessionNavProvider';
import { useSessionNavigation } from '../utils/sessionNavigation';

describe('NotesView', () => {
  const profileId = 'p-notes-view';

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  });

  it('renderiza el diario de autoobservacion con pliego verjurado y energia basal', () => {
    render(<NotesView profileId={profileId} />);

    expect(screen.getByRole('heading', { level: 1, name: /diario de autoobservación & desahogo/i })).toBeInTheDocument();
    expect(screen.getByText(/tu primera entrada/i)).toBeInTheDocument();
    expect(screen.queryByText(/avance conaset/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/vaciado rápido/i)).not.toBeInTheDocument();
  });

  it('pone la nota abierta en un Pliego y no conserva ornamentos ni relleno de ejemplo', () => {
    const { container } = render(<NotesView profileId={profileId} />);

    const pliego = container.querySelector('[class*="folioContainer"]');
    expect(pliego?.querySelector('svg')).not.toBeNull();
    for (const ornamento of ['bookbindingGutter', 'bujoBrassClip', 'binderMechanism', 'binderPunchMargin', 'washiTape', 'hankoSeal']) {
      expect(container.querySelector(`[class*="${ornamento}"]`), ornamento).toBeNull();
    }
    expect(screen.queryByText(/pregunta ancla de la semana/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/¿qué fluyó bien hoy\?/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/modo estilográfica/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/historial de versiones/i)).not.toBeInTheDocument();
  });

  it('renderiza la vista y permite crear una nueva reflexión terapéutica', async () => {
    const user = userEvent.setup();
    render(<NotesView profileId={profileId} />);

    expect(screen.getByRole('heading', { level: 2, name: /notas & reflexiones/i })).toBeInTheDocument();

    const addBtn = screen.getByRole('button', { name: /^nueva nota$/i });
    await user.click(addBtn);

    const titleInput = screen.getByLabelText(/título/i);
    await user.type(titleInput, 'Reflexión Semanal');

    const contentInput = screen.getByLabelText(/contenido/i);
    await user.type(contentInput, 'Hoy logré identificar patrones de ansiedad y aplicar técnicas de respiración.');

    const isReflectionCheckbox = screen.getByLabelText(/marcar como reflexión de diario/i);
    await user.click(isReflectionCheckbox);

    const saveBtn = screen.getByRole('button', { name: /guardar nota/i });
    await user.click(saveBtn);

    expect(screen.getByText('Reflexión Semanal')).toBeInTheDocument();
    expect(screen.getByText(/patrones de ansiedad/i)).toBeInTheDocument();
  });

  it('permite alternar entre pestañas y filtrar notas', async () => {
    const user = userEvent.setup();
    StorageService.saveNote({
      id: 'n-1',
      profileId,
      title: 'Nota rápida de compras',
      content: 'Comprar lápices y libreta',
      isReflection: false,
      createdAt: '2026-10-14',
      updatedAt: '2026-10-14',
    });
    StorageService.saveNote({
      id: 'n-2',
      profileId,
      title: 'Reflexión profunda',
      content: 'Metacognición sobre el estudio',
      isReflection: true,
      createdAt: '2026-10-14',
      updatedAt: '2026-10-14',
    });

    render(<NotesView profileId={profileId} />);

    expect(screen.getByText('Nota rápida de compras')).toBeInTheDocument();
    expect(screen.getByText('Reflexión profunda')).toBeInTheDocument();

    const reflectionsTab = screen.getByRole('button', { name: /reflexiones & diario/i });
    await user.click(reflectionsTab);

    expect(screen.queryByText('Nota rápida de compras')).not.toBeInTheDocument();
    expect(screen.getByText('Reflexión profunda')).toBeInTheDocument();
  });

  it('flujo integral de usuario: crea nota con secciones bujo y callout, verifica BujoCard con cinta, hidrata el pliego superior y filtra por pestaña', async () => {
    const user = userEvent.setup();

    // Pre-poblamos una nota rápida no-reflexión para verificar el aislamiento y filtrado por pestañas
    StorageService.saveNote({
      id: 'note-compras',
      profileId,
      title: 'Lista de Ferretería',
      content: 'Tornillos y lija fina',
      isReflection: false,
      tags: ['taller'],
      createdAt: '2026-10-17T08:00:00.000Z',
      updatedAt: '2026-10-17T08:00:00.000Z',
    });

    render(<NotesView profileId={profileId} />);

    // 1. Crear una nueva nota con secciones § 1. y caja [caja: Examen | 100% | Excelente]
    const addBtn = screen.getByRole('button', { name: /^nueva nota$/i });
    await user.click(addBtn);

    const titleInput = screen.getByLabelText(/título/i);
    await user.type(titleInput, 'Evaluación Conaset B');

    const contentInput = screen.getByLabelText(/contenido/i);
    await user.type(
      contentInput,
      '§ 1. Preparación Teórica\nRevisar distancias de frenado y rotondas.\n\n[[caja: Examen | 100% | Excelente]'
    );

    const reflectionCheckbox = screen.getByLabelText(/marcar como reflexión de diario/i);
    await user.click(reflectionCheckbox);

    const tagsInput = screen.getByLabelText(/etiquetas/i);
    await user.type(tagsInput, 'conaset, estudio');

    const saveBtn = screen.getByRole('button', { name: /guardar nota/i });
    await user.click(saveBtn);

    // 2. Verificar que aparece en la grilla con BujoCard (cinta marcapáginas, §)
    const cardTitle = screen.getByRole('heading', { level: 3, name: /evaluación conaset b/i });
    expect(cardTitle).toBeInTheDocument();

    const bujoRibbons = screen.getAllByTestId('bujo-ribbon');
    expect(bujoRibbons.length).toBeGreaterThanOrEqual(1);

    // La tarjeta BujoCard muestra el preview formateado del callout y la sección
    expect(screen.getByText(/Examen:\s*Excelente/i)).toBeInTheDocument();
    expect(screen.getByText(/Reflexión/i)).toBeInTheDocument();

    // 3. Seleccionar la tarjeta y verificar que el pliego superior se hidrata con la caja y secciones
    await user.click(cardTitle);

    // Pliego superior hidratado
    expect(screen.getByText('Pliego Activo de Trabajo')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /preparación teórica/i })).toBeInTheDocument();
    expect(screen.getByText('§ 1.')).toBeInTheDocument();
    expect(screen.getByText('Examen')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(screen.getByText('Excelente')).toBeInTheDocument();
    expect(screen.getByText(/palabras escritas/i)).toBeInTheDocument();

    // Cinta marcapáginas del pliego superior refleja el color de estudio (#047857)
    const pliegoRibbon = screen.getByTestId('pliego-ribbon');
    expect(pliegoRibbon).toHaveStyle({ backgroundColor: '#047857' });

    // 4. Filtrar por reflexiones y verificar que solo permanecen las reflexiones
    expect(screen.getByText('Lista de Ferretería')).toBeInTheDocument();

    const reflectionsTab = screen.getByRole('button', { name: /reflexiones & diario/i });
    await user.click(reflectionsTab);

    expect(screen.queryByText('Lista de Ferretería')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: /evaluación conaset b/i })).toBeInTheDocument();
  });

  it('guarda la energía del día con los mismos valores que To-Do y Planner y la recuerda al recargar', async () => {
    const user = userEvent.setup();
    const hoy = new Date();
    const hoyStr = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
    const { unmount } = render(<NotesView profileId={profileId} />);

    await user.click(screen.getByRole('button', { name: /^baja$/i }));
    expect(StorageService.getTodayMood(profileId, hoyStr)).toBe('☁️');
    unmount();

    render(<NotesView profileId={profileId} />);
    expect(screen.getByRole('button', { name: /^baja$/i })).toHaveAttribute('aria-pressed', 'true');
  });

  it('sincroniza la energía basal al cambiar de día tras medianoche', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 26, 23, 55));
    StorageService.setTodayMood(profileId, '2026-10-26', '☀️');

    render(<NotesView profileId={profileId} />);
    expect(screen.getByRole('button', { name: /^plena$/i })).toHaveAttribute('aria-pressed', 'true');

    vi.setSystemTime(new Date(2026, 9, 27, 8, 0));
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(screen.getByRole('button', { name: /^plena$/i })).toHaveAttribute('aria-pressed', 'false');
  });

  it('aterriza en nota de otro tomo, sale de edición de pliego y sincroniza borradores', async () => {
    const user = userEvent.setup();
    StorageService.saveNote({
      id: 'n-t2',
      profileId,
      title: 'Idea de Arquitectura',
      content: 'Contenido en tomo 2',
      isReflection: false,
      folderId: 'tomo-02',
      tags: [],
      createdAt: '2026-10-15',
      updatedAt: '2026-10-15',
    });

    const Harness: React.FC = () => {
      const nav = useSessionNavigation();
      return (
        <div>
          <button
            type="button"
            onClick={() => nav?.setPendingJump({ targetView: 'notes', entityType: 'note', entityId: 'n-t2' })}
          >
            Saltar a nota
          </button>
          <NotesView profileId={profileId} />
        </div>
      );
    };

    render(
      <SessionNavProvider key={profileId}>
        <Harness />
      </SessionNavProvider>,
    );

    await user.click(screen.getByRole('button', { name: /editar pliego/i }));
    await user.click(screen.getByRole('button', { name: 'Saltar a nota' }));

    await waitFor(() => {
      const card = document.querySelector('[data-focus-id="note:n-t2"]');
      expect(card).not.toBeNull();
      expect(document.activeElement).toBe(card);
    });
    expect(screen.getByRole('button', { name: /editar pliego/i })).toBeInTheDocument();
  });
});
