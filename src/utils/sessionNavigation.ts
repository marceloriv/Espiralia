import { createContext, use, useCallback, useEffect, useRef, useState } from 'react';
import type { SetStateAction } from 'react';
import type { PendingJump, SessionViewFilters } from '../types';

export type SetViewFilterFn = <K extends keyof SessionViewFilters>(
  view: K,
  nextOrUpdater: SetStateAction<NonNullable<SessionViewFilters[K]>>,
  getFallback: () => NonNullable<SessionViewFilters[K]>,
) => void;

export interface SessionNavContextValue {
  filters: SessionViewFilters;
  pendingJump: PendingJump | null;
  setViewFilter: SetViewFilterFn;
  setPendingJump: (jump: Omit<PendingJump, 'nonce'>) => void;
  clearPendingJump: () => void;
  resetFilters: () => void;
}

export const SessionNavContext = createContext<SessionNavContextValue | null>(null);

export interface SessionNavigationControls {
  pendingJump: PendingJump | null;
  setPendingJump: (jump: Omit<PendingJump, 'nonce'>) => void;
  clearPendingJump: () => void;
  resetFilters: () => void;
}

/** Expone los controles de salto en memoria, o `null` cuando el árbol se monta sin `SessionNavProvider`. */
export const useSessionNavigation = (): SessionNavigationControls | null => {
  const ctx = use(SessionNavContext);
  if (!ctx) return null;
  return {
    pendingJump: ctx.pendingJump,
    setPendingJump: ctx.setPendingJump,
    clearPendingJump: ctx.clearPendingJump,
    resetFilters: ctx.resetFilters,
  };
};

/** Estado de filtros persistido en memoria durante la sesión del perfil, con respaldo local estable en tests aislados. */
export const useSessionFilter = <K extends keyof SessionViewFilters>(
  view: K,
  initialState: () => NonNullable<SessionViewFilters[K]>,
): readonly [
  NonNullable<SessionViewFilters[K]>,
  (nextOrUpdater: SetStateAction<NonNullable<SessionViewFilters[K]>>) => void,
] => {
  const sessionNav = use(SessionNavContext);
  const [fallbackState, setFallbackState] = useState(initialState);
  const initialStateRef = useRef(initialState);

  useEffect(() => {
    initialStateRef.current = initialState;
  });

  const setViewFilter = sessionNav?.setViewFilter;
  const setFilter = useCallback(
    (nextOrUpdater: SetStateAction<NonNullable<SessionViewFilters[K]>>) => {
      if (!setViewFilter) {
        setFallbackState(nextOrUpdater);
        return;
      }
      setViewFilter(view, nextOrUpdater, () => initialStateRef.current());
    },
    [setViewFilter, view],
  );

  const currentValue = sessionNav ? (sessionNav.filters[view] ?? fallbackState) : fallbackState;
  return [currentValue, setFilter] as const;
};
