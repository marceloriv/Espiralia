import { StorageService } from './storage';

/**
 * Pide al navegador que no desaloje los datos. Solo desde un gesto de la persona, porque Firefox pregunta.
 * Sin soporte o con rechazo no pasa nada.
 */
export const requestPersistence = (): void => {
  void navigator.storage?.persist?.().catch(() => {});
};

/** Tras cada descarga correcta de un respaldo: anota la fecha de ese perfil. */
export const recordBackup = (profileId: string): void => {
  StorageService.setLastBackup(profileId, new Date().toISOString());
  requestPersistence();
};
