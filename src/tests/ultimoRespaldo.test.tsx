import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { sileo } from 'sileo';
import { VaultModal } from '../components/vault/VaultModal';
import { IntegrationsView } from '../components/IntegrationsView';
import { ProfileGateView } from '../components/ProfileGateView';
import { FoldersView } from '../components/FoldersView';
import { StorageService } from '../services/storage';
import { VaultService } from '../services/vaultService';
import { createNewProfile } from '../services/profileOperations';
import type { Profile } from '../types';

const perfil: Profile = { id: 'p-resp', name: 'Francisca', avatar: 'F', createdAt: '2026-10-09' };
const SIN_RESPALDO = 'Aún no has descargado un respaldo de este perfil en este navegador.';
const RIESGO = 'Si borras los datos del navegador, se pierde todo lo que no esté en un respaldo.';
const fecha = () => StorageService.getLastBackup(perfil.id);

const persist = vi.fn<() => Promise<boolean>>();
let descargaFalla = false;

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  descargaFalla = false;
  persist.mockReset().mockResolvedValue(false);
  Object.defineProperty(navigator, 'storage', { value: { persist }, configurable: true });
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
    if (descargaFalla) throw new Error('sin permiso');
    return 'blob:respaldo';
  });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  StorageService.saveProfile(perfil);
});

afterEach(() => {
  Reflect.deleteProperty(navigator, 'storage');
});

describe('StorageService: último respaldo', () => {
  it('se borra con el perfil y no viaja en el respaldo ni cambia al restaurar', () => {
    StorageService.setLastBackup(perfil.id, '2026-12-01T10:00:00.000Z');
    const respaldo = VaultService.exportProfile(perfil.id);
    expect(JSON.stringify(respaldo)).not.toContain('2026-12-01T10');

    VaultService.restoreProfile(respaldo, 'overwrite', perfil.id);
    expect(fecha()).toBe('2026-12-01T10:00:00.000Z');
    const { profile } = VaultService.restoreProfile(respaldo, 'new_profile');
    expect(StorageService.getLastBackup(profile.id)).toBeNull();

    StorageService.deleteProfile(perfil.id);
    expect(fecha()).toBeNull();
  });

  it('ignora un valor que no es una fecha', () => {
    localStorage.setItem(`espiralia_${perfil.id}_last_backup`, 'ayer');
    expect(fecha()).toBeNull();
  });
});

// Técnica: tabla de decisión (cada punto de descarga × la descarga funciona o falla).
describe('la fecha se guarda tras cada descarga correcta', () => {
  const descargas = {
    'Bóveda .json': async () => {
      const user = userEvent.setup();
      render(<VaultModal isOpen onClose={vi.fn()} profile={perfil} />);
      await user.click(screen.getByRole('button', { name: /descargar respaldo/i }));
    },
    'Bóveda .vault': async () => {
      const user = userEvent.setup();
      render(<VaultModal isOpen onClose={vi.fn()} profile={perfil} />);
      await user.click(screen.getByLabelText(/cifrar archivo con contraseña/i));
      await user.type(screen.getByLabelText(/contraseña de cifrado/i), 'secreta1');
      await user.type(screen.getByLabelText(/confirmar contraseña/i), 'secreta1');
      await user.click(screen.getByRole('button', { name: /descargar respaldo/i }));
    },
    Integraciones: async () => {
      const user = userEvent.setup();
      render(<IntegrationsView profile={perfil} />);
      await user.click(screen.getByRole('button', { name: /descargar copia completa/i }));
    },
    Carpetas: async () => {
      const user = userEvent.setup();
      render(<FoldersView profileId={perfil.id} />);
      await user.click(screen.getByRole('button', { name: /descargar copia completa/i }));
    },
    'el acceso': async () => {
      const user = userEvent.setup();
      render(<ProfileGateView onSelectProfile={vi.fn()} />);
      await user.click(screen.getByRole('button', { name: /exportar respaldo \(\.json\)/i }));
    },
  };
  const casos = Object.entries(descargas);

  it.each(casos)('desde %s, y pide persistir el almacenamiento', async (_sitio, descargar) => {
    await descargar();

    await waitFor(() => expect(fecha()).not.toBeNull());
    expect(persist).toHaveBeenCalled();
  });

  it.each(casos.filter(([sitio]) => sitio === 'Bóveda .vault' || sitio === 'el acceso'))(
    'desde %s no se guarda si la exportación falla',
    async (_sitio, descargar) => {
      const error = vi.spyOn(sileo, 'error');
      descargaFalla = true;

      await descargar();

      await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled());
      await waitFor(() => expect(error.mock.calls.length + screen.queryAllByText(/error al cifrar/i).length).toBeGreaterThan(0));
      expect(fecha()).toBeNull();
      expect(persist).not.toHaveBeenCalled();
    },
  );
});

describe('persistencia del almacenamiento', () => {
  it('se pide al crear un perfil y un rechazo no lo estorba', async () => {
    persist.mockRejectedValue(new Error('no'));

    await expect(createNewProfile('Nueva', '')).resolves.toMatchObject({ success: true });
    expect(persist).toHaveBeenCalledOnce();
  });

  it('sin soporte del navegador no pasa nada', async () => {
    Reflect.deleteProperty(navigator, 'storage');

    await expect(createNewProfile('Nueva', '')).resolves.toMatchObject({ success: true });
  });

  it('no se pide al abrir las pantallas', () => {
    render(<ProfileGateView onSelectProfile={vi.fn()} />);
    render(<IntegrationsView profile={perfil} />);

    expect(persist).not.toHaveBeenCalled();
  });
});

describe('aviso del último respaldo', () => {
  it('en la Bóveda dice que aún no hay ninguno o la fecha, y el riesgo', () => {
    const { unmount } = render(<VaultModal isOpen onClose={vi.fn()} profile={perfil} />);
    expect(screen.getByRole('dialog')).toHaveTextContent(`${SIN_RESPALDO} ${RIESGO}`);
    unmount();

    StorageService.setLastBackup(perfil.id, '2026-12-01T15:00:00.000Z');
    render(<VaultModal isOpen onClose={vi.fn()} profile={perfil} />);

    expect(within(screen.getByRole('dialog')).getByText(/último respaldo descargado: 1 de diciembre de 2026/i)).toBeInTheDocument();
  });

  it('en Integraciones se actualiza al exportar', async () => {
    const user = userEvent.setup();
    render(<IntegrationsView profile={perfil} />);
    expect(screen.getByText(SIN_RESPALDO, { exact: false })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /descargar copia completa/i }));

    expect(await screen.findByText(/último respaldo descargado:/i)).toBeInTheDocument();
    expect(screen.queryByText(SIN_RESPALDO, { exact: false })).not.toBeInTheDocument();
  });
});
