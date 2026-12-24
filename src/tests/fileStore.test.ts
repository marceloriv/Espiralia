import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  MAX_FILE_BYTES,
  validatePdf,
  listFiles,
  addFile,
  getFileBlob,
  deleteFile,
  deleteFolderFiles,
  exportFiles,
  importFiles,
} from '../services/fileStore';
import { createMemoryIndexedDB, type MemoryIdbFaults } from './memoryIndexedDB';

const pdf = (bytes: number) => new Blob(['%PDF-1.7\n', new Uint8Array(Math.max(0, bytes - 9))], { type: 'application/pdf' });

describe('fileStore.validatePdf (frontera de confianza de la subida)', () => {
  // Técnica: valores límite en el tamaño (0, 10 MB exactos, 10 MB + 1 byte) y partición por contenido (PDF real / disfrazado).
  it.each([
    ['vacío', new Blob([]), 'El archivo está vacío.'],
    ['10 MB exactos', pdf(MAX_FILE_BYTES), null],
    ['10 MB + 1 byte', pdf(MAX_FILE_BYTES + 1), 'El PDF supera el máximo de 10 MB.'],
    ['PDF pequeño', pdf(64), null],
    ['HTML con tipo PDF', new Blob(['<html>hola</html>'], { type: 'application/pdf' }), 'El archivo no es un PDF.'],
  ])('%s', async (_caso, blob, esperado) => {
    expect(await validatePdf(blob)).toBe(esperado);
  });
});

describe('fileStore sin IndexedDB', () => {
  it('rechaza con un mensaje legible en vez de romper la vista', async () => {
    // jsdom no trae IndexedDB: es el mismo caso que un navegador que lo bloquea.
    await expect(listFiles('p-sin-idb')).rejects.toThrow('Este navegador no permite guardar archivos.');
  });
});

describe('fileStore con transacciones IndexedDB y aislamiento por perfil', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('guarda, lista, aísla getFileBlob/deleteFile por profileId y limpia por carpeta', async () => {
    vi.stubGlobal('indexedDB', createMemoryIndexedDB());

    const f1 = new File(['%PDF-1.7 doc A'], 'apuntes.pdf', { type: 'application/pdf' });
    const f2 = new File(['%PDF-1.7 doc B'], 'otro.pdf', { type: 'application/pdf' });
    const meta1 = await addFile('p-ana', 'folder-1', f1);
    const meta2 = await addFile('p-ana', 'folder-2', f2);
    await addFile('p-beto', 'folder-1', new File(['%PDF-1.7 doc C'], 'beto.pdf', { type: 'application/pdf' }));

    expect((await listFiles('p-ana')).map((f) => f.name)).toEqual(['apuntes.pdf', 'otro.pdf']);
    expect(await getFileBlob('p-beto', meta1.id)).toBeNull();
    expect(await (await getFileBlob('p-ana', meta1.id))?.text()).toBe('%PDF-1.7 doc A');

    // otro perfil no puede borrar archivo ajeno
    await deleteFile('p-beto', meta1.id);
    expect(await getFileBlob('p-ana', meta1.id)).not.toBeNull();

    // deleteFolderFiles borra solo la carpeta indicada del perfil indicado
    expect(await deleteFolderFiles('p-ana', 'folder-1')).toBe(1);
    expect((await listFiles('p-ana')).map((f) => f.id)).toEqual([meta2.id]);
    expect(await listFiles('p-beto')).toHaveLength(1);
  });

  it('exporta e importa PDFs en base64 regenerando IDs, filtrando corruptos y reemplazando en overwrite incluso con lista vacía', async () => {
    vi.stubGlobal('indexedDB', createMemoryIndexedDB());

    const original = await addFile('p-src', 'folder-x', new File(['%PDF-1.7 contenido respaldado'], 'respaldo.pdf', { type: 'application/pdf' }));
    const exported = await exportFiles('p-src');
    expect(exported).toHaveLength(1);

    await addFile('p-dest', 'folder-old', new File(['%PDF-1.7 previo'], 'previo.pdf', { type: 'application/pdf' }));
    const importedCount = await importFiles(
      'p-dest',
      [
        ...exported,
        { id: 'bad-1', name: 'falso.pdf', data: btoa('<html>no pdf</html>') },
        { id: 'bad-2', name: 'corrupto.pdf', data: '%%%no-base64%%%' },
      ],
      true,
    );

    expect(importedCount).toBe(1);
    const destFiles = await listFiles('p-dest');
    expect(destFiles).toHaveLength(1);
    expect(destFiles[0].name).toBe('respaldo.pdf');
    expect(destFiles[0].id).not.toBe(original.id);
    expect(await (await getFileBlob('p-dest', destFiles[0].id))?.text()).toBe('%PDF-1.7 contenido respaldado');

    // Overwrite con 0 PDFs limpia los PDFs existentes
    expect(await importFiles('p-dest', [], true)).toBe(0);
    expect(await listFiles('p-dest')).toEqual([]);
  });
});

describe('fileStore.importFiles en sobrescritura: todo o nada', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // Técnica: partición por forma de fallar la escritura (la transacción aborta / la petición lanza).
  it.each(['abort', 'throw'] as const)('si el guardado falla (%s), los PDF anteriores siguen', async modo => {
    const faults: MemoryIdbFaults = {};
    vi.stubGlobal('indexedDB', createMemoryIndexedDB(faults));
    await addFile('p-dest', 'f', new File(['%PDF-1.7 previo'], 'previo.pdf'));
    await addFile('p-otro', 'f', new File(['%PDF-1.7 ajeno'], 'ajeno.pdf'));
    faults.put = modo;

    await expect(
      importFiles('p-dest', [{ name: 'nuevo.pdf', data: btoa('%PDF-1.7 nuevo') }], true),
    ).rejects.toThrow(/espacio|dato inválido/);

    expect((await listFiles('p-dest')).map(f => f.name)).toEqual(['previo.pdf']);
    expect((await listFiles('p-otro')).map(f => f.name)).toEqual(['ajeno.pdf']);
  });
});
