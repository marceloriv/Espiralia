import React, { useState, useEffect, useRef, useMemo } from 'react';
import { flushViewUpdate } from '../../utils/pageTurn';
import { useSessionNavigation } from '../../utils/sessionNavigation';
import { runWithSuppressedDialogFocusRestore, useDialogFocus } from '../../utils/useDialogFocus';
import { useEscapeKey } from '../../utils/useEscapeKey';
import {
  Search,
  CheckSquare,
  Calendar,
  FileText,
  Target,
  Clock,
  ExternalLink,
  X,
} from 'lucide-react';
import type { ViewType } from '../../types';
import { SearchService, type SearchResultItem, type GroupedSearchResults } from '../../services/searchService';
import styles from './GlobalSearchModal.module.css';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (view: ViewType) => void;
  profileId: string;
}

const EMPTY_RESULTS: GroupedSearchResults = {
  todos: [],
  events: [],
  notes: [],
  goals: [],
  planner: [],
  links: [],
  totalCount: 0,
};

const GlobalSearchModalContent: React.FC<Omit<GlobalSearchModalProps, 'isOpen'>> = ({
  onClose,
  onNavigate,
  profileId,
}) => {
  const [query, setQuery] = useState('');
  const [rawIndex, setRawIndex] = useState(0);
  const [results, setResults] = useState<GroupedSearchResults>(EMPTY_RESULTS);
  const inputRef = useRef<HTMLInputElement>(null);
  const sessionNav = useSessionNavigation();
  const getItemId = (item: SearchResultItem) => `search-opt-${item.type}-${item.id}`;

  const dialogRef = useDialogFocus();
  useEscapeKey(onClose);

  useEffect(() => {
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 50);
    return () => clearTimeout(timer);
  }, []);

  // Async effect: perform search when query/profileId change
  useEffect(() => {
    let cancelled = false;
    const performSearch = async () => {
      const res = await SearchService.search(profileId, query);
      if (!cancelled) setResults(res);
    };
    void performSearch();
    return () => { cancelled = true; };
  }, [profileId, query]);

  const flatResults = useMemo<SearchResultItem[]>(() => [
    ...results.todos,
    ...results.events,
    ...results.notes,
    ...results.goals,
    ...results.planner,
    ...results.links,
  ], [results]);

  const selectedIndex = flatResults.length === 0
    ? -1
    : Math.min(Math.max(0, rawIndex), flatResults.length - 1);

  useEffect(() => {
    if (selectedIndex >= 0 && flatResults[selectedIndex]) {
      const el = document.getElementById(getItemId(flatResults[selectedIndex]));
      if (typeof el?.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [selectedIndex, flatResults]);

  const selectResult = (item: SearchResultItem) => {
    sessionNav?.setPendingJump({
      targetView: item.targetView,
      entityType: item.type,
      entityId: item.id,
    });
    runWithSuppressedDialogFocusRestore(() => {
      flushViewUpdate(() => onClose());
    });
    onNavigate(item.targetView);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }

    if (flatResults.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setRawIndex(prev => (prev + 1) % flatResults.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setRawIndex(prev => (prev - 1 + flatResults.length) % flatResults.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = flatResults[selectedIndex >= 0 ? selectedIndex : 0];
      if (target) {
        selectResult(target);
      }
    }
  };

  const handleItemClick = (item: SearchResultItem) => {
    selectResult(item);
  };

  const renderGroup = (
    title: string,
    icon: React.ReactNode,
    items: SearchResultItem[]
  ) => {
    if (items.length === 0) return null;

    return (
      <div className={styles.groupSection}>
        <div className={styles.groupHeader}>
          {icon}
          <span>{title} ({items.length})</span>
        </div>
        {/* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Widget ARIA combobox/listbox de resultados enriquecidos */}
        <div className={styles.resultList} role="listbox" aria-label={title}>
          {items.map(item => {
            const itemIndex = flatResults.findIndex(r => r.id === item.id && r.type === item.type);
            const isSelected = itemIndex === selectedIndex;

            return (
              <div key={`${item.type}-${item.id}`} role="none">
                {/* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Opción interactiva con metadatos en listbox compuesto */}
                <button
                  id={getItemId(item)}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={isSelected}
                  className={`${styles.resultItem} ${isSelected ? styles.resultItemActive : ''}`}
                  onClick={() => handleItemClick(item)}
                  onMouseEnter={() => setRawIndex(itemIndex)}
                >
                  <div className={styles.itemContent}>
                    <span className={styles.itemTitle}>{item.title}</span>
                    {item.subtitle && (
                      <span className={styles.itemSubtitle}>{item.subtitle}</span>
                    )}
                  </div>
                  <div className={styles.itemMeta}>
                    {item.dateInfo && (
                      <span className={styles.itemDate}>{item.dateInfo}</span>
                    )}
                    {item.badge && (
                      <span className={styles.itemBadge}>{item.badge}</span>
                    )}
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const getStatusMessage = () => {
    if (query.trim().length < 2) return '';
    if (results.totalCount === 0) return `No se encontraron resultados para "${query}"`;
    if (results.totalCount === 1) return 'Se encontró 1 resultado';
    return `Se encontraron ${results.totalCount} resultados`;
  };
  const statusMessage = getStatusMessage();

  return (
    /* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Velo interactivo de modal: role="presentation" evita rol interactivo en el backdrop */
    <div
      className={styles.overlay}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="presentation"
    >
      {/* oxlint-disable jsx-a11y/no-noninteractive-element-interactions -- Diálogo modal captura flechas/Enter para navegación de resultados */}
      {/* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Modal custom con useDialogFocus; excluido de <dialog> nativo en doctor.config.json por compatibilidad jsdom */}
      <div
        ref={dialogRef}
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-label="Búsqueda global"
        onKeyDown={handleKeyDown}
      >
        {/* oxlint-enable jsx-a11y/no-noninteractive-element-interactions */}
        <div className={styles.searchHeader}>
          <Search size={18} className={styles.searchIcon} aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            className={styles.searchInput}
            placeholder="Buscar eventos, tareas, notas, metas o enlaces..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setRawIndex(0);
            }}
            aria-label="Buscar en toda la aplicación"
            aria-controls="search-results-region"
            aria-activedescendant={
              selectedIndex >= 0 && flatResults[selectedIndex]
                ? getItemId(flatResults[selectedIndex])
                : undefined
            }
          />
          {query.length > 0 && (
            <button
              type="button"
              className={styles.clearButton}
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Limpiar búsqueda"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        <div
          id="search-results-region"
          className={styles.resultsBody}
        >
          {/* Región de anuncio accesible */}
          <output aria-live="polite" className={styles.srOnly}>
            {statusMessage}
          </output>

          {query.trim().length < 2 && (
            <div className={styles.emptyState}>
              <p className={styles.emptyTitle}>Búsqueda rápida en Espiralia</p>
              <p className={styles.emptySubtitle}>
                Escribe al menos 2 letras para buscar en todas tus tareas, eventos, notas, metas y vínculos.
              </p>
            </div>
          )}
          {query.trim().length >= 2 && results.totalCount === 0 && (
            <div className={styles.emptyState}>
              <p className={styles.emptyTitle}>
                No se encontraron resultados para &ldquo;{query}&rdquo;
              </p>
              <p className={styles.emptySubtitle}>
                Intenta con palabras más cortas o revisa la ortografía.
              </p>
            </div>
          )}
          {query.trim().length >= 2 && results.totalCount > 0 && (
            <>
              {renderGroup('Tareas To-Do', <CheckSquare size={14} aria-hidden="true" />, results.todos)}
              {renderGroup('Eventos de Agenda', <Calendar size={14} aria-hidden="true" />, results.events)}
              {renderGroup('Notas & Reflexiones', <FileText size={14} aria-hidden="true" />, results.notes)}
              {renderGroup('Metas', <Target size={14} aria-hidden="true" />, results.goals)}
              {renderGroup('Planner', <Clock size={14} aria-hidden="true" />, results.planner)}
              {renderGroup('Vínculos Web', <ExternalLink size={14} aria-hidden="true" />, results.links)}
            </>
          )}
        </div>

        <div className={styles.footer}>
          <div className={styles.footerShortcuts}>
            <span><kbd>↑</kbd><kbd>↓</kbd> navegar</span>
            <span><kbd>↵</kbd> abrir</span>
            <span><kbd>esc</kbd> salir</span>
          </div>
          <span>Búsqueda instantánea 100% offline</span>
        </div>
      </div>
    </div>
  );
};

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = (props) => {
  if (!props.isOpen) return null;
  return <GlobalSearchModalContent {...props} />;
};
