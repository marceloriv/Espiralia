// WCAG 2.4.11: Chrome no desplaza un control que ya asoma en su contenedor, aunque quede cortado o bajo un desvanecido.
// Con el ratón no se mueve nada: el control se correría bajo el puntero.
const traerFoco = (e: FocusEvent) => {
  const control = e.target as Element;
  if (control.matches(':focus-visible')) control.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
};

/** Para el `ref` de una zona con scroll: trae entero a la vista el control que recibe el foco del teclado. */
// Por ref y no como onFocus: la zona agrupa controles, pero no es uno.
export const mostrarFocoDeTeclado = (area: HTMLElement | null) => {
  area?.addEventListener('focusin', traerFoco);
  return () => area?.removeEventListener('focusin', traerFoco);
};
