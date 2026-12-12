import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StorageService, STORAGE_ERROR_EVENT } from '../services/storage';
import { VaultService } from '../services/vaultService';
import { renameProfile } from '../services/profileOperations';
import type { Profile, TodoItem } from '../types';

const todo: TodoItem = {
  id: 't-quota',
  profileId: 'p-quota',
  title: 'Tarea de prueba',
  areaId: 'area-1',
  priority: 'media',
  status: 'pendiente',
  createdAt: '2026-10-22',
};

const fillStorage = () =>
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError');
  });

describe('StorageService con almacenamiento lleno', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('saveTodo no lanza, devuelve false y despacha espiralia:storage-error', () => {
    const listener = vi.fn();
    window.addEventListener(STORAGE_ERROR_EVENT, listener);
    fillStorage();

    expect(StorageService.saveTodo(todo)).toBe(false);
    expect(listener).toHaveBeenCalled();

    window.removeEventListener(STORAGE_ERROR_EVENT, listener);
  });

  it('las operaciones de escritura devuelven false (o 0 en clearWeeklyPlanner) cuando localStorage está lleno', () => {
    StorageService.savePlanner({
      id: 'pb-1',
      profileId: 'p-quota',
      period: 'semanal',
      timeSlot: 'mañana',
      title: 'Bloque',
      priority: 'alta',
      completed: false,
      weekKey: '2026-W42',
    });
    fillStorage();

    expect(
      StorageService.saveEvent({
        id: 'ev-1',
        profileId: 'p-quota',
        title: 'Clase',
        date: '2026-10-22',
        startTime: '09:00',
        endTime: '10:00',
        category: 'estudio',
      }),
    ).toBe(false);
    expect(StorageService.deleteEvent('p-quota', 'ev-1')).toBe(false);
    expect(StorageService.replaceDomain('p-quota', 'notes', [])).toBe(false);
    expect(StorageService.clearWeeklyPlanner('p-quota', '2026-W42')).toBe(0);

    const profile: Profile = { id: 'p-quota', name: 'Ana', avatar: 'A', createdAt: '2026-10-22' };
    expect(StorageService.saveProfile(profile)).toBe(false);
    expect(renameProfile(profile, 'Ana María').success).toBe(false);
  });

  it('VaultService.restoreProfile lanza error si localStorage está lleno en vez de reportar éxito falso', () => {
    const profile: Profile = { id: 'p-quota', name: 'Ana', avatar: 'A', createdAt: '2026-10-22' };
    StorageService.saveProfile(profile);
    const backup = VaultService.exportProfile('p-quota');
    fillStorage();

    expect(() => VaultService.restoreProfile(backup, 'overwrite', 'p-quota')).toThrow(/almacenamiento/i);
  });

  it('toggleTodo no lanza cuando no puede guardar', () => {
    StorageService.saveTodo(todo);
    fillStorage();

    expect(() => StorageService.toggleTodo(todo.profileId, todo.id)).not.toThrow();
  });

  it('getAreas devuelve las áreas por defecto aunque no pueda guardarlas', () => {
    fillStorage();

    expect(StorageService.getAreas('p-quota')).toHaveLength(4);
  });
});
