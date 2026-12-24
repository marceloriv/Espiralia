import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

let suppressFocusRestore = false;

/** Suprime temporalmente la devolución de foco al disparador durante cierres síncronos previos a una navegación. */
export function runWithSuppressedDialogFocusRestore(fn: () => void): void {
  const prev = suppressFocusRestore;
  suppressFocusRestore = true;
  try {
    fn();
  } finally {
    suppressFocusRestore = prev;
  }
}

/** Foco al montar un campo que el usuario acaba de revelar; equivale a `autoFocus` sin enfocar al cargar la página. */
export const focusOnMount = (node: HTMLElement | null) => node?.focus();

/**
 * Foco de un diálogo (WCAG 2.4.3): al abrirse lleva el foco a su primer control, salvo que el diálogo ya lo
 * haya enfocado, mantiene Tab y Mayús+Tab dentro de él (coherente con `aria-modal`) y al cerrarse lo devuelve
 * al elemento que lo tenía. Hay que llamarlo antes de los efectos
 * del diálogo para que un foco propio (por ejemplo, un campo de texto) se imponga. `active` sirve a los
 * diálogos que siguen montados mientras están cerrados.
 */
export const useDialogFocus = (active = true) => {
  const ref = useRef<HTMLDivElement>(null);
  const shouldSuppressRef = useRef(false);
  // El disparador se lee en el render que abre el diálogo, antes de que `autoFocus` o un efecto muevan el foco
  // dentro. Un diálogo siempre montado lo relee cada vez que `active` pasa a true.
  const [opener, setOpener] = useState(() => document.activeElement);
  const [wasActive, setWasActive] = useState(active);
  if (wasActive !== active) {
    setWasActive(active);
    if (active) setOpener(document.activeElement);
  }

  useLayoutEffect(() => {
    if (!active) return;
    shouldSuppressRef.current = false;
    return () => {
      shouldSuppressRef.current = suppressFocusRestore;
    };
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const node = ref.current;
    const focusedInside = !!node?.contains(document.activeElement);
    const previous = (focusedInside ? opener : document.activeElement) as HTMLElement | null;
    if (node && !focusedInside) (node.querySelector<HTMLElement>(FOCUSABLE) ?? node).focus();

    const trapTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !node) return;
      const items = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const first = items[0] ?? node;
      const last = items[items.length - 1] ?? node;
      const current = document.activeElement;
      if (e.shiftKey && (current === first || !node.contains(current))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (current === last || !node.contains(current))) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', trapTab);
    return () => {
      window.removeEventListener('keydown', trapTab);
      if (!shouldSuppressRef.current && previous?.isConnected) previous.focus();
    };
  }, [active, opener]);

  return ref;
};
