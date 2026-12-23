import { expect, vi } from 'vitest';

const abrir = HTMLDialogElement.prototype.showModal;

/**
 * Responde la confirmación de borrado (src/utils/confirmar.ts) apenas se abre: pulsa el botón real de la
 * acción o el de Cancelar. El espía devuelto recibe el mensaje y el texto del botón de cada pregunta.
 */
export const simularConfirmacion = (acepta: boolean) => {
  const pregunta = vi.fn<(datos: { mensaje: string; boton: string }) => void>();
  vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function responder(this: HTMLDialogElement) {
    abrir.call(this);
    const [cancelar, accion] = this.querySelectorAll('button');
    const mensaje = this.querySelector(`#${this.getAttribute('aria-describedby')}`)?.textContent ?? '';
    pregunta({ mensaje, boton: accion.textContent });
    (acepta ? accion : cancelar).click();
  });
  return pregunta;
};

/** Para comprobar el texto de la confirmación sin depender del resto del diálogo. */
export const conMensaje = (texto: string) => expect.objectContaining({ mensaje: expect.stringContaining(texto) });
