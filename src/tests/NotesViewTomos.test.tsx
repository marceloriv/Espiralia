import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NotesView } from '../components/NotesView';
import { StorageService } from '../services/storage';

describe('NotesView - Tomos y Carpetas', () => {
  const profileId = 'p-tomos-test';

  beforeEach(() => {
    localStorage.clear();
  });

  it('un tomo vacío invita a escribir en vez de mostrar notas internas de desarrollo', async () => {
    const user = userEvent.setup();
    render(<NotesView profileId={profileId} />);

    for (const tomo of [/ideas & taller/i, /estudio & ensayos/i]) {
      await user.click(screen.getByRole('button', { name: tomo }));
      expect(screen.getAllByText(/este tomo aún no tiene notas/i).length).toBeGreaterThan(0);
      expect(screen.queryByText(/prototipado|objetivos de aprendizaje/i)).not.toBeInTheDocument();
    }
  });

  it('renderiza las 3 carpetas de Tomos y filtra notas sin pérdida de datos', async () => {
    const user = userEvent.setup();

    // Guardar 1 nota en Tomo 01 y 1 nota en Tomo 02
    StorageService.saveNote({
      id: 'note-t1',
      profileId,
      folderId: 'tomo-01',
      title: 'Nota de Diario Íntimo',
      content: 'Reflexión de autorregulación matutina.',
      isReflection: true,
      tags: ['terapia'],
      createdAt: '2026-10-17T10:00:00.000Z',
      updatedAt: '2026-10-17T10:00:00.000Z',
    });

    StorageService.saveNote({
      id: 'note-t2',
      profileId,
      folderId: 'tomo-02',
      title: 'Boceto de Taller y Prototipo',
      content: 'Lluvia de ideas para la interfaz de productividad.',
      isReflection: false,
      tags: ['ideas'],
      createdAt: '2026-10-17T11:00:00.000Z',
      updatedAt: '2026-10-17T11:00:00.000Z',
    });

    render(<NotesView profileId={profileId} />);

    // Por defecto inicia en Tomo 01
    expect(screen.getByText('Nota de Diario Íntimo')).toBeInTheDocument();
    expect(screen.queryByText('Boceto de Taller y Prototipo')).not.toBeInTheDocument();

    // Cambiar a Tomo 02: Ideas & Taller
    const tomo2Btn = screen.getByRole('button', { name: /ideas & taller/i });
    await user.click(tomo2Btn);

    // Debe mostrar la nota de Tomo 02 y ocultar la de Tomo 01
    expect(screen.getByText('Boceto de Taller y Prototipo')).toBeInTheDocument();
    expect(screen.queryByText('Nota de Diario Íntimo')).not.toBeInTheDocument();

    // Volver a Tomo 01
    const tomo1Btn = screen.getByRole('button', { name: /diario íntimo/i });
    await user.click(tomo1Btn);

    // Las notas de Tomo 01 reaparecen intactas
    expect(screen.getByText('Nota de Diario Íntimo')).toBeInTheDocument();
    expect(screen.queryByText('Boceto de Taller y Prototipo')).not.toBeInTheDocument();
  });

  it('asigna automáticamente el folderId del tomo activo al crear una nueva nota', async () => {
    const user = userEvent.setup();
    render(<NotesView profileId={profileId} />);

    // Cambiar al Tomo 03: Estudio & Ensayos
    const tomo3Btn = screen.getByRole('button', { name: /estudio & ensayos/i });
    await user.click(tomo3Btn);

    // Crear nueva nota
    const addBtn = screen.getByRole('button', { name: /^nueva nota$/i });
    await user.click(addBtn);

    const titleInput = screen.getByLabelText(/título/i);
    await user.type(titleInput, 'Prioridad en Rotondas y Frenado');

    const contentInput = screen.getByLabelText(/contenido/i);
    await user.type(contentInput, '§ 1. Distancias en calzada mojada.');

    const saveBtn = screen.getByRole('button', { name: /guardar nota/i });
    await user.click(saveBtn);

    // Verifica que aparece en la vista actual (Tomo 03)
    expect(screen.getByText('Prioridad en Rotondas y Frenado')).toBeInTheDocument();

    // Verificar en StorageService que tiene folderId 'tomo-03'
    const storedNotes = StorageService.getNotes(profileId);
    const conasetNote = storedNotes.find(n => n.title === 'Prioridad en Rotondas y Frenado');
    expect(conasetNote).toBeDefined();
    expect(conasetNote?.folderId).toBe('tomo-03');

    // Cambiar a Tomo 01: la nota de Conaset no debe estar visible allí
    const tomo1Btn = screen.getByRole('button', { name: /diario íntimo/i });
    await user.click(tomo1Btn);
    expect(screen.queryByText('Prioridad en Rotondas y Frenado')).not.toBeInTheDocument();
  });

  it('renderiza la estructura visual de carpetas planas modernas con solapa, hojas decorativas y badge de conteo', async () => {
    // Guardar 2 notas en Tomo 01, 1 en Tomo 02, 0 en Tomo 03
    StorageService.saveNote({
      id: 'n-1',
      profileId,
      folderId: 'tomo-01',
      title: 'Nota 1',
      content: 'Contenido 1',
      createdAt: '2026-10-17T10:00:00.000Z',
      updatedAt: '2026-10-17T10:00:00.000Z',
    });
    StorageService.saveNote({
      id: 'n-2',
      profileId,
      folderId: 'tomo-01',
      title: 'Nota 2',
      content: 'Contenido 2',
      createdAt: '2026-10-17T10:00:00.000Z',
      updatedAt: '2026-10-17T10:00:00.000Z',
    });
    StorageService.saveNote({
      id: 'n-3',
      profileId,
      folderId: 'tomo-02',
      title: 'Nota 3',
      content: 'Contenido 3',
      createdAt: '2026-10-17T10:00:00.000Z',
      updatedAt: '2026-10-17T10:00:00.000Z',
    });

    render(<NotesView profileId={profileId} />);

    // Verificar los 3 archivadores de tomos
    const tomo1Btn = screen.getByRole('button', { name: /diario íntimo/i });
    const tomo2Btn = screen.getByRole('button', { name: /ideas & taller/i });
    const tomo3Btn = screen.getByRole('button', { name: /estudio & ensayos/i });

    // Cada archivador debe reflejar el estado activo
    expect(tomo1Btn).toHaveAttribute('aria-current', 'page');
    expect(tomo2Btn).toHaveAttribute('aria-current', 'false');
    expect(tomo3Btn).toHaveAttribute('aria-current', 'false');

    // Las solapas llevan solo etiqueta y contador: sin porta-etiquetas con remaches ni ojal metálico
    expect(screen.queryAllByTestId('binder-label-frame')).toHaveLength(0);
    expect(screen.queryAllByTestId('binder-finger-ring')).toHaveLength(0);

    // Contadores de notas en cada archivador (2, 1, 0)
    expect(screen.getByTestId('count-tomo-01')).toHaveTextContent('2');
    expect(screen.getByTestId('count-tomo-02')).toHaveTextContent('1');
    expect(screen.getByTestId('count-tomo-03')).toHaveTextContent('0');
  });

  // folderId guarda el tomo ('tomo-0X') o una carpeta real: elegir una carpeta desde Notas sacaba la nota de su tomo.
  it('al editar una nota de un tomo no ofrece moverla a una carpeta', async () => {
    const user = userEvent.setup();
    StorageService.saveFolder({ id: 'f-real', profileId, name: 'Apuntes reales', createdAt: '2026-11-01' });
    StorageService.saveNote({ id: 'n-tomo', profileId, folderId: 'tomo-01', title: 'Entrada del diario', content: 'Hoy', createdAt: '2026-11-01', updatedAt: '2026-11-01' });
    render(<NotesView profileId={profileId} />);

    await user.click(screen.getByRole('button', { name: /editar nota entrada del diario/i }));

    expect(screen.queryByRole('option', { name: 'Apuntes reales' })).not.toBeInTheDocument();
  });

  it('muestra contadores de pestañas acotados al tomo activo y permite desasignar carpeta a Sin carpeta', async () => {
    const user = userEvent.setup();
    StorageService.saveFolder({ id: 'f-real', profileId, name: 'Carpeta Curso', createdAt: '2026-11-01' });
    StorageService.saveNote({
      id: 'n-t1-carpeta',
      profileId,
      folderId: 'f-real',
      title: 'Nota con carpeta',
      content: 'Texto 1',
      isReflection: true,
      createdAt: '2026-11-01',
      updatedAt: '2026-11-01',
    });
    StorageService.saveNote({
      id: 'n-t2',
      profileId,
      folderId: 'tomo-02',
      title: 'Idea en Tomo 2',
      content: 'Texto 2',
      isReflection: false,
      createdAt: '2026-11-01',
      updatedAt: '2026-11-01',
    });

    render(<NotesView profileId={profileId} />);

    // En Tomo 01 solo hay 1 nota (reflexión), no las 2 del perfil completo
    expect(screen.getByRole('button', { name: /todas \(1\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /reflexiones & diario \(1\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /notas rápidas \(0\)/i })).toBeInTheDocument();

    // Editar nota con carpeta real y pasarla a "Sin carpeta"
    await user.click(screen.getByRole('button', { name: /editar nota nota con carpeta/i }));
    await user.selectOptions(screen.getByLabelText(/carpeta temática/i), '');
    await user.click(screen.getByRole('button', { name: /guardar cambios|guardar nota/i }));

    expect(StorageService.getNotes(profileId).find(n => n.id === 'n-t1-carpeta')?.folderId).toBeUndefined();
  });
});

