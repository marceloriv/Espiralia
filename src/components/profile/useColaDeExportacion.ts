import { useRef, useState } from 'react';
import { sileo } from 'sileo';
import type { Profile } from '../../types';
import { isPinProtected } from '../../services/pinHash';
import { VaultService } from '../../services/vaultService';
import { recordBackup } from '../../services/backupRecord';
import { downloadFile } from '../../utils/downloadFile';

/** Exportación desde el acceso: los perfiles sin PIN salen al momento y los protegidos esperan el suyo, de uno en uno. */
export const useColaDeExportacion = () => {
  const [queue, setQueue] = useState<Profile[]>([]);
  const downloadedRef = useRef(false);

  // Un archivo por perfil, en el mismo formato que importa la bóveda del cuaderno (VaultModal).
  const download = async (targets: Profile[]) => {
    // Los respaldos se leen en paralelo (cada perfil es independiente) y se descargan después, en el orden de la lista.
    // Con los PDF de Carpetas si IndexedDB responde; si no, el respaldo de ese perfil sale igual sin ellos.
    const backups = await Promise.all(
      targets.map(p => VaultService.exportProfileWithFiles(p.id).catch(() => VaultService.exportProfile(p.id))),
    );
    targets.forEach((p, i) => {
      downloadFile(JSON.stringify(backups[i], null, 2), VaultService.backupFilename(p.name, 'json'), 'application/json');
      recordBackup(p.id);
    });
    if (targets.length > 0) downloadedRef.current = true;
  };

  const announce = () => {
    if (!downloadedRef.current) return;
    sileo.success({ title: 'Respaldo exportado', description: 'Restáuralo desde dentro del cuaderno, en Bóveda Offline.' });
  };

  const enqueue = (next: Profile[]) => {
    setQueue(next);
    if (next.length === 0) announce();
  };

  const start = async (profiles: Profile[]) => {
    downloadedRef.current = false;
    // Si los libres fallan se avisa, pero los protegidos igual se piden.
    await download(profiles.filter(p => !isPinProtected(p))).catch(() => sileo.error({ title: 'No se pudo exportar el respaldo' }));
    enqueue(profiles.filter(isPinProtected));
  };

  /** Pasa al siguiente protegido. Devuelve false si ya no queda ninguno. */
  const next = () => {
    enqueue(queue.slice(1));
    return queue.length > 1;
  };

  return { queue, start, next, download };
};
