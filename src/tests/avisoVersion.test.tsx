import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AvisoVersion } from '../components/AvisoVersion';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { conMensaje, simularConfirmacion } from './confirmacion';

const HORA = 60 * 60 * 1000;

class Trabajador extends EventTarget {
  postMessage = vi.fn<(mensaje: string) => void>();
}
class Registro extends EventTarget {
  active: Trabajador | null = new Trabajador();
  installing: Trabajador | null = null;
  waiting: Trabajador | null = null;
  update = vi.fn(() => Promise.resolve());
}
class Contenedor extends EventTarget {
  registro = new Registro();
  register = vi.fn((_ruta: string) => Promise.resolve(this.registro));
  getRegistration = () => Promise.resolve(this.registro);
}

let contenedor: Contenedor;
const onReload = vi.fn();
const aviso = () => screen.queryByText('Hay una versión nueva de Espiralia.');
const boton = (nombre: string) => screen.getByRole('button', { name: nombre });

/** Una versión nueva termina de descargarse mientras la app está abierta. */
const llegaVersion = () => {
  const nueva = new Trabajador();
  act(() => {
    contenedor.registro.installing = nueva;
    contenedor.registro.dispatchEvent(new Event('updatefound'));
    contenedor.registro.installing = null;
    contenedor.registro.waiting = nueva;
    nueva.dispatchEvent(new Event('statechange'));
  });
  return nueva;
};
const montar = async () => {
  const vista = render(<AvisoVersion onReload={onReload} />);
  await waitFor(() => expect(contenedor.register).toHaveBeenCalledWith('./sw.js'));
  await act(() => Promise.resolve());
  return vista;
};

beforeEach(() => {
  contenedor = new Contenedor();
  vi.stubGlobal('__SW_ACTIVO__', true);
  Object.defineProperty(navigator, 'serviceWorker', { value: contenedor, configurable: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  onReload.mockClear();
  sessionStorage.clear();
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

describe('AvisoVersion', () => {
  it('no registra nada en desarrollo ni con el service worker retirado', () => {
    vi.stubGlobal('__SW_ACTIVO__', false);
    render(<AvisoVersion onReload={onReload} />);
    expect(contenedor.register).not.toHaveBeenCalled();
  });

  it('en la primera visita no avisa: todavía no había otra versión', async () => {
    contenedor.registro.active = null;
    await montar();
    llegaVersion();
    expect(aviso()).not.toBeInTheDocument();
  });

  it('avisa de una versión nueva sin recargar ni mover el foco', async () => {
    await montar();
    llegaVersion();
    expect(aviso()).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Hay una versión nueva');
    expect(document.body).toHaveFocus();
    expect(onReload).not.toHaveBeenCalled();
  });

  it('avisa también si la versión ya esperaba al abrir', async () => {
    contenedor.registro.waiting = new Trabajador();
    await montar();
    expect(aviso()).toBeInTheDocument();
  });

  it('un cambio de control pedido por otra pestaña no recarga esta', async () => {
    await montar();
    llegaVersion();
    act(() => { contenedor.dispatchEvent(new Event('controllerchange')); });
    expect(onReload).not.toHaveBeenCalled();
  });

  it('«Más tarde» lo oculta el resto de la sesión, también al recargar o si llega otra versión', async () => {
    const { unmount } = await montar();
    llegaVersion();
    await userEvent.click(boton('Más tarde'));
    expect(aviso()).not.toBeInTheDocument();
    llegaVersion();
    expect(aviso()).not.toBeInTheDocument();
    unmount();
    await montar();
    expect(aviso()).not.toBeInTheDocument();
  });

  it('«Actualizar» pregunta antes y, si se cancela, no hace nada', async () => {
    const pregunta = simularConfirmacion(false);
    await montar();
    const nueva = llegaVersion();
    await userEvent.click(boton('Actualizar'));
    expect(pregunta).toHaveBeenCalledWith(conMensaje('se perderá lo que no hayas guardado'));
    expect(nueva.postMessage).not.toHaveBeenCalled();
    expect(onReload).not.toHaveBeenCalled();
    expect(aviso()).toBeInTheDocument();
  });

  it('al confirmar activa la versión y recarga una sola vez, cuando ya tiene el control', async () => {
    simularConfirmacion(true);
    await montar();
    const nueva = llegaVersion();
    await userEvent.click(boton('Actualizar'));
    await waitFor(() => expect(nueva.postMessage).toHaveBeenCalledWith('activar'));
    expect(onReload).not.toHaveBeenCalled();
    act(() => { contenedor.dispatchEvent(new Event('controllerchange')); });
    await waitFor(() => expect(onReload).toHaveBeenCalledTimes(1));
    act(() => { contenedor.dispatchEvent(new Event('controllerchange')); });
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it('si otra pestaña ya la activó, confirmar solo recarga', async () => {
    simularConfirmacion(true);
    await montar();
    llegaVersion();
    contenedor.registro.waiting = null;
    await userEvent.click(boton('Actualizar'));
    await waitFor(() => expect(onReload).toHaveBeenCalledTimes(1));
  });

  it('si no se activa en 4 s no recarga y dice cómo terminar', async () => {
    simularConfirmacion(true);
    await montar();
    llegaVersion();
    vi.useFakeTimers();
    fireEvent.click(boton('Actualizar'));
    await act(() => vi.advanceTimersByTimeAsync(4000));
    expect(screen.getByRole('status')).toHaveTextContent('Cierra todas las pestañas de Espiralia');
    expect(onReload).not.toHaveBeenCalled();
    fireEvent.click(boton('Entendido'));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  // Técnica: valores límite (una hora desde la última revisión).
  it('al volver a la pestaña busca versiones nuevas como mucho una vez por hora', async () => {
    const ahora = vi.spyOn(Date, 'now').mockReturnValue(HORA);
    await montar();
    ahora.mockReturnValue(2 * HORA - 1);
    fireEvent(document, new Event('visibilitychange'));
    expect(contenedor.registro.update).not.toHaveBeenCalled();
    ahora.mockReturnValue(2 * HORA);
    fireEvent(document, new Event('visibilitychange'));
    fireEvent(document, new Event('visibilitychange'));
    expect(contenedor.registro.update).toHaveBeenCalledTimes(1);
  });

  it('«Recargar» de la pantalla de error activa la versión que espera: puede traer el arreglo', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const nueva = new Trabajador();
    contenedor.registro.waiting = nueva;
    const Bomba = (): never => { throw new Error('fallo'); };
    render(<ErrorBoundary><Bomba /></ErrorBoundary>);
    fireEvent.click(boton('Recargar'));
    await waitFor(() => expect(nueva.postMessage).toHaveBeenCalledWith('activar'));
  });
});
