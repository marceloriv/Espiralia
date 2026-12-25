import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { confirmar } from '../utils/confirmar';
import { useEscapeKey } from '../utils/useEscapeKey';

const dialogo = () => screen.queryByRole('alertdialog');
const boton = (nombre: string) => screen.getByRole('button', { name: nombre });

describe('confirmar', () => {
  afterEach(() => {
    window.dispatchEvent(new PopStateEvent('popstate'));
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('abre un diálogo de alerta con título, mensaje y foco en Cancelar', () => {
    const onConfirm = vi.fn();

    confirmar('¿Eliminar la tarea "A"?', onConfirm);

    expect(screen.getByRole('alertdialog', { name: 'Confirmar' })).toHaveAccessibleDescription('¿Eliminar la tarea "A"?');
    expect(dialogo()).toHaveAttribute('aria-modal', 'true');
    expect(boton('Cancelar')).toHaveFocus();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  // Técnica: tabla de decisión (Cancelar / Escape / navegar / editar la URL).
  it.each([
    ['Cancelar', async () => userEvent.click(boton('Cancelar'))],
    ['Escape', async () => userEvent.keyboard('{Escape}')],
    ['popstate', async () => { window.dispatchEvent(new PopStateEvent('popstate')); }],
    ['hashchange', async () => { window.dispatchEvent(new HashChangeEvent('hashchange')); }],
  ])('se cierra sin ejecutar con %s', async (_caso, accion) => {
    const onConfirm = vi.fn();
    confirmar('¿Eliminar?', onConfirm);

    await accion();

    expect(dialogo()).not.toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('un doble clic confirma una sola vez y el diálogo ya está cerrado al confirmar', async () => {
    const abiertoAlConfirmar: boolean[] = [];
    const onConfirm = vi.fn(() => {
      abiertoAlConfirmar.push(dialogo() !== null);
    });
    confirmar('¿Eliminar?', onConfirm, 'Borrar');

    await userEvent.dblClick(boton('Borrar'));

    expect(onConfirm).toHaveBeenCalledOnce();
    expect(abiertoAlConfirmar).toEqual([false]);
  });

  it('una segunda pregunta cancela la primera sin ejecutarla', async () => {
    const primera = vi.fn();
    const segunda = vi.fn();
    confirmar('¿Primera?', primera);
    confirmar('¿Segunda?', segunda);

    expect(screen.getAllByRole('alertdialog')).toHaveLength(1);
    await userEvent.click(boton('Eliminar'));

    expect(primera).not.toHaveBeenCalled();
    expect(segunda).toHaveBeenCalledOnce();
  });

  it('devuelve el foco a quien la abrió, salvo que onConfirm lo ponga en otro lado', async () => {
    document.body.innerHTML = '<button id="origen">origen</button><input id="destino" />';
    const origen = document.getElementById('origen')!;
    const destino = document.getElementById('destino')!;

    origen.focus();
    confirmar('¿Eliminar?', vi.fn());
    await userEvent.click(boton('Cancelar'));
    expect(origen).toHaveFocus();

    confirmar('¿Eliminar?', () => destino.focus());
    await userEvent.click(boton('Eliminar'));
    expect(destino).toHaveFocus();
  });

  it('muestra como texto el HTML que venga en un nombre', () => {
    confirmar('¿Eliminar "<img src=x onerror=alert(1)>"?', vi.fn());

    expect(dialogo()).toHaveTextContent('<img src=x onerror=alert(1)>');
    expect(document.querySelector('img')).toBeNull();
  });

  // Los modales de debajo escuchan Escape y Tab en window: con la pregunta abierta no deben enterarse.
  it.each([
    ['en un botón del diálogo', () => {}],
    ['en el fondo', () => (document.activeElement as HTMLElement).blur()],
  ])('Escape con el foco %s cierra la pregunta y no el modal de debajo', async (_caso, mover) => {
    const cerrarModal = vi.fn();
    const { unmount } = renderHook(() => useEscapeKey(cerrarModal));
    confirmar('¿Eliminar?', vi.fn());
    mover();

    await userEvent.keyboard('{Escape}');
    expect(dialogo()).not.toBeInTheDocument();
    expect(cerrarModal).not.toHaveBeenCalled();

    // Cerrada la pregunta, el teclado vuelve a llegar al modal.
    await userEvent.keyboard('{Escape}');
    expect(cerrarModal).toHaveBeenCalledOnce();
    unmount();
  });

  it('no deja pasar atajos ni Tab a la página mientras está abierta', async () => {
    const atajo = vi.fn();
    window.addEventListener('keydown', atajo);
    confirmar('¿Eliminar?', vi.fn());

    await userEvent.keyboard('{Control>}k{/Control}/{Tab}');

    expect(atajo).not.toHaveBeenCalled();
    window.removeEventListener('keydown', atajo);
  });
});
