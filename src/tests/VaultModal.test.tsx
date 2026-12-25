import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { sileo } from 'sileo';
import { VaultModal } from '../components/vault/VaultModal';
import { StorageService } from '../services/storage';
import { VaultService } from '../services/vaultService';
import { encryptBackup } from '../services/vaultCrypto';
import * as downloadModule from '../utils/downloadFile';
import type { Profile } from '../types';
import { conMensaje, simularConfirmacion } from './confirmacion';

describe('VaultModal', () => {
  const mockProfile: Profile = {
    id: 'p-modal-test',
    name: 'Francisca',
    avatar: 'F',
    createdAt: '2026-10-15',
  };

  beforeEach(() => {
    localStorage.clear();
    StorageService.saveProfile(mockProfile);
  });

  it('renderiza diálogo accesible con pestañas Exportar e Importar', () => {
    render(<VaultModal isOpen={true} onClose={vi.fn()} profile={mockProfile} />);

    expect(screen.getByRole('dialog', { name: /bóveda offline/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /exportar respaldo/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /restaurar \/ importar/i })).toBeInTheDocument();
  });

  it('permite alternar el checkbox de cifrado con contraseña', async () => {
    const user = userEvent.setup();
    render(<VaultModal isOpen={true} onClose={vi.fn()} profile={mockProfile} />);

    const encryptCheckbox = screen.getByLabelText(/cifrar archivo con contraseña/i);
    expect(encryptCheckbox).not.toBeChecked();

    await user.click(encryptCheckbox);
    expect(encryptCheckbox).toBeChecked();

    expect(screen.getByLabelText(/contraseña de cifrado/i)).toBeInTheDocument();
  });

  it('renderiza el modal envuelto en contenedor de papel rasgado con washi tape decorativa', () => {
    render(<VaultModal isOpen={true} onClose={vi.fn()} profile={mockProfile} />);

    const dialog = screen.getByRole('dialog', { name: /bóveda offline/i });
    expect(dialog).toBeInTheDocument();

    const modalWrap = dialog.closest('div[class*="modalWrap"]');
    expect(modalWrap).toBeInTheDocument();

    const washiTape = modalWrap?.querySelector('div[class*="washiTape"]');
    expect(washiTape).toBeInTheDocument();
    expect(washiTape).toHaveAttribute('aria-hidden', 'true');
  });

  it('cierra el modal cuando el usuario hace clic fuera de la hoja de papel rasgado (overlay)', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();

    const { container } = render(
      <VaultModal isOpen={true} onClose={onClose} profile={mockProfile} />
    );

    const overlay = container.querySelector('div[class*="modalOverlay"]');
    expect(overlay).toBeInTheDocument();
    await user.click(overlay!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('exporta respaldo plano descargando JSON y cerrando el modal', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const downloadSpy = vi.spyOn(downloadModule, 'downloadFile').mockImplementation(() => {});
    vi.spyOn(VaultService, 'exportProfileWithFiles').mockResolvedValue(VaultService.exportProfile(mockProfile.id));

    render(<VaultModal isOpen={true} onClose={onClose} profile={mockProfile} />);
    await user.click(screen.getByRole('button', { name: /descargar respaldo/i }));

    expect(downloadSpy).toHaveBeenCalledWith(
      expect.stringContaining('"Francisca"'),
      expect.stringMatching(/^espiralia-francisca-\d{4}-\d{2}-\d{2}\.json$/),
      'application/json',
    );
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('valida frase de paso en UI accesible sin usar window.alert y exporta respaldo cifrado .vault', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const downloadSpy = vi.spyOn(downloadModule, 'downloadFile').mockImplementation(() => {});
    vi.spyOn(VaultService, 'exportProfileWithFiles').mockResolvedValue(VaultService.exportProfile(mockProfile.id));

    render(<VaultModal isOpen={true} onClose={onClose} profile={mockProfile} />);
    await user.click(screen.getByLabelText(/cifrar archivo con contraseña/i));

    const passInput = screen.getByLabelText(/^contraseña de cifrado$/i);
    const confirmInput = screen.getByLabelText(/confirmar contraseña/i);

    await user.type(passInput, '123');
    await user.type(confirmInput, '123');
    await user.click(screen.getByRole('button', { name: /descargar respaldo/i }));

    expect(alertSpy).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/al menos 6 caracteres/i);

    await user.clear(passInput);
    await user.clear(confirmInput);
    await user.type(passInput, 'secreto123');
    await user.type(confirmInput, 'otra123');
    await user.click(screen.getByRole('button', { name: /descargar respaldo/i }));

    expect(alertSpy).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/no coinciden/i);

    await user.clear(confirmInput);
    await user.type(confirmInput, 'secreto123');
    await user.click(screen.getByRole('button', { name: /descargar respaldo/i }));

    await vi.waitFor(() =>
      expect(downloadSpy).toHaveBeenCalledWith(
        expect.stringContaining('"type": "espiralia_vault"'),
        expect.stringMatching(/\.vault$/),
        'application/json',
      ),
    );
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('descifra respaldo .vault, limpia PDFs huérfanos en overwrite con 0 PDFs y no secuestra sesión en new_profile', async () => {
    const user = userEvent.setup();
    const onProfileRestored = vi.fn();
    const restoreFilesSpy = vi.spyOn(VaultService, 'restoreFiles').mockResolvedValue(0);
    vi.spyOn(sileo, 'success').mockImplementation(() => '');

    const backup = VaultService.exportProfile(mockProfile.id);
    backup.profile = { ...backup.profile, name: 'Perfil Protegido', pinHash: 'a'.repeat(64), pinSalt: 'b'.repeat(32) };
    backup.files = [];
    const envelope = await encryptBackup(backup, 'claveSegura');
    const vaultFile = new File([JSON.stringify(envelope)], 'respaldo.vault', { type: 'application/json' });

    const { unmount } = render(
      <VaultModal isOpen={true} onClose={vi.fn()} profile={mockProfile} onProfileRestored={onProfileRestored} />,
    );

    await user.click(screen.getByRole('button', { name: /restaurar \/ importar/i }));
    await user.upload(screen.getByLabelText(/seleccionar archivo de respaldo/i), vaultFile);

    const decryptInput = await screen.findByLabelText(/contraseña del respaldo cifrado/i);
    await user.type(decryptInput, 'incorrecta');
    await user.click(screen.getByRole('button', { name: /descifrar y cargar datos/i }));
    expect(await screen.findByText(/contraseña incorrecta|archivo corrupto/i)).toBeInTheDocument();

    await user.clear(decryptInput);
    await user.type(decryptInput, 'claveSegura');
    await user.click(screen.getByRole('button', { name: /descifrar y cargar datos/i }));
    expect(await screen.findByText(/respaldo válido: perfil protegido/i)).toBeInTheDocument();

    // Con indexedDB presente, sobrescribir sin PDF todavía debe limpiar los del perfil.
    vi.stubGlobal('indexedDB', {});
    simularConfirmacion(true);
    await user.click(screen.getByRole('radio', { name: /sobrescribir datos/i }));
    await user.click(screen.getByRole('button', { name: /restaurar datos ahora/i }));
    expect(restoreFilesSpy).toHaveBeenCalledWith(expect.any(Object), mockProfile.id, 'overwrite');
    vi.unstubAllGlobals();
    expect(onProfileRestored).toHaveBeenCalledTimes(1);

    unmount();
    onProfileRestored.mockClear();
    restoreFilesSpy.mockClear();

    StorageService.setActiveProfileId(mockProfile.id);
    const plainFile = new File([JSON.stringify(backup)], 'respaldo.json', { type: 'application/json' });
    render(<VaultModal isOpen={true} onClose={vi.fn()} profile={mockProfile} onProfileRestored={onProfileRestored} />);
    await user.click(screen.getByRole('button', { name: /restaurar \/ importar/i }));
    await user.upload(screen.getByLabelText(/seleccionar archivo de respaldo/i), plainFile);
    await user.click(await screen.findByRole('radio', { name: /importar como nuevo perfil independiente/i }));
    await user.click(screen.getByRole('button', { name: /restaurar datos ahora/i }));

    expect(onProfileRestored).not.toHaveBeenCalled();
    expect(StorageService.getActiveProfileId()).toBe(mockProfile.id);
    expect(StorageService.getProfiles().some((p) => p.name === 'Perfil Protegido' && p.id !== mockProfile.id)).toBe(true);
  });
});

describe('VaultModal: restauración segura', () => {
  const conPin = { pinHash: 'a'.repeat(64), pinSalt: 'b'.repeat(32) };
  const profile: Profile = { id: 'p-seguro', name: 'Francisca', avatar: 'F', createdAt: '2026-10-15' };

  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    StorageService.saveProfile(profile);
    vi.spyOn(sileo, 'success').mockImplementation(() => '');
  });

  const cargar = async (actual: Profile, cambios: Partial<ReturnType<typeof VaultService.exportProfile>> = {}) => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onProfileRestored = vi.fn();
    const backup = { ...VaultService.exportProfile(actual.id), ...cambios };
    render(<VaultModal isOpen onClose={onClose} profile={actual} onProfileRestored={onProfileRestored} />);
    await user.click(screen.getByRole('button', { name: /restaurar \/ importar/i }));
    await user.upload(
      screen.getByLabelText(/seleccionar archivo de respaldo/i),
      new File([JSON.stringify(backup)], 'respaldo.json', { type: 'application/json' }),
    );
    await screen.findByText(/respaldo válido/i);
    const restaurar = () => screen.getByRole('button', { name: /restaurar datos ahora/i });
    const sobrescribir = () => screen.getByRole('radio', { name: /sobrescribir datos/i });
    return { user, onClose, onProfileRestored, restaurar, sobrescribir };
  };

  it('propone importar como perfil nuevo y no pide confirmación', async () => {
    const confirmacion = simularConfirmacion(false);
    const { user, restaurar, sobrescribir } = await cargar(profile);

    expect(sobrescribir()).not.toBeChecked();
    expect(screen.getByRole('radio', { name: /nuevo perfil independiente/i })).toBeChecked();
    await user.click(restaurar());

    expect(confirmacion).not.toHaveBeenCalled();
    expect(StorageService.getProfiles()).toHaveLength(2);
  });

  // Técnica: tabla de decisión (PIN actual × PIN del respaldo) y (con o sin PDF).
  it.each([
    ['sin PIN, respaldo sin PIN', {}, {}, ''],
    ['mismo PIN', conPin, conPin, ''],
    ['el respaldo trae PIN', {}, conPin, 'El PIN pasará a ser el del respaldo'],
    ['el respaldo no trae PIN', conPin, {}, 'el perfil quedará sin PIN'],
  ])('dice qué reemplaza al sobrescribir: %s', async (_caso, pinActual, pinRespaldo, aviso) => {
    const actual = { ...profile, ...pinActual };
    StorageService.saveProfile(actual);
    const { sobrescribir } = await cargar(actual, { profile: { ...profile, ...pinRespaldo } });

    const opcion = sobrescribir().closest('label')!;
    expect(opcion).toHaveTextContent('Reemplaza el nombre, el avatar, el PIN, todos los datos y los PDF de este perfil');
    expect(/El PIN pasará a ser el del respaldo|el perfil quedará sin PIN/.exec(opcion.textContent)?.[0] ?? '').toBe(aviso);
  });

  it.each([
    ['sin PDF', [], true],
    ['con PDF', [{ name: 'a.pdf', data: '' }], false],
  ])('avisa del borrado de los PDF solo si el respaldo viene %s', async (_caso, files, avisa) => {
    const { sobrescribir } = await cargar(profile, { files: files as never });

    const opcion = sobrescribir().closest('label')!;
    expect(opcion.textContent.includes('los PDF actuales se borrarán')).toBe(avisa);
  });

  it.each([
    ['aceptada', true],
    ['no aceptada', false],
  ])('sobrescribe solo con la confirmación %s', async (_caso, acepta) => {
    const confirmacion = simularConfirmacion(acepta);
    const { user, onProfileRestored, restaurar, sobrescribir } = await cargar(profile, {
      profile: { ...profile, name: 'Del respaldo' },
    });

    await user.click(sobrescribir());
    await user.click(restaurar());

    expect(confirmacion).toHaveBeenCalledWith(conMensaje('"Francisca"'));
    expect(confirmacion).toHaveBeenCalledWith(expect.objectContaining({ boton: 'Sobrescribir' }));
    expect(StorageService.getProfiles()[0].name).toBe(acepta ? 'Del respaldo' : 'Francisca');
    expect(onProfileRestored).toHaveBeenCalledTimes(acepta ? 1 : 0);
  });

  it('al cambiar de ruta descarta la pregunta sin sobrescribir ni cerrar el modal', async () => {
    const { user, onClose, restaurar, sobrescribir } = await cargar(profile, { profile: { ...profile, name: 'Del respaldo' } });
    await user.click(sobrescribir());
    await user.click(restaurar());
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();

    window.dispatchEvent(new PopStateEvent('popstate'));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(StorageService.getProfiles()[0].name).toBe('Francisca');
  });

  it('muestra el error en el modal, que sigue abierto y permite reintentar', async () => {
    vi.spyOn(VaultService, 'restore').mockRejectedValue(new Error('el perfil no cambió: sin espacio'));
    const { user, onClose, onProfileRestored, restaurar } = await cargar(profile);

    await user.click(restaurar());

    expect(await screen.findByRole('alert')).toHaveTextContent(/el perfil no cambió/i);
    expect(onClose).not.toHaveBeenCalled();
    expect(onProfileRestored).not.toHaveBeenCalled();
    expect(restaurar()).toBeEnabled();
  });

  it('mientras restaura deshabilita el botón, no se cierra y un doble clic no crea dos perfiles', async () => {
    const restore = vi.spyOn(VaultService, 'restore').mockReturnValue(new Promise(() => {}));
    const { user, onClose, restaurar } = await cargar(profile);

    await user.dblClick(restaurar());
    await user.keyboard('{Escape}');

    expect(restore).toHaveBeenCalledTimes(1);
    expect(restaurar()).toBeDisabled();
    expect(onClose).not.toHaveBeenCalled();
  });
});