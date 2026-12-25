import React, { useEffect, useState } from 'react';
import { confirmar } from '../utils/confirmar';
import { activarVersion, vigilarVersion } from '../utils/serviceWorker';
import styles from './AvisoVersion.module.css';

const MAS_TARDE = 'espiralia_version_mas_tarde';

const TEXTOS = {
  oculto: '',
  disponible: 'Hay una versión nueva de Espiralia.',
  activando: 'Actualizando…',
  sinActivar: 'No se pudo actualizar ahora. Cierra todas las pestañas de Espiralia y vuelve a abrirla.',
};

interface AvisoVersionProps {
  onReload?: () => void;
}

/** Aviso de versión nueva. Nunca recarga por su cuenta: los borradores viven en memoria (DESIGN.md §7.9). */
export const AvisoVersion: React.FC<AvisoVersionProps> = ({ onReload = () => window.location.reload() }) => {
  const [estado, setEstado] = useState<keyof typeof TEXTOS>('oculto');

  useEffect(() => vigilarVersion(() => {
    if (!sessionStorage.getItem(MAS_TARDE)) setEstado('disponible');
  }), []);

  const activar = async () => {
    setEstado('activando');
    if (await activarVersion()) onReload();
    else setEstado('sinActivar');
  };

  const cerrar = () => {
    sessionStorage.setItem(MAS_TARDE, '1');
    setEstado('oculto');
    // El botón pulsado desaparece: el foco vuelve al contenido en vez de perderse.
    document.getElementById('main-content')?.focus();
  };

  const visible = estado !== 'oculto';
  return (
    <div className={visible ? styles.aviso : undefined} data-aviso-version={visible ? '' : undefined}>
      {/* Siempre montado: un lector de pantalla solo anuncia los cambios de una región que ya existía. */}
      <output aria-live="polite" className={styles.texto}>{TEXTOS[estado]}</output>
      {estado === 'sinActivar' && (
        <button type="button" className={styles.secundario} onClick={cerrar}>Entendido</button>
      )}
      {(estado === 'disponible' || estado === 'activando') && (
        <div className={styles.acciones}>
          <button type="button" className={styles.secundario} onClick={cerrar} disabled={estado === 'activando'}>
            Más tarde
          </button>
          <button
            type="button"
            className={styles.primario}
            disabled={estado === 'activando'}
            onClick={() => confirmar('Se recargará esta página y se perderá lo que no hayas guardado.', () => { void activar(); }, 'Actualizar')}
          >
            Actualizar
          </button>
        </div>
      )}
    </div>
  );
};
