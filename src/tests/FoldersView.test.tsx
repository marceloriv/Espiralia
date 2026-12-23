/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FoldersView } from '../components/FoldersView';
import { StorageService } from '../services/storage';
import { SessionNavProvider } from '../utils/SessionNavProvider';
import { useSessionNavigation } from '../utils/sessionNavigation';
import { simularConfirmacion } from './confirmacion';

const crearCarpeta = (profileId: string, id: string, name: string) =>
  StorageService.saveFolder({ id, profileId, name, createdAt: new Date().toISOString() });

describe('FoldersView', () => {
  const profileId = 'p-folders-view';

  beforeEach(() => {
    localStorage.clear();
  });

  it('permite crear una carpeta temática y registrar un vínculo web válido', async () => {
    const user = userEvent.setup();
    render(<FoldersView profileId={profileId} />);

    expect(screen.getByRole('heading', { level: 2, name: /carpetas & vínculos/i })).toBeInTheDocument();

    const addFolderBtn = screen.getByRole('button', { name: /\+ nueva carpeta/i });
    await user.click(addFolderBtn);

    const folderNameInput = screen.getByLabelText(/nombre de la carpeta/i);
    await user.type(folderNameInput, 'Conducción Clase B');

    const saveFolderBtn = screen.getByRole('button', { name: /guardar carpeta/i });
    await user.click(saveFolderBtn);

    expect(screen.getAllByText('Conducción Clase B')[0]).toBeInTheDocument();

    // Agregar vínculo dentro de la carpeta
    const addLinkBtn = screen.getByRole('button', { name: /\+ agregar vínculo/i });
    await user.click(addLinkBtn);

    const titleInput = screen.getByLabelText(/título del enlace/i);
    await user.type(titleInput, 'Test de Señales');

    const urlInput = screen.getByLabelText(/dirección url/i);
    await user.type(urlInput, 'https://conaset.cl');

    const saveLinkBtn = screen.getByRole('button', { name: /guardar vínculo/i });
    await user.click(saveLinkBtn);

    expect(screen.getAllByText('Test de Señales')[0]).toBeInTheDocument();
    const anchor = screen.getByRole('link', { name: /abrir test de señales/i });
    expect(anchor).toHaveAttribute('href', 'https://conaset.cl');
    expect(anchor).toHaveAttribute('target', '_blank');
    expect(anchor).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('renderiza el fichero archival con solapas escalonadas y tabla de fichas viva', () => {
    crearCarpeta('p-test', 'f-1', 'Proyectos');
    render(<FoldersView profileId="p-test" />);

    expect(screen.getByRole('heading', { level: 1, name: /explorador de carpetas & vínculos/i })).toBeInTheDocument();
    expect(screen.getByText(/fichas & manuscritos en esta carpeta/i)).toBeInTheDocument();
    expect(screen.getByText(/captura veloz de enlace/i)).toBeInTheDocument();
    expect(screen.getByText(/almacenamiento local \(localstorage\)/i)).toBeInTheDocument();
  });

  it('pone la carpeta abierta, la captura y las tarjetas de enlace en Papel rosa, sin ornamentos ni relleno de ejemplo', async () => {
    crearCarpeta('p-test', 'f-1', 'Proyectos');
    StorageService.saveLink({
      id: 'lnk-papel',
      profileId: 'p-test',
      title: 'Referencia',
      url: 'https://example.com',
      folderId: 'f-1',
      createdAt: new Date().toISOString(),
    });
    const { container } = render(<FoldersView profileId="p-test" />);

    expect(container.querySelectorAll('[data-tinte="rosa"]').length).toBeGreaterThanOrEqual(3);
    for (const ornamento of ['brassProngFastener', 'manilaCreaseLine', 'watermarkNum', 'hankoSeal', 'washiTape', 'pushpinBadge', 'washiCardStrip']) {
      expect(container.querySelector(`[class*="${ornamento}"]`), ornamento).toBeNull();
    }
    for (const texto of [/estante 04-a/i, /solapa científica/i, /hoja 1 de 2/i, /carpeta manila/i, /modif\. 12 mar/i, /descargar fichero zip/i, /oficiales \(0\)/i, /versión 2\.4\.0/i, /metadatos automáticos/i]) {
      expect(screen.queryByText(texto), String(texto)).not.toBeInTheDocument();
    }
  });

  it('renderiza las carpetas del fichero con estructura de carpeta plana moderna (solapa trasera, hojas y bolsillo frontal)', () => {
    crearCarpeta('p-test-flat', 'f-1', 'Proyectos');
    crearCarpeta('p-test-flat', 'f-2', 'Personal');
    render(<FoldersView profileId="p-test-flat" />);

    const sheets = screen.getAllByTestId('folder-flat-sheets');
    expect(sheets).toHaveLength(2);

    const activeTab = screen.getByRole('tab', { name: /proyectos/i });
    expect(activeTab).toHaveAttribute('aria-selected', 'true');
    expect(activeTab.querySelector('[data-front-flap="true"]')).toBeInTheDocument();
  });

  // R-25: el blanco fijo quedaba en 2.1:1 sobre el ámbar; el color de cada solapa decide la tinta.
  it('escribe el título de cada solapa en negro o blanco según el color de la carpeta', () => {
    StorageService.saveFolder({ id: 'f-ambar', profileId: 'p-tinta', name: 'Ámbar', color: '#e8a55a', createdAt: '2026-11-04' });
    StorageService.saveFolder({ id: 'f-magenta', profileId: 'p-tinta', name: 'Magenta', color: '#8e1ea2', createdAt: '2026-11-04' });
    render(<FoldersView profileId="p-tinta" />);

    expect(screen.getByRole('tab', { name: /ámbar/i }).style.color).toBe('rgb(0, 0, 0)');
    expect(screen.getByRole('tab', { name: /magenta/i }).style.color).toBe('rgb(255, 255, 255)');
  });

  describe('Tabla de Fichas & Manuscritos Viva', () => {
    it('lista notas y enlaces reales de la carpeta activa y elimina mock de conaset', async () => {
      const { StorageService } = await import('../services/storage');
      const { within } = await import('@testing-library/react');
      const user = userEvent.setup();

      const folderId = 'folder-investigacion';
      StorageService.saveFolder({
        id: folderId,
        profileId,
        name: 'Investigación & Ensayos',
        color: '#8b5cf6',
        createdAt: '2026-10-17',
      });

      StorageService.saveNote({
        id: 'note-inv-1',
        profileId,
        folderId,
        title: 'Borrador Ensayo Fenomenología',
        content: 'Exploración de la percepción y el espacio vivido.',
        tags: ['filosofía'],
        createdAt: '2026-10-17',
        updatedAt: '2026-10-17',
      });

      StorageService.saveLink({
        id: 'link-inv-1',
        profileId,
        folderId,
        title: 'Stanford Encyclopedia of Philosophy',
        url: 'https://plato.stanford.edu',
        createdAt: '2026-10-17',
      });

      render(<FoldersView profileId={profileId} />);

      const table = screen.getByRole('table');
      expect(within(table).getByText('Borrador Ensayo Fenomenología')).toBeInTheDocument();
      expect(within(table).getByText('Stanford Encyclopedia of Philosophy')).toBeInTheDocument();
      expect(screen.queryByText(/Libro del Nuevo Conductor Clase B 2025\.pdf/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Resumen Mnemotécnico: Velocidades/i)).not.toBeInTheDocument();

      // Abrir NoteModal al pulsar Ver Ficha de la nota
      const viewNoteBtn = screen.getByRole('button', { name: /ver ficha borrador ensayo fenomenología/i });
      await user.click(viewNoteBtn);

      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Borrador Ensayo Fenomenología')).toBeInTheDocument();
    });

    it('muestra estado vacío amable cuando la carpeta no tiene elementos', async () => {
      const { StorageService } = await import('../services/storage');
      const folderId = 'folder-vacia';
      StorageService.saveFolder({
        id: folderId,
        profileId,
        name: 'Carpeta Vacía',
        color: '#f59e0b',
        createdAt: '2026-10-17',
      });

      render(<FoldersView profileId={profileId} />);

      expect(await screen.findByText(/esta carpeta no contiene notas, enlaces ni pdf todavía/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /\+ subir pdf$/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /\+ nueva nota/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /\+ nuevo enlace/i })).toBeInTheDocument();
    });
  });

  describe('Marcadores Destacados Vivos', () => {
    it('muestra enlaces reales de storage en la cuadrícula de marcadores y elimina mock conaset/demre', async () => {
      const { StorageService } = await import('../services/storage');
      StorageService.saveLink({
        id: 'link-real-1',
        profileId,
        title: 'Documentación Oficial MDN Web',
        url: 'https://developer.mozilla.org',
        description: 'Referencia viva de APIs web, JavaScript y estándares abiertos.',
        createdAt: '2026-10-17',
      });

      render(<FoldersView profileId={profileId} />);

      expect(screen.getByText('Documentación Oficial MDN Web')).toBeInTheDocument();
      expect(screen.getByText(/developer\.mozilla\.org/i)).toBeInTheDocument();
      expect(screen.queryByText(/Simulador Oficial de Examen Teórico CONASET/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Portal DEMRE • Modelo de Pruebas & Claves PAES/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Guías de Meditación Somática & Audio-anclaje/i)).not.toBeInTheDocument();
    });

    it('muestra estado vacío y botón para guardar enlace cuando no hay marcadores', () => {
      render(<FoldersView profileId={profileId} />);

      expect(screen.getByText(/sin marcadores guardados todavía/i)).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: /\+ guardar enlace/i }).length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('Sin carpetas', () => {
    it('muestra un estado vacío en vez de carpetas inventadas', () => {
      render(<FoldersView profileId="p-sin-carpetas" />);

      expect(screen.getByText(/aún no tienes carpetas/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /crear mi primera carpeta/i })).toBeInTheDocument();
      expect(screen.queryByRole('tab')).toBeNull();
      expect(screen.queryByText(/proyectos & estudio|personal & bienestar|archivo & referencias|finanzas & administración/i)).toBeNull();
    });

    it('la captura veloz guarda el enlace sin carpeta y sin id inventado', async () => {
      const user = userEvent.setup();
      render(<FoldersView profileId="p-sin-carpetas" />);

      await user.type(screen.getByLabelText(/url para captura veloz/i), 'https://ejemplo.cl/guia');
      await user.click(screen.getByRole('button', { name: /archivar/i }));

      const guardado = StorageService.getLinks('p-sin-carpetas');
      expect(guardado).toHaveLength(1);
      expect(guardado[0].folderId).toBeUndefined();
      expect(JSON.stringify(guardado)).not.toContain('curated');
    });

    it('el botón del estado vacío abre el modal para crear la primera carpeta', async () => {
      const user = userEvent.setup();
      render(<FoldersView profileId="p-sin-carpetas" />);

      await user.click(screen.getByRole('button', { name: /crear mi primera carpeta/i }));
      expect(screen.getByLabelText(/nombre de la carpeta/i)).toBeInTheDocument();
    });
  });
  // En Carpetas una nota se creaba y editaba, pero solo se podía borrar desde Notas.
  it('borra una nota desde la tabla de su carpeta tras confirmar', async () => {
    const user = userEvent.setup();
    simularConfirmacion(true);
    StorageService.saveFolder({ id: 'f-notas', profileId: 'p-borrar-nota', name: 'Apuntes', createdAt: '2026-11-01' });
    StorageService.saveNote({ id: 'n-1', profileId: 'p-borrar-nota', folderId: 'f-notas', title: 'Resumen', content: 'x', createdAt: '2026-11-01', updatedAt: '2026-11-01' });
    render(<FoldersView profileId="p-borrar-nota" />);

    await user.click(screen.getByRole('button', { name: 'Eliminar nota Resumen' }));

    expect(StorageService.getNotes('p-borrar-nota')).toHaveLength(0);
    vi.restoreAllMocks();
  });

  it('el respaldo de Carpetas es la copia completa que restaura la Bóveda', () => {
    render(<FoldersView profileId="p-test" />);
    expect(screen.getByRole('button', { name: /descargar copia completa/i })).toBeInTheDocument();
    expect(screen.queryByText(/hacer respaldo \.json/i)).not.toBeInTheDocument();
  });

  it('normaliza mayúsculas, espacios y dominios que empiezan con http en captura veloz y rechaza esquemas peligrosos', async () => {
    const user = userEvent.setup();
    render(<FoldersView profileId="p-url-quick" />);
    const input = screen.getByLabelText(/url para captura veloz/i);
    const submit = screen.getByRole('button', { name: /archivar/i });

    await user.type(input, '  HTTP://Ejemplo.cl/Guia/  ');
    await user.click(submit);

    await user.type(input, 'httpbin.org/get');
    await user.click(submit);

    await user.type(input, 'javascript:alert(1)');
    await user.click(submit);

    const saved = StorageService.getLinks('p-url-quick');
    expect(saved.map((l) => l.url)).toEqual(['HTTP://Ejemplo.cl/Guia/', 'https://httpbin.org/get']);
    expect(saved[0].title).toBe('Ejemplo.cl/Guia');
  });

  it('espera a IndexedDB y aterriza en vínculo de carpeta o huérfano con tabIndex -1', async () => {
    const user = userEvent.setup();
    const p = 'p-folders-jump';
    StorageService.saveFolder({ id: 'f-1', profileId: p, name: 'Carpeta Uno', color: '#5db8a6', createdAt: '2026-10-15' });
    StorageService.saveFolder({ id: 'f-2', profileId: p, name: 'Carpeta Dos', color: '#e8a55a', createdAt: '2026-10-15' });
    StorageService.saveLink({ id: 'l-f2', profileId: p, folderId: 'f-2', title: 'Doc Carpeta Dos', url: 'https://dos.cl', createdAt: '2026-10-15' });
    StorageService.saveLink({ id: 'l-orphan', profileId: p, title: 'Marcador Huérfano', url: 'https://orphan.cl', createdAt: '2026-10-15' });

    const Harness: React.FC = () => {
      const nav = useSessionNavigation();
      return (
        <div>
          <button
            type="button"
            onClick={() => nav?.setPendingJump({ targetView: 'folders', entityType: 'link', entityId: 'l-f2' })}
          >
            Saltar a carpeta dos
          </button>
          <button
            type="button"
            onClick={() => nav?.setPendingJump({ targetView: 'folders', entityType: 'link', entityId: 'l-orphan' })}
          >
            Saltar a huérfano
          </button>
          <FoldersView profileId={p} />
        </div>
      );
    };

    render(
      <SessionNavProvider key={p}>
        <Harness />
      </SessionNavProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Saltar a carpeta dos' }));
    await waitFor(() => {
      const row = document.querySelector('tr[data-focus-id="link:l-f2"]');
      expect(row).not.toBeNull();
      expect(document.activeElement).toBe(row);
    });

    await user.click(screen.getByRole('button', { name: 'Saltar a huérfano' }));
    await waitFor(() => {
      const card = document.querySelector('article[data-focus-id="link:l-orphan"]');
      expect(card).not.toBeNull();
      expect(card).toHaveAttribute('tabindex', '-1');
      expect(document.activeElement).toBe(card);
    });
  });
});

// Técnica: estructura y CSS leído como texto, porque jsdom no calcula el diseño.
describe('fila de la tabla de fichas', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('la celda del código sigue siendo table-cell para que el resaltado llene la fila', () => {
    crearCarpeta('p-celda', 'f-celda', 'Proyectos');
    StorageService.saveLink({
      id: 'link-celda',
      profileId: 'p-celda',
      folderId: 'f-celda',
      title: 'Enlace',
      url: 'https://ejemplo.cl',
      createdAt: '2026-10-17',
    });
    render(<FoldersView profileId="p-celda" />);

    const celda = screen.getByRole('table').querySelector('tbody td');
    const fila = celda?.firstElementChild;
    expect(fila).toHaveClass(/docCodeBox/);
    expect(fila?.childElementCount).toBe(1);
    expect(fila).toHaveTextContent(/\S/);
    const css = readFileSync('src/components/FoldersView.module.css', 'utf8');
    expect(css.match(/^\.docCode\s*\{[^}]*\}/m)?.[0]).not.toMatch(/display:/);
    expect(css).toMatch(/^\.docCodeBox\s*\{[^}]*display:\s*inline-flex/m);
  });
});
