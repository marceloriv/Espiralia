import styles from '../components/common/Confirmacion.module.css';

let cancelarAbierta: (() => void) | null = null;
let serie = 0;

const nodo = <K extends keyof HTMLElementTagNameMap>(etiqueta: K, clase: string, texto?: string) => {
  const el = document.createElement(etiqueta);
  el.className = clase;
  // Siempre textContent: el mensaje lleva nombres escritos por la persona.
  if (texto !== undefined) el.textContent = texto;
  return el;
};

/**
 * Confirmación antes de un borrado: un <dialog> nativo modal que vive fuera de React.
 * Solo `onConfirm` borra; Cancelar, Escape, cambiar de ruta u otra pregunta la descartan.
 */
export const confirmar = (mensaje: string, onConfirm: () => void, boton = 'Eliminar') => {
  cancelarAbierta?.();

  serie += 1;
  const dialogo = nodo('dialog', styles.dialogo);
  const titulo = nodo('h2', styles.titulo, 'Confirmar');
  const texto = nodo('p', styles.mensaje, mensaje);
  const acciones = nodo('div', styles.acciones);
  const cancelar = nodo('button', styles.cancelar, 'Cancelar');
  const accion = nodo('button', styles.accion, boton);
  titulo.id = `confirmar-titulo-${serie}`;
  texto.id = `confirmar-mensaje-${serie}`;
  cancelar.type = 'button';
  accion.type = 'button';
  dialogo.setAttribute('role', 'alertdialog');
  dialogo.setAttribute('aria-modal', 'true');
  dialogo.setAttribute('aria-labelledby', titulo.id);
  dialogo.setAttribute('aria-describedby', texto.id);
  acciones.append(cancelar, accion);
  dialogo.append(titulo, texto, acciones);

  let abierta = true;
  // Devuelve si esta llamada fue la que la cerró: así un doble clic confirma una sola vez.
  const cerrar = () => {
    if (!abierta) return false;
    abierta = false;
    cancelarAbierta = null;
    window.removeEventListener('keydown', alTeclear, true);
    window.removeEventListener('popstate', cerrar);
    window.removeEventListener('hashchange', cerrar);
    dialogo.close();
    dialogo.remove();
    return true;
  };
  // En captura sobre window: los modales de debajo y Ctrl+K escuchan ahí y no deben enterarse, aunque el foco
  // haya quedado en el fondo. Enter, Espacio y Tab conservan su efecto nativo dentro del diálogo.
  const alTeclear = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.key !== 'Escape') return;
    e.preventDefault();
    cerrar();
  };

  cancelar.addEventListener('click', cerrar);
  // Se cierra antes de confirmar para que el foco que ponga onConfirm mande sobre la devolución nativa.
  accion.addEventListener('click', () => {
    if (cerrar()) onConfirm();
  });
  // Cierres que no pasan por aquí (p. ej. el gesto "atrás" del sistema sobre el diálogo).
  dialogo.addEventListener('close', cerrar);
  window.addEventListener('keydown', alTeclear, true);
  window.addEventListener('popstate', cerrar);
  window.addEventListener('hashchange', cerrar);

  cancelarAbierta = cerrar;
  document.body.append(dialogo);
  dialogo.showModal();
  cancelar.focus();
};
