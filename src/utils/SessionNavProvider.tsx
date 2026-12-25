import React, { useCallback, useMemo, useRef, useState } from 'react';
import type { PendingJump, SessionViewFilters } from '../types';
import { SessionNavContext } from './sessionNavigation';
import type { SetViewFilterFn } from './sessionNavigation';

interface SessionNavProviderProps {
  children: React.ReactNode;
}

/** Proveedor en memoria para filtros y saltos de navegación por sesión de perfil. */
export const SessionNavProvider: React.FC<SessionNavProviderProps> = ({ children }) => {
  const [filters, setFilters] = useState<SessionViewFilters>({});
  const [jumpState, setJumpState] = useState<PendingJump | null>(null);
  const nonceRef = useRef(0);

  const setViewFilter = useCallback<SetViewFilterFn>((view, nextOrUpdater, getFallback) => {
    setFilters((prev) => {
      const base = prev[view] ?? getFallback();
      const resolved = typeof nextOrUpdater === 'function' ? nextOrUpdater(base) : nextOrUpdater;
      return { ...prev, [view]: resolved };
    });
  }, []);

  const setPendingJump = useCallback((jump: Omit<PendingJump, 'nonce'>) => {
    nonceRef.current += 1;
    setJumpState({ ...jump, nonce: nonceRef.current });
  }, []);

  const clearPendingJump = useCallback(() => {
    setJumpState(null);
  }, []);

  const resetFilters = useCallback(() => {
    setFilters({});
    setJumpState(null);
  }, []);

  const value = useMemo(
    () => ({
      filters,
      pendingJump: jumpState,
      setViewFilter,
      setPendingJump,
      clearPendingJump,
      resetFilters,
    }),
    [filters, jumpState, setViewFilter, setPendingJump, clearPendingJump, resetFilters],
  );

  return <SessionNavContext value={value}>{children}</SessionNavContext>;
};
