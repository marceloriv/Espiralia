import type { Profile } from '../types';
import { toLocalDateStr } from '../utils/localDate';
import { StorageService } from './storage';
import type { ProfileBackup } from './vaultCrypto';

/** Normaliza un enlace web de usuario a http(s)://... o devuelve null si está vacío o usa otro esquema (javascript:, data:, etc.). */
export function normalizeWebUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^[a-z0-9.-]+:\d+([/?#]|$)/i.test(trimmed)) {
    return null;
  }
  return `https://${trimmed}`;
}

const REQUIRED_BACKUP_ARRAYS = ['events', 'planner', 'goals', 'todos', 'areas', 'notes', 'folders', 'links'] as const;
const OPTIONAL_BACKUP_ARRAYS = ['files', 'habits', 'distractions', 'moods'] as const;
const OPTIONAL_BACKUP_MAPS = ['dailyEnergy', 'dailyFocus'] as const;

const isValidBackupProfile = (profile: unknown): boolean => {
  if (!profile || typeof profile !== 'object') return false;
  const candidate = profile as Record<string, unknown>;
  return typeof candidate.id === 'string' && typeof candidate.name === 'string';
};

const hasRequiredBackupArrays = (candidate: Record<string, unknown>): boolean =>
  REQUIRED_BACKUP_ARRAYS.every(key => Array.isArray(candidate[key]));

const hasValidBackupLinks = (links: unknown[]): boolean =>
  links.every(item => {
    if (!item || typeof item !== 'object') return false;
    const url = (item as Record<string, unknown>).url;
    return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
  });

const isOptionalRecord = (value: unknown): boolean =>
  value === undefined || (typeof value === 'object' && value !== null && !Array.isArray(value));

const hasValidOptionalBackupFields = (candidate: Record<string, unknown>): boolean =>
  OPTIONAL_BACKUP_ARRAYS.every(key => candidate[key] === undefined || Array.isArray(candidate[key])) &&
  OPTIONAL_BACKUP_MAPS.every(key => isOptionalRecord(candidate[key]));

export class VaultService {
  /** Nombre del archivo de respaldo: `espiralia-<nombre>-<fecha>.<ext>`; la bóveda del cuaderno importa el mismo formato. */
  public static backupFilename(profileName: string, ext: 'json' | 'vault'): string {
    const dateStr = toLocalDateStr(new Date());
    const safeName = profileName.toLowerCase().replace(/[^a-z0-9]/g, '-');
    return `espiralia-${safeName}-${dateStr}.${ext}`;
  }

  /**
   * Exporta todos los datos asociados al profileId en un ProfileBackup estandarizado.
   */
  public static exportProfile(profileId: string): ProfileBackup {
    const profiles = StorageService.getProfiles();
    const profile = profiles.find((p) => p.id === profileId) || {
      id: profileId,
      name: 'Perfil Espiralia',
      avatar: 'E',
      createdAt: new Date().toISOString(),
    };

    return {
      version: 1,
      createdAt: new Date().toISOString(),
      profile,
      events: StorageService.getEvents(profileId),
      planner: StorageService.getPlanner(profileId),
      goals: StorageService.getGoals(profileId),
      todos: StorageService.getTodos(profileId),
      areas: StorageService.getAreas(profileId),
      notes: StorageService.getNotes(profileId),
      folders: StorageService.getFolders(profileId),
      links: StorageService.getLinks(profileId),
      // Hábitos tal como están guardados: con su semana y sus marcas, sin la vista de la semana en curso.
      habits: StorageService.getDomain(profileId, 'habits', []),
      distractions: StorageService.getDistractions(profileId),
      dailyEnergy: StorageService.getDomain(profileId, 'daily_energy', {}),
      moods: StorageService.getMoods(profileId),
      dailyFocus: StorageService.getDomain(profileId, 'daily_focus', {}),
    };
  }

  /** exportProfile más los PDF de Carpetas, que viven en IndexedDB y se leen de forma asíncrona. */
  public static async exportProfileWithFiles(profileId: string): Promise<ProfileBackup> {
    const { exportFiles } = await import('./fileStore');
    return { ...this.exportProfile(profileId), files: await exportFiles(profileId) };
  }

  /** Restaura los PDF del respaldo en el perfil ya restaurado; en sobrescritura reemplaza los que tenía. Devuelve cuántos guardó. */
  public static async restoreFiles(backup: ProfileBackup, profileId: string, mode: 'overwrite' | 'new_profile'): Promise<number> {
    const { importFiles } = await import('./fileStore');
    return importFiles(profileId, backup.files, mode === 'overwrite');
  }

  /**
   * Restaura datos y PDF. En sobrescritura es todo o nada; en un perfil nuevo, si fallan los PDF se conservan
   * los datos (no se destruyó nada) y el motivo llega en `filesError`.
   */
  public static async restore(
    backup: ProfileBackup,
    mode: 'overwrite' | 'new_profile',
    targetProfileId?: string
  ): Promise<{ profile: Profile; counts: Record<string, number>; files: number; filesError?: string }> {
    const { profile, counts, undo } = this.applyBackup(backup, mode, targetProfileId);
    // Sin PDF en el respaldo solo queda borrar los del perfil sobrescrito, y sin indexedDB no hay ninguno.
    if (!backup.files?.length && (mode === 'new_profile' || typeof indexedDB === 'undefined')) {
      return { profile, counts, files: 0 };
    }
    try {
      return { profile, counts, files: await this.restoreFiles(backup, profile.id, mode) };
    } catch (err) {
      const reason = (err as Error).message;
      if (mode === 'new_profile') return { profile, counts, files: 0, filesError: reason };
      const outcome = undo()
        ? 'No se pudieron restaurar los PDF, así que el perfil no cambió'
        : 'No se pudieron restaurar los PDF ni reponer todos los datos anteriores';
      throw new Error(`${outcome}: ${reason}`, { cause: err });
    }
  }

  /**
   * Valida estrictamente que el objeto recibido cumpla con el esquema ProfileBackup.
   */
  public static validateBackup(data: unknown): data is ProfileBackup {
    if (!data || typeof data !== 'object') return false;
    const candidate = data as Record<string, unknown>;

    if (candidate.version !== 1 || typeof candidate.createdAt !== 'string') return false;
    if (!isValidBackupProfile(candidate.profile)) return false;
    if (!hasRequiredBackupArrays(candidate)) return false;
    if (!hasValidBackupLinks(candidate.links as unknown[])) return false;
    return hasValidOptionalBackupFields(candidate);
  }

  /**
   * Restaura un ProfileBackup en el almacenamiento local.
   * - overwrite: reemplaza los datos del profileId destino (o del backup) manteniendo el id.
   * - new_profile: genera un nuevo profileId y clona los datos aisladamente.
   */
  public static restoreProfile(
    backup: ProfileBackup,
    mode: 'overwrite' | 'new_profile',
    targetProfileId?: string
  ): { profile: Profile; counts: Record<string, number> } {
    const { profile, counts } = this.applyBackup(backup, mode, targetProfileId);
    return { profile, counts };
  }

  /** Escribe el respaldo en localStorage, todo o nada, y devuelve además cómo deshacerlo. */
  private static applyBackup(
    backup: ProfileBackup,
    mode: 'overwrite' | 'new_profile',
    targetProfileId?: string
  ): { profile: Profile; counts: Record<string, number>; undo: () => boolean } {
    if (!this.validateBackup(backup)) {
      throw new Error('El archivo de respaldo no tiene un formato válido');
    }

    const destProfileId =
      mode === 'new_profile'
        ? `p-${Date.now()}`
        : targetProfileId || backup.profile.id;

    const restoredProfile: Profile = {
      ...backup.profile,
      id: destProfileId,
      createdAt: mode === 'new_profile' ? new Date().toISOString() : backup.profile.createdAt,
    };

    // Cada colección del respaldo reemplaza la del perfil destino. Las que un respaldo antiguo no trae no se tocan.
    const conPerfil = <T extends { profileId: string }>(items: T[]): T[] =>
      items.map((item) => ({ ...item, profileId: destProfileId }));
    const dominios: Array<[string, unknown]> = [
      ['events', conPerfil(backup.events)],
      ['planner', conPerfil(backup.planner)],
      ['goals', conPerfil(backup.goals)],
      ['todos', conPerfil(backup.todos)],
      ['areas', conPerfil(backup.areas)],
      ['notes', conPerfil(backup.notes)],
      ['folders', conPerfil(backup.folders)],
      ['links', conPerfil(backup.links)],
    ];
    if (backup.habits) dominios.push(['habits', conPerfil(backup.habits)]);
    if (backup.moods) dominios.push(['moods', conPerfil(backup.moods)]);
    if (backup.distractions) dominios.push(['distractions', backup.distractions]);
    if (backup.dailyEnergy) dominios.push(['daily_energy', backup.dailyEnergy]);
    if (backup.dailyFocus) dominios.push(['daily_focus', backup.dailyFocus]);
    const undo = StorageService.snapshotProfile(destProfileId, dominios.map(([dominio]) => dominio));
    const escrito =
      StorageService.saveProfile(restoredProfile) &&
      dominios.every(([dominio, valor]) => StorageService.replaceDomain(destProfileId, dominio, valor));
    if (!escrito) {
      undo();
      throw new Error('No se pudo restaurar el respaldo: almacenamiento local lleno');
    }

    return {
      undo,
      profile: restoredProfile,
      counts: {
        events: backup.events.length,
        planner: backup.planner.length,
        goals: backup.goals.length,
        todos: backup.todos.length,
        areas: backup.areas.length,
        notes: backup.notes.length,
        folders: backup.folders.length,
        links: backup.links.length,
      },
    };
  }
}
