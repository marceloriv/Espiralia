import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { StoredFile } from '../types';

// IndexedDB no existe en jsdom: se reemplaza fileStore por un almacén en memoria con la misma API.
const store = vi.hoisted(() => ({ files: [] as StoredFile[] }));
vi.mock('../services/fileStore', () => ({
  listFiles: vi.fn(async (profileId: string) => store.files.filter(f => f.profileId === profileId)),
  addFile: vi.fn(async (profileId: string, folderId: string, file: File) => {
    if (!file.name.endsWith('.pdf')) throw new Error('El archivo no es un PDF.');
    const meta = { id: `file-${store.files.length + 1}`, profileId, folderId, name: file.name, size: file.size, createdAt: '2026-10-28T12:00:00.000Z' };
    store.files.push(meta);
    return meta;
  }),
  deleteFile: vi.fn(async (_profileId: string, id: string) => {
    store.files = store.files.filter(f => f.id !== id);
  }),
  deleteFolderFiles: vi.fn(async (_profileId: string, folderId: string) => {
    store.files = store.files.filter(f => f.folderId !== folderId);
  }),
  getFileBlob: vi.fn(async () => new Blob(['%PDF-1.7'], { type: 'application/pdf' })),
}));

import { FoldersView } from '../components/FoldersView';
import { StorageService } from '../services/storage';
import * as fileStoreModule from '../services/fileStore';
import { sileo } from 'sileo';
import { simularConfirmacion, conMensaje } from './confirmacion';

const profileId = 'p-pdf';

describe('FoldersView - PDF en carpetas', () => {
  beforeEach(() => {
    localStorage.clear();
    store.files = [];
    vi.restoreAllMocks();
    StorageService.saveFolder({ id: 'f-estudio', profileId, name: 'Estudio', createdAt: '2026-10-01' });
    // jsdom no tiene indexedDB; el almacén está simulado, así que basta con que exista.
    vi.stubGlobal('indexedDB', {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sube un PDF a la carpeta activa y lo lista con su tamaño y sus acciones', async () => {
    const user = userEvent.setup();
    render(<FoldersView profileId={profileId} />);

    const input = screen.getByLabelText(/elegir pdf para subir/i);
    await user.upload(input, new File(['%PDF-1.7 contenido'], 'apuntes.pdf', { type: 'application/pdf' }));

    const row = (await screen.findByText('apuntes.pdf')).closest('tr')!;
    expect(within(row).getByText(/^PDF · /)).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: /abrir apuntes\.pdf/i })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: /descargar apuntes\.pdf/i })).toBeInTheDocument();
    expect(store.files[0]).toMatchObject({ profileId, folderId: 'f-estudio', name: 'apuntes.pdf' });
  });

  it('avisa el motivo cuando el archivo no se puede subir y no lo lista', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const error = vi.spyOn(sileo, 'error');
    render(<FoldersView profileId={profileId} />);

    await user.upload(screen.getByLabelText(/elegir pdf para subir/i), new File(['hola'], 'nota.txt', { type: 'text/plain' }));

    expect(error).toHaveBeenCalledWith(expect.objectContaining({ title: 'No se subió "nota.txt"', description: 'El archivo no es un PDF.' }));
    expect(screen.queryByText('nota.txt')).not.toBeInTheDocument();
  });

  it('elimina un PDF solo tras confirmar', async () => {
    const user = userEvent.setup();
    store.files = [{ id: 'file-1', profileId, folderId: 'f-estudio', name: 'guia.pdf', size: 2048, createdAt: '2026-10-28T12:00:00.000Z' }];
    simularConfirmacion(false);
    render(<FoldersView profileId={profileId} />);

    const borrar = await screen.findByRole('button', { name: /eliminar guia\.pdf/i });
    await user.click(borrar);
    expect(store.files).toHaveLength(1);

    simularConfirmacion(true);
    await user.click(borrar);
    expect(store.files).toHaveLength(0);
    expect(await screen.findByText(/no contiene notas, enlaces ni pdf todavía/i)).toBeInTheDocument();
  });

  it('al borrar la carpeta avisa que sus PDF se borran con ella', async () => {
    const user = userEvent.setup();
    store.files = [{ id: 'file-1', profileId, folderId: 'f-estudio', name: 'guia.pdf', size: 2048, createdAt: '2026-10-28T12:00:00.000Z' }];
    const confirm = simularConfirmacion(true);
    render(<FoldersView profileId={profileId} />);
    await screen.findByText('guia.pdf');

    await user.click(screen.getByTitle('Eliminar Carpeta'));

    expect(confirm).toHaveBeenCalledWith(conMensaje('Su PDF sí se borrará.'));
    await vi.waitFor(() => expect(store.files).toHaveLength(0));
  });

  // Antes la carpeta se borraba primero y el fallo de sus PDF se avisaba después, con los PDF ya huérfanos.
  // Ahora los PDF van primero: este caso cambia de secuencia y de aviso.
  it('si no se pueden borrar los PDF, la carpeta y su contenido quedan como estaban', async () => {
    const user = userEvent.setup();
    simularConfirmacion(true);
    StorageService.saveNote({ id: 'n-1', profileId, folderId: 'f-estudio', title: 'Apunte', content: 'x', isReflection: false, tags: [], createdAt: '2026-10-01', updatedAt: '2026-10-01' });
    StorageService.saveLink({ id: 'l-1', profileId, folderId: 'f-estudio', title: 'Guía', url: 'https://example.com', createdAt: '2026-10-01' });
    vi.spyOn(fileStoreModule, 'deleteFolderFiles').mockRejectedValueOnce(new Error('Fallo IDB'));
    const errorSpy = vi.spyOn(sileo, 'error');
    const infoSpy = vi.spyOn(sileo, 'info');

    render(<FoldersView profileId={profileId} />);
    await user.click(screen.getByTitle('Eliminar Carpeta'));

    await vi.waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith({ title: 'No se eliminó la carpeta', description: 'No se pudieron borrar sus PDF. Fallo IDB' }),
    );
    expect(StorageService.getFolders(profileId).map(f => f.id)).toContain('f-estudio');
    expect(StorageService.getNotes(profileId)[0].folderId).toBe('f-estudio');
    expect(StorageService.getLinks(profileId)[0].folderId).toBe('f-estudio');
    expect(infoSpy).not.toHaveBeenCalled();
  });

  it('borra la carpeta y avisa solo cuando sus PDF ya se borraron', async () => {
    const user = userEvent.setup();
    simularConfirmacion(true);
    let terminar!: () => void;
    const deleteSpy = vi.spyOn(fileStoreModule, 'deleteFolderFiles').mockImplementationOnce(
      () => new Promise<number>((res) => { terminar = () => res(0); }),
    );
    const infoSpy = vi.spyOn(sileo, 'info');
    render(<FoldersView profileId={profileId} />);

    await user.click(screen.getByTitle('Eliminar Carpeta'));

    expect(deleteSpy).toHaveBeenCalledWith(profileId, 'f-estudio');
    expect(StorageService.getFolders(profileId).map(f => f.id)).toContain('f-estudio');
    expect(infoSpy).not.toHaveBeenCalled();
    terminar();
    await vi.waitFor(() => expect(infoSpy).toHaveBeenCalledWith(expect.objectContaining({ title: 'Carpeta eliminada' })));
    expect(StorageService.getFolders(profileId).map(f => f.id)).not.toContain('f-estudio');
  });

  // Técnica: partición de equivalencia sobre el estado de la lista (cargando, con error).
  it.each([
    ['cargando', () => new Promise<StoredFile[]>(() => {})],
    ['con error', () => Promise.reject(new Error('sin lista'))],
  ])('con la lista de PDF %s avisa que los PDF, si hay, se borrarán', async (_caso, lista) => {
    const user = userEvent.setup();
    const confirm = simularConfirmacion(false);
    vi.spyOn(fileStoreModule, 'listFiles').mockImplementationOnce(lista);
    render(<FoldersView profileId={profileId} />);

    await user.click(screen.getByTitle('Eliminar Carpeta'));

    expect(confirm).toHaveBeenCalledWith(conMensaje('Sus PDF, si tiene, también se borrarán.'));
  });

  it('sin indexedDB en el navegador borra la carpeta sin buscar PDF', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('indexedDB', undefined);
    simularConfirmacion(true);
    const deleteSpy = vi.spyOn(fileStoreModule, 'deleteFolderFiles').mockRejectedValue(new Error('no debería llamarse'));
    render(<FoldersView profileId={profileId} />);

    await user.click(screen.getByTitle('Eliminar Carpeta'));

    await vi.waitFor(() => expect(StorageService.getFolders(profileId).map(f => f.id)).not.toContain('f-estudio'));
    expect(deleteSpy).not.toHaveBeenCalled();
  });

  it('no permite borrar la carpeta mientras se sube un PDF', async () => {
    const user = userEvent.setup();
    vi.spyOn(fileStoreModule, 'addFile').mockImplementationOnce(() => new Promise<StoredFile>(() => {}));
    render(<FoldersView profileId={profileId} />);

    await user.upload(screen.getByLabelText(/elegir pdf para subir/i), new File(['%PDF-1.7'], 'lento.pdf', { type: 'application/pdf' }));

    expect(screen.getByTitle('Eliminar Carpeta')).toBeDisabled();
  });
});
