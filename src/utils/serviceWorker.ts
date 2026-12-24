/** Lo define scripts/serviceWorker.ts: falso en desarrollo y con el service worker retirado. */
declare const __SW_ACTIVO__: boolean;

const ENTRE_REVISIONES = 60 * 60 * 1000;
const PLAZO_DE_ACTIVACION = 4000;

/** Registra `sw.js` cuando la página termina de cargar y llama a `avisar` si hay una versión nueva esperando. */
export const vigilarVersion = (avisar: () => void): (() => void) => {
  const cierre = new AbortController();
  const { signal } = cierre;

  const registrar = async () => {
    const registro = await navigator.serviceWorker.register('./sw.js');
    // En la primera visita no hay una versión activa que reemplazar.
    const revisar = () => {
      if (!signal.aborted && registro.waiting && registro.active) avisar();
    };
    const seguir = () => registro.installing?.addEventListener('statechange', revisar, { signal });
    revisar();
    seguir();
    registro.addEventListener('updatefound', seguir, { signal });

    // El navegador ya busca cambios al abrir la app; esto cubre una pestaña que queda abierta días.
    let ultima = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || Date.now() - ultima < ENTRE_REVISIONES) return;
      ultima = Date.now();
      registro.update().catch(() => {
        // Sin red: se vuelve a intentar en la próxima revisión.
      });
    }, { signal });
  };
  const iniciar = () => {
    registrar().catch(() => {
      // Sin service worker (navegación privada, permisos) la app funciona igual mientras haya conexión.
    });
  };

  if (__SW_ACTIVO__ && 'serviceWorker' in navigator) {
    if (document.readyState === 'complete') iniciar();
    else window.addEventListener('load', iniciar, { once: true, signal });
  }
  return () => cierre.abort();
};

/**
 * Activa la versión que espera. Devuelve si ya se puede recargar. No recarga: `controllerchange` llega a todas las
 * pestañas y solo debe recargar la que lo pidió.
 */
export const activarVersion = async (): Promise<boolean> => {
  if (!('serviceWorker' in navigator)) return true;
  const espera = (await navigator.serviceWorker.getRegistration())?.waiting;
  if (!espera) return true;
  return new Promise(resolve => {
    const plazo = setTimeout(() => resolve(false), PLAZO_DE_ACTIVACION);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      clearTimeout(plazo);
      resolve(true);
    }, { once: true });
    espera.postMessage('activar');
  });
};
