import React, { useEffect, useRef, useState } from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SessionNavProvider } from '../utils/SessionNavProvider';
import { useSessionFilter, useSessionNavigation } from '../utils/sessionNavigation';
import { useTargetLanding } from '../utils/useTargetLanding';
import { runWithSuppressedDialogFocusRestore, useDialogFocus } from '../utils/useDialogFocus';
import { flushViewUpdate } from '../utils/pageTurn';

const FilterHarness: React.FC<{ onSetterRef?: (fn: unknown) => void }> = ({ onSetterRef }) => {
  const [filter, setFilter] = useSessionFilter('todo', () => ({
    selectedAreaId: 'todas',
    filterStatus: 'todas' as const,
  }));
  const nav = useSessionNavigation();
  // Sin dependencias: corre tras cada render confirmado, para ver si el setter cambia de identidad.
  useEffect(() => {
    onSetterRef?.(setFilter);
  });

  return (
    <div>
      <span data-testid="todo-area">{filter.selectedAreaId}</span>
      <span data-testid="todo-status">{filter.filterStatus}</span>
      <span data-testid="jump-id">{nav?.pendingJump?.entityId ?? 'none'}</span>
      <button
        type="button"
        onClick={() => setFilter((prev) => ({ ...prev, selectedAreaId: 'area-1' }))}
      >
        Cambiar área
      </button>
      <button
        type="button"
        onClick={() =>
          nav?.setPendingJump({ targetView: 'todo', entityType: 'todo', entityId: 't-1' })
        }
      >
        Fijar salto
      </button>
      <button type="button" onClick={() => nav?.resetFilters()}>
        Resetear filtros
      </button>
    </div>
  );
};

describe('SessionNavProvider y sessionNavigation', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('aísla estado por key={profileId} sin usar sessionStorage ni localStorage', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <SessionNavProvider key="p1">
        <FilterHarness />
      </SessionNavProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Cambiar área' }));
    await user.click(screen.getByRole('button', { name: 'Fijar salto' }));
    expect(screen.getByTestId('todo-area')).toHaveTextContent('area-1');
    expect(screen.getByTestId('jump-id')).toHaveTextContent('t-1');
    expect(sessionStorage).toHaveLength(0);

    rerender(
      <SessionNavProvider key="p2">
        <FilterHarness />
      </SessionNavProvider>,
    );

    expect(screen.getByTestId('todo-area')).toHaveTextContent('todas');
    expect(screen.getByTestId('jump-id')).toHaveTextContent('none');
  });

  it('mantiene setFilter referencialmente estable cuando cambian filtros o pendingJump', async () => {
    const user = userEvent.setup();
    const refs: unknown[] = [];
    render(
      <SessionNavProvider key="p1">
        <FilterHarness onSetterRef={(fn) => refs.push(fn)} />
      </SessionNavProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Cambiar área' }));
    await user.click(screen.getByRole('button', { name: 'Fijar salto' }));

    expect(refs.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < refs.length; i += 1) {
      expect(refs[i]).toBe(refs[0]);
    }
  });

  it('opera con fallbackState estable sin Provider y resetea filtros en resetFilters()', async () => {
    const user = userEvent.setup();
    const isolated = render(<FilterHarness />);
    expect(screen.getByTestId('todo-area')).toHaveTextContent('todas');
    expect(screen.getByTestId('jump-id')).toHaveTextContent('none');
    await user.click(screen.getByRole('button', { name: 'Cambiar área' }));
    expect(screen.getByTestId('todo-area')).toHaveTextContent('area-1');
    isolated.unmount();

    render(
      <SessionNavProvider key="p1">
        <FilterHarness />
      </SessionNavProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Cambiar área' }));
    await user.click(screen.getByRole('button', { name: 'Fijar salto' }));
    await user.click(screen.getByRole('button', { name: 'Resetear filtros' }));
    expect(screen.getByTestId('todo-area')).toHaveTextContent('todas');
    expect(screen.getByTestId('jump-id')).toHaveTextContent('none');
  });
});

describe('useTargetLanding y useDialogFocus', () => {
  it('limpia pendingJump sin enfocar cuando el destino no existe y enfoca sin scrollIntoView si no existe en jsdom', async () => {
    const user = userEvent.setup();
    const LandingHarness: React.FC<{ existingIds: string[] }> = ({ existingIds }) => {
      const containerRef = useRef<HTMLDivElement>(null);
      const nav = useSessionNavigation();
      const { isPinned, landNonce } = useTargetLanding({
        view: 'todo',
        entityTypes: ['todo'],
        ready: true,
        exists: (jump) => existingIds.includes(jump.entityId),
        onBeforeLand: vi.fn(),
        containerRef,
      });

      return (
        <div ref={containerRef}>
          <span data-testid="nonce">{landNonce}</span>
          <span data-testid="jump">{nav?.pendingJump?.entityId ?? 'none'}</span>
          <span data-testid="pinned">{isPinned('todo', 't-ok') ? 'yes' : 'no'}</span>
          <div data-focus-id="todo:t-ok" tabIndex={-1}>
            Item válido
          </div>
          <button
            type="button"
            onClick={() =>
              nav?.setPendingJump({ targetView: 'todo', entityType: 'todo', entityId: 't-missing' })
            }
          >
            Saltar inexistente
          </button>
          <button
            type="button"
            onClick={() =>
              nav?.setPendingJump({ targetView: 'todo', entityType: 'todo', entityId: 't-ok' })
            }
          >
            Saltar válido
          </button>
        </div>
      );
    };

    render(
      <SessionNavProvider key="p1">
        <LandingHarness existingIds={['t-ok']} />
      </SessionNavProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Saltar inexistente' }));
    await waitFor(() => expect(screen.getByTestId('jump')).toHaveTextContent('none'));
    expect(screen.getByTestId('nonce')).toHaveTextContent('0');

    await user.click(screen.getByRole('button', { name: 'Saltar válido' }));
    await waitFor(() => expect(screen.getByTestId('pinned')).toHaveTextContent('yes'));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByText('Item válido')));
    expect(screen.getByText('Item válido')).toHaveAttribute('data-landing-highlight', 'true');
  });

  it('suprime retorno de foco solo dentro de runWithSuppressedDialogFocusRestore incluso con llamadas anidadas', () => {
    const DialogChild: React.FC = () => {
      const ref = useDialogFocus(true);
      return (
        <dialog open>
          <div ref={ref}>
            <button type="button">Dentro</button>
          </div>
        </dialog>
      );
    };

    const Wrapper: React.FC = () => {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            Abrir
          </button>
          {open && <DialogChild />}
          <button
            type="button"
            onClick={() =>
              runWithSuppressedDialogFocusRestore(() => {
                runWithSuppressedDialogFocusRestore(() => {});
                flushViewUpdate(() => setOpen(false));
              })
            }
          >
            Cerrar suprimido
          </button>
          <button type="button" onClick={() => flushViewUpdate(() => setOpen(false))}>
            Cerrar normal
          </button>
        </div>
      );
    };

    render(<Wrapper />);
    const abrir = screen.getByRole('button', { name: 'Abrir' });
    act(() => {
      abrir.focus();
      abrir.click();
    });
    expect(screen.getByRole('button', { name: 'Dentro' })).toHaveFocus();

    act(() => {
      screen.getByRole('button', { name: 'Cerrar suprimido' }).click();
    });
    expect(abrir).not.toHaveFocus();

    act(() => {
      abrir.focus();
      abrir.click();
    });
    act(() => {
      screen.getByRole('button', { name: 'Cerrar normal' }).click();
    });
    expect(abrir).toHaveFocus();
  });
});

describe('useTargetLanding mientras la vista sigue creciendo', () => {
  let crecer: () => void;
  let conectado: boolean;

  beforeEach(() => {
    conectado = false;
    crecer = () => {};
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          crecer = () => {
            if (conectado) callback();
          };
        }
        observe() {
          conectado = true;
          crecer();
        }
        disconnect() {
          conectado = false;
        }
      },
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const GrowHarness: React.FC = () => {
    const containerRef = useRef<HTMLDivElement>(null);
    const nav = useSessionNavigation();
    useTargetLanding({
      view: 'todo',
      entityTypes: ['todo'],
      ready: true,
      exists: () => true,
      onBeforeLand: vi.fn(),
      containerRef,
    });
    return (
      <div ref={containerRef} data-testid="vista">
        <div data-focus-id="todo:t-ok" tabIndex={-1}>
          Destino
        </div>
        <button
          type="button"
          onClick={() => nav?.setPendingJump({ targetView: 'todo', entityType: 'todo', entityId: 't-ok' })}
        >
          Saltar
        </button>
      </div>
    );
  };

  const aterrizar = async () => {
    render(
      <SessionNavProvider key="p1">
        <GrowHarness />
      </SessionNavProvider>,
    );
    let alto = 100;
    const vista = screen.getByTestId('vista');
    vista.getBoundingClientRect = () => ({ height: alto }) as DOMRect;
    const destino = screen.getByText('Destino');
    const scroll = vi.fn();
    destino.scrollIntoView = scroll;
    fireEvent.click(screen.getByRole('button', { name: 'Saltar' }));
    await waitFor(() => expect(destino).toHaveAttribute('data-landing-highlight', 'true'));
    return {
      destino,
      scroll,
      crecerVista: () => {
        alto += 100;
        act(() => crecer());
      },
    };
  };

  it('repite el desplazamiento solo cuando la vista cambia de alto', async () => {
    const { destino, scroll, crecerVista } = await aterrizar();
    expect(scroll).toHaveBeenCalledTimes(1);

    crecerVista();

    expect(scroll).toHaveBeenCalledTimes(2);
    expect(scroll.mock.calls[1]).toEqual(scroll.mock.calls[0]);
    expect(destino).toHaveFocus();
  });

  // Técnica: tabla de decisión (quién termina el reajuste).
  it.each([
    ['wheel', () => fireEvent.wheel(window)],
    ['touchmove', () => fireEvent.touchMove(window)],
    ['pointerdown', () => fireEvent.pointerDown(window)],
    ['keydown', () => fireEvent.keyDown(window)],
    ['2500 ms', () => act(() => { vi.advanceTimersByTime(2500); })],
  ])('deja de reajustar tras %s', async (_nombre, interrumpir) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { scroll, crecerVista } = await aterrizar();

    interrumpir();
    crecerVista();

    expect(scroll).toHaveBeenCalledTimes(1);
  });
});
