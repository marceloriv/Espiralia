import { startTransition } from 'react';
import { flushSync } from 'react-dom';

let currentTurn: ViewTransition | null = null;

/**
 * Pasar la página (DESIGN.md §0.7): al cambiar de vista, el contenido entra con la View Transitions API
 * y `startTransition` nativo de React para render concurrente suave sin bloquear la interfaz.
 * Es una mejora progresiva: sin soporte del navegador o con `prefers-reduced-motion` el cambio es inmediato.
 * `flushSync` hace que React pinte la vista nueva dentro de la transición, no después.
 */
export function turnPage(update: () => void): void {
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!('startViewTransition' in document) || reduceMotion) {
    startTransition(update);
    return;
  }
  // El nombre `pagina` solo existe mientras dura la transición: un view-transition-name permanente crea un
  // contexto de apilamiento que deja los modales del contenido por debajo de las barras.
  const root = document.documentElement;
  root.setAttribute('data-page-turn', '');
  const transition = document.startViewTransition(() => {
    // eslint-disable-next-line @eslint-react/dom-no-flush-sync -- Requerido por View Transitions API para capturar el nuevo DOM dentro del callback.
    flushSync(() => {
      startTransition(update);
    });
  });
  currentTurn = transition;
  // Si otra página ya empezó a pasar, el atributo es suyo. `finished` puede rechazarse.
  const release = () => {
    if (currentTurn === transition) root.removeAttribute('data-page-turn');
  };
  void transition.finished.then(release, release);
}

/** Ejecuta una actualización síncrona de DOM (cerrar diálogos antes de `turnPage()` o aplicar aterrizajes). */
export function flushViewUpdate(fn: () => void): void {
  // eslint-disable-next-line @eslint-react/dom-no-flush-sync -- Requerido para desmontar diálogos antes de startViewTransition y aplicar aterrizajes síncronos.
  flushSync(fn);
}
