import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { VaultService } from '../services/vaultService';
import { StorageService } from '../services/storage';
import type { ProfileBackup } from '../services/vaultCrypto';
import { addFile, listFiles } from '../services/fileStore';
import { createMemoryIndexedDB, type MemoryIdbFaults } from './memoryIndexedDB';

type Mode = 'overwrite' | 'new_profile';

const realSetItem = Storage.prototype.setItem;

const dump = () =>
  JSON.stringify(
    Object.keys(localStorage)
      .sort()
      .map(key => [key, localStorage.getItem(key)]),
  );

const todo = (profileId: string, id: string, title: string) => ({
  id,
  profileId,
  areaId: 'a-1',
  title,
  priority: 'media' as const,
  status: 'pendiente' as const,
  createdAt: '2026-10-15',
});

const sembrar = (profileId: string, name: string) => {
  StorageService.saveProfile({ id: profileId, name, avatar: name[0], createdAt: '2026-10-15' });
  StorageService.saveTodo(todo(profileId, `t-${profileId}`, `Tarea de ${name}`));
  StorageService.replaceDomain(profileId, 'events', [{ id: 'e-1', profileId, title: 'x'.repeat(1000) }]);
  StorageService.saveHabit({ id: 'h-1', profileId, name: 'Leer', daysCompleted: Array(7).fill(false) });
  StorageService.saveMood({ id: 'm-1', profileId, date: '2026-10-15', disposition: 'calma' });
};

/** Respaldo de `p-a` con datos distintos en todos los dominios. */
const respaldo = (): ProfileBackup => {
  const backup = VaultService.exportProfile('p-a');
  backup.profile = { ...backup.profile, name: 'Del respaldo' };
  backup.events = [];
  backup.planner = [{ id: 'pb-1', profileId: 'p-a', title: 'y'.repeat(1000) } as ProfileBackup['planner'][number]];
  backup.todos = [todo('p-a', 't-new', 'Tarea del respaldo')];
  return backup;
};

/** Cuenta las escrituras de una restauración completa, para elegir la que fallará. */
const contarEscrituras = (mode: Mode): number => {
  const antes = Object.entries({ ...localStorage });
  const spy = vi.spyOn(Storage.prototype, 'setItem');
  VaultService.restoreProfile(respaldo(), mode, 'p-a');
  const total = spy.mock.calls.length;
  spy.mockRestore();
  localStorage.clear();
  antes.forEach(([k, v]) => localStorage.setItem(k, v as string));
  return total;
};

describe('VaultService.restoreProfile: todo o nada', () => {
  beforeEach(() => {
    localStorage.clear();
    sembrar('p-a', 'Ana');
    sembrar('p-b', 'Beto');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // Técnica: valores límite sobre el número de la escritura que falla (primera, intermedia, última).
  describe.each(['overwrite', 'new_profile'] as const)('%s', mode => {
    it.each(['primera', 'intermedia', 'última'] as const)('si falla la %s escritura, nada cambia', posicion => {
      const total = contarEscrituras(mode);
      const falla = { primera: 1, intermedia: Math.ceil(total / 2), última: total }[posicion];
      const antes = dump();
      let escrituras = 0;
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
        escrituras += 1;
        if (escrituras === falla) throw new DOMException('lleno', 'QuotaExceededError');
        realSetItem.call(this, key, value);
      });

      expect(() => VaultService.restoreProfile(respaldo(), mode, 'p-a')).toThrow(/almacenamiento/i);

      expect(dump()).toBe(antes);
    });
  });

  it('con la cuota justa por tamaño total, la reposición cabe', () => {
    // El planner ya existe: reponer clave por clave escribiría los eventos con el planner grande aún guardado.
    StorageService.replaceDomain('p-a', 'planner', []);
    const backup = respaldo();
    backup.goals = [{ id: 'g-1', profileId: 'p-a', title: 'z'.repeat(5000) } as ProfileBackup['goals'][number]];
    const antes = dump();
    const ocupado = () => Object.entries({ ...localStorage }).reduce((n, [k, v]) => n + k.length + (v as string).length, 0);
    // Margen para escribir el planner del respaldo, no las metas. Reponer los eventos sin quitar antes el planner no cabría.
    const cuota = ocupado() + 100;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      const previo = this.getItem(key);
      const nuevo = ocupado() - (previo === null ? 0 : key.length + previo.length) + key.length + value.length;
      if (nuevo > cuota) throw new DOMException('lleno', 'QuotaExceededError');
      realSetItem.call(this, key, value);
    });

    expect(() => VaultService.restoreProfile(backup, 'overwrite', 'p-a')).toThrow(/almacenamiento/i);

    expect(dump()).toBe(antes);
  });

  it.each(['overwrite', 'new_profile'] as const)('%s no toca los datos de otro perfil', mode => {
    const ajeno = () => dump().match(/\["espiralia_p-b_[^\]]*\]/g)?.join();
    const antes = ajeno();

    VaultService.restoreProfile(respaldo(), mode, 'p-a');

    expect(ajeno()).toBe(antes);
    expect(StorageService.getProfiles().find(p => p.id === 'p-b')?.name).toBe('Beto');
  });

  it('un respaldo antiguo sin habits, moods ni files no toca esos dominios', () => {
    const antiguo = respaldo();
    delete antiguo.habits;
    delete antiguo.moods;
    delete antiguo.files;
    const habits = localStorage.getItem('espiralia_p-a_habits');
    const moods = localStorage.getItem('espiralia_p-a_moods');

    VaultService.restoreProfile(antiguo, 'overwrite', 'p-a');

    expect(localStorage.getItem('espiralia_p-a_habits')).toBe(habits);
    expect(localStorage.getItem('espiralia_p-a_moods')).toBe(moods);
    expect(StorageService.getTodos('p-a').map(t => t.title)).toEqual(['Tarea del respaldo']);
  });
});

describe('VaultService.restore: datos y PDF', () => {
  const nuevoPdf = [{ name: 'nuevo.pdf', data: btoa('%PDF-1.7 nuevo') }] as unknown as ProfileBackup['files'];
  const nombres = async (profileId: string) => (await listFiles(profileId)).map(f => f.name);

  let faults: MemoryIdbFaults;

  beforeEach(async () => {
    localStorage.clear();
    sembrar('p-a', 'Ana');
    sembrar('p-b', 'Beto');
    faults = {};
    vi.stubGlobal('indexedDB', createMemoryIndexedDB(faults));
    await addFile('p-a', 'f', new File(['%PDF-1.7 previo'], 'previo.pdf'));
    await addFile('p-b', 'f', new File(['%PDF-1.7 ajeno'], 'ajeno.pdf'));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('restaura datos y PDF sin tocar otro perfil', async () => {
    const result = await VaultService.restore({ ...respaldo(), files: nuevoPdf }, 'overwrite', 'p-a');

    expect(result.files).toBe(1);
    expect(result.filesError).toBeUndefined();
    expect(await nombres('p-a')).toEqual(['nuevo.pdf']);
    expect(await nombres('p-b')).toEqual(['ajeno.pdf']);
    expect(StorageService.getTodos('p-a').map(t => t.title)).toEqual(['Tarea del respaldo']);
  });

  it('en sobrescritura, si los PDF fallan no cambia nada y lo dice', async () => {
    const antes = dump();
    faults.put = 'abort';

    await expect(VaultService.restore({ ...respaldo(), files: nuevoPdf }, 'overwrite', 'p-a')).rejects.toThrow(
      /el perfil no cambió/i,
    );

    expect(dump()).toBe(antes);
    expect(await nombres('p-a')).toEqual(['previo.pdf']);
  });

  it('en un perfil nuevo, si los PDF fallan conserva los datos e informa', async () => {
    faults.put = 'abort';

    const result = await VaultService.restore({ ...respaldo(), files: nuevoPdf }, 'new_profile', 'p-a');

    expect(result.filesError).toMatch(/espacio/i);
    expect(StorageService.getProfiles()).toHaveLength(3);
    expect(StorageService.getTodos(result.profile.id).map(t => t.title)).toEqual(['Tarea del respaldo']);
  });

  // Técnica: tabla de decisión (¿trae PDF? × estado de IndexedDB) en sobrescritura.
  it.each([
    ['sin indexedDB y sin PDF en el respaldo', undefined, undefined, true],
    ['sin indexedDB y con PDF en el respaldo', undefined, nuevoPdf, false],
    ['con indexedDB que no abre y sin PDF', 'roto', undefined, false],
  ] as const)('%s', async (_caso, idb, files, restaura) => {
    vi.stubGlobal(
      'indexedDB',
      idb === 'roto'
        ? {
            open: () => {
              const request: { error: Error; onerror?: () => void } = { error: new Error('bloqueado') };
              queueMicrotask(() => request.onerror?.());
              return request;
            },
          }
        : undefined,
    );
    const antes = dump();
    const backup = { ...respaldo(), files };

    const intento = VaultService.restore(backup, 'overwrite', 'p-a');

    if (restaura) {
      await expect(intento).resolves.toMatchObject({ files: 0 });
      expect(StorageService.getTodos('p-a').map(t => t.title)).toEqual(['Tarea del respaldo']);
    } else {
      await expect(intento).rejects.toThrow(/el perfil no cambió/i);
      expect(dump()).toBe(antes);
    }
  });
});
