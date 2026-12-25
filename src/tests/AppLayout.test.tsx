import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { sileo } from 'sileo';
import { AppLayout } from '../components/AppLayout';
import { StorageService } from '../services/storage';
import { SessionNavProvider } from '../utils/SessionNavProvider';
import { useSessionNavigation } from '../utils/sessionNavigation';
import type { Profile, ViewType } from '../types';
import { simularConfirmacion } from './confirmacion';

const freeProfile: Profile = { id: 'p-1', name: 'Francisca', avatar: 'F', createdAt: '2026-10-09' };
const protectedProfile: Profile = { ...freeProfile, pinHash: 'a'.repeat(64), pinSalt: 'b'.repeat(32) };

const renderLayout = (
  profile: Profile = freeProfile,
  currentView: ViewType = 'dashboard',
  children: React.ReactNode = <div>Contenido Principal</div>,
) => {
  const onViewChange = vi.fn();
  const onLockProfile = vi.fn();
  render(
    <AppLayout profile={profile} currentView={currentView} onViewChange={onViewChange} onLockProfile={onLockProfile}>
      {children}
    </AppLayout>,
  );
  return { onViewChange, onLockProfile };
};

describe('AppLayout', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renderiza enlaces de navegacion y dispara cambio de vista', async () => {
    const user = userEvent.setup();
    const { onViewChange } = renderLayout();

    expect(screen.getByText('Espiralia')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Espiralia', level: 1 })).not.toBeInTheDocument();
    expect(screen.getByText('Francisca')).toBeInTheDocument();
    expect(screen.getByText('Contenido Principal')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /agenda/i }));
    expect(onViewChange).toHaveBeenCalledWith('agenda');
  });

  // Técnica: tabla de decisión (perfil con PIN / sin PIN → etiqueta e icono de sesión).
  it('ofrece "Cambiar perfil" en un perfil sin PIN y cierra sesión', async () => {
    const infoSpy = vi.spyOn(sileo, 'info');
    const user = userEvent.setup();
    const { onLockProfile } = renderLayout(freeProfile);

    const lockButtons = screen.getAllByRole('button', { name: /cambiar perfil/i });
    expect(lockButtons).toHaveLength(1);
    expect(screen.getByText('Acceso libre')).toBeInTheDocument();

    await user.click(lockButtons[0]);
    expect(infoSpy).toHaveBeenCalledWith({ title: 'Sesión cerrada' });
    expect(onLockProfile).toHaveBeenCalledTimes(1);
  });

  it('ofrece "Bloquear perfil" en un perfil protegido por PIN', () => {
    renderLayout(protectedProfile);

    expect(screen.getByRole('button', { name: /bloquear perfil/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /cambiar perfil/i })).not.toBeInTheDocument();
    expect(screen.getByText('Protegido por PIN')).toBeInTheDocument();
  });

  // Técnica: partición de equivalencia sobre las vistas (título con mayúsculas correctas).
  it.each([
    ['dashboard', 'Dashboard'],
    ['agenda', 'Agenda'],
    ['planner', 'Planner'],
    ['todo', 'To-Do'],
    ['notes', 'Notas'],
    ['folders', 'Carpetas'],
  ] as const)('la barra superior titula la vista %s como "%s"', (view, title) => {
    renderLayout(freeProfile, view);
    expect(within(screen.getByRole('banner')).getByText(title)).toBeInTheDocument();
  });

  // Con F8 completada, todas las features del rediseño Stitch están implementadas.
  it('expone todos los controles de navegación, búsqueda y acciones del layout', () => {
    renderLayout();
    const names = screen.getAllByRole('button').map(b => b.getAttribute('aria-label') ?? b.textContent?.trim());
    expect(names).toEqual([
      '+ Acción Rápida',
      'Dashboard',
      'Agenda',
      'Planner',
      'To-Do',
      'Notas',
      'Carpetas',
      'Integraciones',
      'Más',
      'Ajustes & PIN',
      'Bóveda Offline',
      'Buscar en Espiralia... Ctrl+K',
      '+ Nueva Nota',
      'Cambiar a tema oscuro',
      'Cambiar perfil (Francisca)',
    ]);
  });

  it('abre el modal de Búsqueda Global al hacer click en el disparador de la cabecera', async () => {
    const user = userEvent.setup();
    renderLayout();

    const searchBtn = screen.getByRole('button', { name: /buscar en espiralia/i });
    await user.click(searchBtn);

    expect(screen.getByRole('dialog', { name: /búsqueda global/i })).toBeInTheDocument();
  });

  it('abre el modal de Búsqueda Global al pulsar el atajo Ctrl+K', async () => {
    const user = userEvent.setup();
    renderLayout();

    await user.keyboard('{Control>}k{/Control}');

    expect(screen.getByRole('dialog', { name: /búsqueda global/i })).toBeInTheDocument();
  });

  it('abre el modal de Búsqueda Global al pulsar la tecla / cuando no se está en un campo editable', async () => {
    const user = userEvent.setup();
    renderLayout();

    await user.keyboard('/');

    expect(screen.getByRole('dialog', { name: /búsqueda global/i })).toBeInTheDocument();
  });

  it('no abre el modal de búsqueda al pulsar / dentro de un input editable', async () => {
    const user = userEvent.setup();
    renderLayout(freeProfile, 'dashboard', <input data-testid="test-input" />);

    const input = screen.getByTestId('test-input');
    await user.click(input);
    await user.type(input, '/');

    expect(screen.queryByRole('dialog', { name: /búsqueda global/i })).not.toBeInTheDocument();
  });

  it('restaura el foco en el disparador de búsqueda al cerrar el modal con Escape', async () => {
    const user = userEvent.setup();
    renderLayout();

    const searchBtn = screen.getByRole('button', { name: /buscar en espiralia/i });
    await user.click(searchBtn);
    expect(screen.getByRole('dialog', { name: /búsqueda global/i })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: /búsqueda global/i })).not.toBeInTheDocument();
    expect(searchBtn).toHaveFocus();
  });

  it('abre el modal de Bóveda Offline al hacer click en el botón del sidebar', async () => {
    const user = userEvent.setup();
    renderLayout();

    const vaultBtn = screen.getByRole('button', { name: /bóveda offline/i });
    await user.click(vaultBtn);

    expect(screen.getByRole('dialog', { name: /bóveda offline/i })).toBeInTheDocument();
  });

  it('abre el modal de Nueva Nota al hacer click en el boton de la cabecera', async () => {
    const user = userEvent.setup();
    renderLayout();

    const newNoteBtn = screen.getByRole('button', { name: /\+ nueva nota/i });
    await user.click(newNoteBtn);

    expect(screen.getByRole('dialog', { name: /nueva nota o reflexión/i })).toBeInTheDocument();
  });

  it('abre el modal de Accion Rapida al hacer click en el boton de la barra lateral', async () => {
    const user = userEvent.setup();
    renderLayout();

    const quickActionBtn = screen.getByRole('button', { name: /\+ acción rápida/i });
    await user.click(quickActionBtn);

    expect(screen.getByRole('dialog', { name: /acción rápida/i })).toBeInTheDocument();
  });

  it('abre el modal de Ajustes & PIN al hacer click en el boton del footer del sidebar', async () => {
    const user = userEvent.setup();
    renderLayout();

    const settingsBtn = screen.getByRole('button', { name: /ajustes & pin/i });
    await user.click(settingsBtn);

    expect(screen.getByRole('dialog', { name: /ajustes de perfil/i })).toBeInTheDocument();
  });

  it('al eliminar el perfil desde Ajustes se llama onLockProfile', async () => {
    const user = userEvent.setup();
    const { onLockProfile } = renderLayout();

    await user.click(screen.getByRole('button', { name: /ajustes & pin/i }));
    await user.type(screen.getByLabelText(/escribe el nombre del perfil/i), 'Francisca');
    await user.click(screen.getByRole('button', { name: /eliminar perfil y sus datos/i }));

    await waitFor(() => expect(onLockProfile).toHaveBeenCalledTimes(1));
  });

  // Revisión final (Minor 6 re-graduado): en móvil la tarjeta del sidebar se oculta; el perfil activo sigue identificable.
  it('identifica el perfil activo en el botón de sesión de la barra superior', () => {
    renderLayout(protectedProfile);
    const banner = screen.getByRole('banner');
    expect(within(banner).getByRole('button', { name: 'Bloquear perfil (Francisca)' })).toBeInTheDocument();
    expect(within(banner).getByText('F')).toBeInTheDocument();
  });

  it('proporciona enlace de salto de navegación (skip link) y landmarks accesibles', async () => {
    const user = userEvent.setup();
    renderLayout();

    const skipLink = screen.getByRole('link', { name: /saltar al contenido principal/i });
    const main = screen.getByRole('main');
    expect(skipLink).toHaveAttribute('href', './');
    expect(main).toHaveAttribute('id', 'main-content');

    await user.click(skipLink);
    expect(main).toHaveFocus();

    const nav = screen.getByRole('navigation', { name: /navegación principal/i });
    for (const name of [/dashboard/i, /agenda/i, /planner/i, /to-do/i]) {
      expect(within(nav).getByRole('button', { name })).toBeInTheDocument();
    }
    expect(within(nav).getByRole('button', { name: /dashboard/i })).toHaveAttribute('aria-current', 'page');
  });

  // Barra inferior móvil: 4 destinos fijos y un botón "Más" para el resto (los 7 no caben a 375px).
  describe('Botón Más de la barra móvil', () => {
    it('abre un menú con las secciones restantes, Ajustes y la Bóveda', async () => {
      const user = userEvent.setup();
      renderLayout();

      const more = screen.getByRole('button', { name: 'Más' });
      expect(more).toHaveAttribute('aria-haspopup', 'menu');
      expect(more).toHaveAttribute('aria-expanded', 'false');

      await user.click(more);

      expect(more).toHaveAttribute('aria-expanded', 'true');
      const menu = screen.getByRole('menu', { name: /más secciones/i });
      expect(within(menu).getAllByRole('menuitem').map(i => i.textContent)).toEqual(['Notas', 'Carpetas', 'Integraciones', 'Acción Rápida', 'Ajustes & PIN', 'Bóveda Offline']);
    });

    it('Escape cierra el menú', async () => {
      const user = userEvent.setup();
      renderLayout();

      await user.click(screen.getByRole('button', { name: 'Más' }));
      await user.keyboard('{Escape}');

      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    it('elegir un destino navega y cierra el menú', async () => {
      const user = userEvent.setup();
      const { onViewChange } = renderLayout();

      await user.click(screen.getByRole('button', { name: 'Más' }));
      await user.click(screen.getByRole('menuitem', { name: 'Carpetas' }));

      expect(onViewChange).toHaveBeenCalledWith('folders');
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    // En móvil la barra lateral no muestra su pie ni Acción Rápida: estos accesos solo existen aquí.
    it.each([
      ['Acción Rápida', /acción rápida/i],
      ['Ajustes & PIN', /ajustes/i],
      ['Bóveda Offline', /bóveda/i],
    ])('ofrece "%s", abre su diálogo y al cerrarlo devuelve el foco a "Más"', async (acceso, dialogo) => {
      const user = userEvent.setup();
      renderLayout();
      const more = screen.getByRole('button', { name: 'Más' });

      await user.click(more);
      expect(screen.getByRole('separator')).toBeInTheDocument();
      await user.click(screen.getByRole('menuitem', { name: acceso }));

      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      expect(screen.getByRole('dialog', { name: dialogo })).toBeInTheDocument();

      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(more).toHaveFocus();
    });

    it('permite abrir Acción Rápida solo con el teclado', async () => {
      const user = userEvent.setup();
      renderLayout();
      const more = screen.getByRole('button', { name: 'Más' });

      more.focus();
      await user.keyboard('{Enter}');
      const acceso = screen.getByRole('menuitem', { name: 'Acción Rápida' });
      const opciones = screen.getAllByRole('menuitem').length;
      for (let i = 0; i < opciones && document.activeElement !== acceso; i++) await user.tab();
      expect(acceso).toHaveFocus();
      await user.keyboard('{Enter}');

      expect(screen.getByRole('dialog', { name: /acción rápida/i })).toBeInTheDocument();
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(more).toHaveFocus();
    });
  });

  // La vista abierta lee el almacenamiento al montarse: sin remontarla, lo creado desde la barra no aparecía.
  describe('refresco tras crear desde la barra', () => {
    beforeEach(() => localStorage.clear());

    it('vuelve a montar la vista al crear una tarea con Acción Rápida', async () => {
      const user = userEvent.setup();
      const TareasGuardadas = () => <p>{StorageService.getTodos(freeProfile.id).length} tareas guardadas</p>;
      renderLayout(freeProfile, 'todo', <TareasGuardadas />);
      expect(screen.getByText('0 tareas guardadas')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /\+ acción rápida/i }));
      await user.type(screen.getByLabelText('Título de la tarea'), 'Comprar tinta');
      await user.click(screen.getByRole('button', { name: 'Crear Tarea' }));

      expect(screen.getByText('1 tareas guardadas')).toBeInTheDocument();
    });

    it('vuelve a montar la vista al guardar una nota desde la cabecera', async () => {
      const user = userEvent.setup();
      const NotasGuardadas = () => <p>{StorageService.getNotes(freeProfile.id).length} notas guardadas</p>;
      renderLayout(freeProfile, 'notes', <NotasGuardadas />);

      await user.click(screen.getByRole('button', { name: /\+ nueva nota/i }));
      await user.type(screen.getByLabelText('Título'), 'Idea suelta');
      await user.click(screen.getByRole('button', { name: 'Guardar Nota' }));

      expect(screen.getByText('1 notas guardadas')).toBeInTheDocument();
    });
  });

  // WCAG 2.4.2: cada vista da nombre a la pestaña; antes todas decían "Espiralia".
  it.each([
    ['dashboard', 'Dashboard · Espiralia'],
    ['todo', 'To-Do · Espiralia'],
    ['integrations', 'Integraciones · Espiralia'],
  ] as const)('titula la pestaña de la vista %s como "%s"', (view, title) => {
    renderLayout(freeProfile, view);
    expect(document.title).toBe(title);
  });

  it('renderiza la barra lateral editorial con monograma Es, boton de entrada y ficha Local DB', () => {
    renderLayout();

    expect(document.querySelector('img[src$="01-monograma-Es.svg"]')).not.toBeNull();
    expect(screen.getByText('Espiralia')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Espiralia', level: 1 })).not.toBeInTheDocument();
    expect(screen.getByText('Taller de Escritorio')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /\+ acción rápida/i })).toBeInTheDocument();
    expect(screen.getByText(/guardado en este navegador/i)).toBeInTheDocument();
    expect(screen.queryByText(/aes-256/i)).not.toBeInTheDocument();
  });

  it('refresca la vista abierta cuando Bóveda Offline restaura datos sobre el perfil actual', async () => {
    localStorage.clear();
    StorageService.saveProfile(freeProfile);
    const user = userEvent.setup();

    const ProbeView = () => {
      const [snapshot] = [StorageService.getNotes(freeProfile.id).length];
      return <div data-testid="notes-count">Notas montadas: {snapshot}</div>;
    };
    const MountCounter = () => {
      const [initial] = [StorageService.getTodos(freeProfile.id).map((t) => t.title).join(',') || 'vacio'];
      return <div>{initial}</div>;
    };

    const StatefulChild = () => {
      const [captured] = React.useState(() => StorageService.getNotes(freeProfile.id).map((n) => n.title).join(',') || 'sin-notas');
      return <div data-testid="captured-notes">{captured}</div>;
    };

    renderLayout(freeProfile, 'notes', (
      <>
        <ProbeView />
        <MountCounter />
        <StatefulChild />
      </>
    ));
    expect(screen.getByTestId('captured-notes')).toHaveTextContent('sin-notas');

    await user.click(screen.getByRole('button', { name: /bóveda offline/i }));
    await user.click(screen.getByRole('button', { name: /restaurar \/ importar/i }));

    const backup = {
      version: 1,
      createdAt: '2026-10-20T00:00:00.000Z',
      profile: freeProfile,
      events: [],
      planner: [],
      goals: [],
      todos: [],
      areas: [],
      notes: [{ id: 'n-restored', profileId: freeProfile.id, title: 'Nota Restaurada', content: 'ok', createdAt: '2026-10-20', updatedAt: '2026-10-20' }],
      folders: [],
      links: [],
    };
    const file = new File([JSON.stringify(backup)], 'backup.json', { type: 'application/json' });
    await user.upload(screen.getByLabelText(/seleccionar archivo de respaldo/i), file);
    simularConfirmacion(true);
    await user.click(await screen.findByRole('radio', { name: /sobrescribir datos/i }));
    await user.click(screen.getByRole('button', { name: /restaurar datos ahora/i }));

    await waitFor(() => expect(screen.getByTestId('captured-notes')).toHaveTextContent('Nota Restaurada'));
  });

  it('lee las carpetas solo al abrir Nueva Nota, no en cada re-render', async () => {
    const user = userEvent.setup();
    const getFoldersSpy = vi.spyOn(StorageService, 'getFolders').mockReturnValue([]);
    const { rerender } = render(
      <AppLayout profile={freeProfile} currentView="dashboard" onViewChange={vi.fn()} onLockProfile={vi.fn()}>
        <div>Contenido</div>
      </AppLayout>,
    );
    expect(getFoldersSpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /\+ nueva nota/i }));
    expect(getFoldersSpy).toHaveBeenCalledTimes(1);

    await user.type(screen.getByLabelText(/^título$/i), 'Borrador');
    rerender(
      <AppLayout profile={freeProfile} currentView="agenda" onViewChange={vi.fn()} onLockProfile={vi.fn()}>
        <div>Contenido</div>
      </AppLayout>,
    );
    expect(getFoldersSpy).toHaveBeenCalledTimes(1);
  });

  it('ignora Ctrl+K y / cuando otro modal está abierto, y restaura foco solo al cancelar búsqueda', async () => {
    const user = userEvent.setup();
    StorageService.saveTodo({
      id: 't-shell',
      profileId: freeProfile.id,
      title: 'Tarea buscable en shell',
      priority: 'media',
      status: 'pendiente',
      areaId: 'a-1',
      createdAt: '2026-10-15',
    });

    const onViewChange = vi.fn();
    const JumpObserver: React.FC = () => {
      const nav = useSessionNavigation();
      return <span data-testid="shell-jump">{nav?.pendingJump?.entityId ?? 'none'}</span>;
    };

    render(
      <SessionNavProvider key={freeProfile.id}>
        <AppLayout profile={freeProfile} currentView="todo" onViewChange={onViewChange} onLockProfile={vi.fn()}>
          <JumpObserver />
        </AppLayout>
      </SessionNavProvider>,
    );

    await user.click(screen.getByRole('button', { name: /\+ acción rápida/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Control>}k{/Control}');
    expect(screen.queryByRole('dialog', { name: /búsqueda global/i })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');

    const searchBtn = screen.getByRole('button', { name: /buscar en espiralia/i });
    await user.click(searchBtn);
    expect(screen.getByRole('dialog', { name: /búsqueda global/i })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(document.activeElement).toBe(searchBtn));

    await user.click(searchBtn);
    await user.type(screen.getByRole('searchbox'), 'buscable');
    await user.click(await screen.findByText('Tarea buscable en shell'));

    expect(onViewChange).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(searchBtn);
    expect(screen.getByTestId('shell-jump')).toHaveTextContent('t-shell');

    await user.click(screen.getByRole('button', { name: /^agenda$/i }));
    expect(onViewChange).toHaveBeenCalledWith('agenda');
    expect(screen.getByTestId('shell-jump')).toHaveTextContent('none');
  });

  // Técnica: tabla de decisión (destino del salto pendiente x vista que llega desde el historial).
  it.each([
    ['otra vista: lo limpia', 'todo', 'none'],
    ['la vista nueva: lo conserva', 'agenda', 't-hist'],
  ] as const)('atrás y adelante con un salto pendiente a %s', async (_caso, destino, esperado) => {
    const user = userEvent.setup();
    const Probe: React.FC = () => {
      const nav = useSessionNavigation();
      return (
        <div>
          <span data-testid="history-jump">{nav?.pendingJump?.entityId ?? 'none'}</span>
          <button
            type="button"
            onClick={() => nav?.setPendingJump({ targetView: destino, entityType: 'todo', entityId: 't-hist' })}
          >
            Fijar salto
          </button>
        </div>
      );
    };
    const layout = (view: ViewType) => (
      <SessionNavProvider>
        <AppLayout profile={freeProfile} currentView={view} onViewChange={vi.fn()} onLockProfile={vi.fn()}>
          <Probe />
        </AppLayout>
      </SessionNavProvider>
    );

    const { rerender } = render(layout('dashboard'));
    await user.click(screen.getByRole('button', { name: 'Fijar salto' }));
    // El historial cambia la vista por la ruta, sin pasar por la navegación del layout.
    rerender(layout('agenda'));

    expect(screen.getByTestId('history-jump')).toHaveTextContent(esperado);
  });
});

