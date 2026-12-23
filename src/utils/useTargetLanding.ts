import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';
import type { NavigationTargetType, PendingJump, ViewType } from '../types';
import { flushViewUpdate } from './pageTurn';
import { useSessionNavigation } from './sessionNavigation';
import { runWithSuppressedDialogFocusRestore } from './useDialogFocus';

export interface PinnedTarget {
  entityType: NavigationTargetType;
  entityId: string;
}

export interface UseTargetLandingOptions {
  view: ViewType;
  entityTypes: NavigationTargetType[];
  ready: boolean;
  exists: (jump: PendingJump) => boolean;
  onBeforeLand: (jump: PendingJump) => void;
  containerRef: React.RefObject<HTMLElement | null>;
}

export interface UseTargetLandingResult {
  pinnedTarget: PinnedTarget | null;
  isPinned: (entityType: NavigationTargetType, entityId: string) => boolean;
  clearPinnedTarget: () => void;
  landNonce: number;
}

const HIGHLIGHT_ATTR = 'data-landing-highlight';
const HIGHLIGHT_DURATION_MS = 2500;

const findFocusTarget = (container: HTMLElement | null, targetKey: string): HTMLElement | null => {
  const nodes = container?.querySelectorAll<HTMLElement>('[data-focus-id]') ?? [];
  for (const node of nodes) {
    if (node.getAttribute('data-focus-id') === targetKey) {
      return node;
    }
  }
  return null;
};

/** Repite el desplazamiento mientras la vista cambie de alto: FullCalendar sigue creciendo tras el primero. */
const followGrowth = (container: HTMLElement | null, scroll: () => void): (() => void) => {
  if (!container || typeof ResizeObserver !== 'function') return () => {};
  // El observador avisa al empezar a observar: comparar el alto evita reiniciar el desplazamiento en curso.
  let height = container.getBoundingClientRect().height;
  const observer = new ResizeObserver(() => {
    const next = container.getBoundingClientRect().height;
    if (next === height) return;
    height = next;
    scroll();
  });
  // Si la persona desplaza, el reajuste no debe devolverla al elemento.
  const stop = () => {
    observer.disconnect();
    window.removeEventListener('wheel', stop);
    window.removeEventListener('touchmove', stop);
  };
  observer.observe(container);
  window.addEventListener('wheel', stop, { passive: true });
  window.addEventListener('touchmove', stop, { passive: true });
  return stop;
};

const attachLandingHighlight = (el: HTMLElement, stopFollowing: () => void): (() => void) => {
  el.setAttribute(HIGHLIGHT_ATTR, 'true');
  const removeHighlight = () => {
    stopFollowing();
    window.clearTimeout(timerId);
    window.removeEventListener('pointerdown', removeHighlight);
    window.removeEventListener('keydown', removeHighlight);
    el.removeAttribute(HIGHLIGHT_ATTR);
  };
  const timerId = window.setTimeout(removeHighlight, HIGHLIGHT_DURATION_MS);
  window.addEventListener('pointerdown', removeHighlight, { once: true });
  window.addEventListener('keydown', removeHighlight, { once: true });
  return removeHighlight;
};

/** Coordina el aterrizaje, revelación temporal, desplazamiento y foco desde `pendingJump`. */
export const useTargetLanding = ({
  view,
  entityTypes,
  ready,
  exists,
  onBeforeLand,
  containerRef,
}: UseTargetLandingOptions): UseTargetLandingResult => {
  const sessionNav = useSessionNavigation();
  const pendingJump = sessionNav?.pendingJump ?? null;
  const clearPendingJump = sessionNav?.clearPendingJump;

  const [pinnedTarget, setPinnedTarget] = useState<PinnedTarget | null>(null);
  const [pendingLanding, setPendingLanding] = useState<PinnedTarget | null>(null);
  const [landNonce, setLandNonce] = useState(0);

  const entityTypesRef = useRef(entityTypes);
  const existsRef = useRef(exists);
  const onBeforeLandRef = useRef(onBeforeLand);
  const highlightCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    entityTypesRef.current = entityTypes;
    existsRef.current = exists;
    onBeforeLandRef.current = onBeforeLand;
  });

  const clearHighlight = useCallback(() => {
    highlightCleanupRef.current?.();
    highlightCleanupRef.current = null;
  }, []);

  useEffect(() => clearHighlight, [clearHighlight]);

  // Fase 1: consume el salto de forma asíncrona segura para oxlint y alinea el estado de vista síncronamente.
  useEffect(() => {
    if (!pendingJump || pendingJump.targetView !== view || !ready || !clearPendingJump) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const isSupported = entityTypesRef.current.includes(pendingJump.entityType);
      const itemExists = isSupported && existsRef.current(pendingJump);
      if (!itemExists) {
        setPinnedTarget(null);
        clearPendingJump();
        return;
      }
      const target: PinnedTarget = {
        entityType: pendingJump.entityType,
        entityId: pendingJump.entityId,
      };
      const applyLanding = () => {
        onBeforeLandRef.current(pendingJump);
        setPendingLanding(target);
        setPinnedTarget(target);
        setLandNonce((n) => n + 1);
      };
      runWithSuppressedDialogFocusRestore(() => flushViewUpdate(applyLanding));
      clearPendingJump();
    });
    return () => {
      cancelled = true;
    };
  }, [pendingJump, ready, view, clearPendingJump]);

  // Fase 2: tras el montaje efectivo, desplaza, resalta temporalmente y enfoca el nodo destino.
  useEffect(() => {
    if (!pendingLanding) return;
    let cancelled = false;
    const frameId = requestAnimationFrame(() => {
      if (cancelled) return;
      const targetKey = `${pendingLanding.entityType}:${pendingLanding.entityId}`;
      const el = findFocusTarget(containerRef.current, targetKey);
      setPendingLanding(null);
      if (!el) return;

      clearHighlight();
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const scroll = () => {
        if (typeof el.scrollIntoView === 'function') {
          el.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
        }
      };
      scroll();
      highlightCleanupRef.current = attachLandingHighlight(el, followGrowth(containerRef.current, scroll));
      el.focus({ preventScroll: true });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frameId);
    };
  }, [pendingLanding, clearHighlight, containerRef]);

  const isPinned = useCallback(
    (entityType: NavigationTargetType, entityId: string) =>
      pinnedTarget?.entityType === entityType && pinnedTarget.entityId === entityId,
    [pinnedTarget],
  );

  const clearPinnedTarget = useCallback(() => {
    setPinnedTarget(null);
  }, []);

  return { pinnedTarget, isPinned, clearPinnedTarget, landNonce };
};
