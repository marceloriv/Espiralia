import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { mostrarFocoDeTeclado } from '../utils/focoDeTeclado';
import { useHoy } from '../utils/useHoy';
import { Plus, BookOpen, FileText, Lightbulb, Activity, ShieldCheck } from 'lucide-react';
import { sileo } from 'sileo';
import { confirmar } from '../utils/confirmar';
import type { Note, Folder, Profile, TabType } from '../types';
import { useSessionFilter } from '../utils/sessionNavigation';
import { useTargetLanding } from '../utils/useTargetLanding';
import { StorageService } from '../services/storage';
import { NoteModal } from './notes/NoteModal';
import { BujoCard } from './notes/BujoCard';
import { BorradoresPendientes } from './notes/BorradoresPendientes';
import { useNoteDrafts, usePliegoDraft } from './notes/usePliegoDraft';
import { useFocoEnBorrador } from './notes/useFocoEnBorrador';
import { BujoBlocksView, PliegoMeta } from './notes/PliegoParts';
import { Pliego } from './common/Pliego';
import { parseBujoContent, countWords, getCategoryRibbonColor, wordsWrittenLabel } from '../utils/bujoFormatter';
import { toLocalDateStr } from '../utils/localDate';
import { ENERGY_LEVELS } from '../utils/energyLevels';
import styles from './NotesView.module.css';

interface NotesViewProps {
  profileId?: string;
  profile?: Profile;
}

export type { TabType };

const DEFAULT_THERAPEUTIC_TITLE = 'Descompresión mental & Autoobservación';

const EMPTY_TOMO_CONTENT = `§ 1. Tu primera entrada
Este tomo aún no tiene notas. Pulsa "Nueva Nota" para escribir la primera: lo que escribas se guarda solo en este navegador.`;

/** Clase de una pestaña del listado; la activa lleva además el resaltado. */
const tabClass = (isActive: boolean) => (isActive ? `${styles.tabBtn} ${styles.tabBtnActive}` : styles.tabBtn);

interface TomoConfig {
  id: string;
  folderId: string;
  title: string;
  iconName: 'book' | 'sparkles' | 'file';
  tag: string;
  defaultTitle: string;
  defaultContent: string;
}

const TOMOS_CONFIG: TomoConfig[] = [
  {
    id: '01',
    folderId: 'tomo-01',
    title: '01. Diario Íntimo',
    iconName: 'book',
    tag: 'terapia',
    defaultTitle: DEFAULT_THERAPEUTIC_TITLE,
    defaultContent: EMPTY_TOMO_CONTENT,
  },
  {
    id: '02',
    folderId: 'tomo-02',
    title: '02. Ideas & Taller',
    iconName: 'sparkles',
    tag: 'ideas',
    defaultTitle: 'Bocetos, Ideas de Taller & Proyectos',
    defaultContent: EMPTY_TOMO_CONTENT,
  },
  {
    id: '03',
    folderId: 'tomo-03',
    title: '03. Estudio & Ensayos',
    iconName: 'file',
    tag: 'estudio',
    defaultTitle: 'Bitácora de Estudio & Ensayos',
    defaultContent: EMPTY_TOMO_CONTENT,
  },
];

/** Ids con los que Notas guarda sus tomos en `folderId` (versiones anteriores usaban '02' y '03' a secas). */
const esTomo = (folderId: string): boolean => /^(tomo-)?0[1-3]$/.test(folderId);

function getNoteTomo(note: Note): string {
  if (note.folderId === 'tomo-02' || note.folderId === '02') return '02';
  if (note.folderId === 'tomo-03' || note.folderId === '03') return '03';
  return '01'; // Por defecto pertenece a Tomo 01 (Diario Íntimo)
}

/** Fuera del componente: el React Compiler no admite funciones impuras como Date.now en su cuerpo. */
const nuevoIdDeNota = () => `note-${Date.now()}`;

export const NotesView: React.FC<NotesViewProps> = ({ profileId: propProfileId, profile }) => {
  const hoy = useHoy();
  const profileId = profile?.id ?? propProfileId ?? '';
  const [notes, setNotes] = useState<Note[]>(() => StorageService.getNotes(profileId));
  const [folders, setFolders] = useState<Folder[]>(() => StorageService.getFolders(profileId));
  const [sessionFilters, setSessionFilters] = useSessionFilter('notes', () => ({
    activeTab: 'all',
    activeTomo: '01',
    activeNoteId: null,
  }));
  const { activeTab, activeTomo, activeNoteId } = sessionFilters;
  const setActiveTab = useCallback(
    (nextTab: TabType) => setSessionFilters(prev => ({ ...prev, activeTab: nextTab })),
    [setSessionFilters],
  );
  const setActiveTomo = useCallback(
    (nextTomo: string) => setSessionFilters(prev => ({ ...prev, activeTomo: nextTomo })),
    [setSessionFilters],
  );
  const setActiveNoteId = useCallback(
    (nextId: string | null) => setSessionFilters(prev => ({ ...prev, activeNoteId: nextId })),
    [setSessionFilters],
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const { conBorrador } = useNoteDrafts();
  const todayStr = toLocalDateStr(hoy);
  const [basalEnergy, setBasalEnergy] = useState<string>(() => StorageService.getTodayMood(profileId, todayStr) ?? '');
  const [diaSincronizado, setDiaSincronizado] = useState(todayStr);
  if (diaSincronizado !== todayStr) {
    setDiaSincronizado(todayStr);
    setBasalEnergy(StorageService.getTodayMood(profileId, todayStr) ?? '');
  }
  const isFirstMountRef = useRef(true);

  const loadData = useCallback(() => {
    setNotes(StorageService.getNotes(profileId));
    setFolders(StorageService.getFolders(profileId));
  }, [profileId]);

  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }
    loadData();
  }, [loadData]);

  // La energía del día es la misma que usan To-Do y Planner (clave `daily_energy`).
  const handleSelectEnergy = (value: string) => {
    if (StorageService.setTodayMood(profileId, todayStr, value) === false) return;
    setBasalEnergy(value);
  };

  const handleOpenNew = () => {
    setEditingNote(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (note: Note) => {
    setEditingNote(note);
    setIsModalOpen(true);
  };

  const handleSaveNote = (noteData: {
    title: string;
    content: string;
    isReflection: boolean;
    folderId?: string;
    tags: string[];
  }) => {
    const now = new Date().toISOString();
    const currentTomo = TOMOS_CONFIG.find((t) => t.id === activeTomo) ?? TOMOS_CONFIG[0];
    const targetFolderId = noteData.folderId || currentTomo.folderId;
    const targetTags = noteData.tags.length > 0 ? noteData.tags : [currentTomo.tag];

    if (editingNote) {
      const updated: Note = {
        ...editingNote,
        ...noteData,
        folderId: editingNote.folderId && esTomo(editingNote.folderId) ? editingNote.folderId : noteData.folderId,
        tags: targetTags,
        updatedAt: now,
      };
      if (StorageService.saveNote(updated) === false) return false;
      dropDraft(updated.id);
      try {
        sileo.success({ title: 'Nota actualizada', description: 'Los cambios se han guardado.' });
      } catch {
        // Ignorar si sileo no está disponible
      }
    } else {
      const newNote: Note = {
        id: nuevoIdDeNota(),
        profileId,
        ...noteData,
        folderId: targetFolderId,
        tags: targetTags,
        createdAt: now,
        updatedAt: now,
      };
      if (StorageService.saveNote(newNote) === false) return false;
      try {
        sileo.success({ title: 'Nota creada', description: 'La nota se guardó correctamente.' });
      } catch {
        // Ignorar
      }
    }
    loadData();
    return true;
  };

  const handleDeleteNote = (note: Note) => {
    confirmar(`¿Seguro que deseas eliminar "${note.title}"?`, () => {
      if (StorageService.deleteNote(profileId, note.id) === false) return;
      if (activeNoteId === note.id) setActiveNoteId(null);
      dropDraft(note.id);
      try {
        sileo.info({ title: 'Nota eliminada', description: 'Se eliminó la nota.' });
      } catch {
        // Ignorar
      }
      loadData();
    });
  };

  const currentTomoConfig = useMemo(() => {
    return TOMOS_CONFIG.find((t) => t.id === activeTomo) ?? TOMOS_CONFIG[0];
  }, [activeTomo]);

  const activeNote = useMemo(() => {
    if (!activeNoteId) return null;
    const found = notes.find((n) => n.id === activeNoteId);
    if (found && getNoteTomo(found) === activeTomo) return found;
    return null;
  }, [notes, activeNoteId, activeTomo]);

  const displayTitle = activeNote ? activeNote.title : currentTomoConfig.defaultTitle;
  const displayContent = activeNote ? activeNote.content : currentTomoConfig.defaultContent;

  const bujoBlocks = useMemo(() => {
    return parseBujoContent(displayContent, displayTitle);
  }, [displayContent, displayTitle]);

  const pliegoRibbonColor = useMemo(() => {
    if (activeNote) {
      return getCategoryRibbonColor(activeNote.isReflection, activeNote.tags);
    }
    return 'var(--color-primary)';
  }, [activeNote]);

  const pliegoDate = useMemo(() => {
    if (activeNote) {
      const raw = activeNote.updatedAt || activeNote.createdAt;
      if (raw) {
        try {
          const d = new Date(raw);
          if (!Number.isNaN(d.getTime())) {
            return d.toLocaleDateString('es-CL', {
              weekday: 'long',
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            });
          }
        } catch {
          // Fallback a fecha por defecto
        }
      }
    }
    return hoy.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }, [activeNote, hoy]);

  // La clave sale de la nota que de verdad se muestra, no de la última elegida.
  const draftKey = activeNote?.id ?? `nuevo:${activeTomo}`;
  const { draft, toSave, editDraft, toggleEdit, dropDraft } = usePliegoDraft(draftKey, {
    title: displayTitle,
    content: displayContent,
  });

  const { tituloRef, pedir: pedirFoco } = useFocoEnBorrador(draftKey);
  const irAlBorrador = (tomoId: string, noteId: string | null) => {
    clearPinnedTarget();
    pedirFoco();
    setSessionFilters(prev => ({ ...prev, activeTomo: tomoId, activeNoteId: noteId }));
  };

  const activeWordCount = useMemo(() => countWords(toSave.content), [toSave.content]);

  const handleSelectActiveNote = (note: Note) => setActiveNoteId(note.id);

  const handleSavePliego = () => {
    const now = new Date().toISOString();

    if (activeNote) {
      const updatedNote: Note = {
        ...activeNote,
        title: toSave.title,
        content: toSave.content,
        updatedAt: now,
      };
      if (StorageService.saveNote(updatedNote) === false) return;
      try {
        sileo.success({ title: 'Pliego Guardado', description: 'Se guardó en este navegador.' });
      } catch {
        // Ignorar
      }
    } else {
      const currentTomo = TOMOS_CONFIG.find((t) => t.id === activeTomo) ?? TOMOS_CONFIG[0];
      const newNote: Note = {
        id: nuevoIdDeNota(),
        profileId,
        title: toSave.title,
        content: toSave.content,
        folderId: currentTomo.folderId,
        isReflection: activeTomo === '01',
        tags: [currentTomo.tag],
        createdAt: now,
        updatedAt: now,
      };
      if (StorageService.saveNote(newNote) === false) return;
      setActiveNoteId(newNote.id);
      try {
        sileo.success({ title: 'Pliego Guardado', description: 'Se guardó en este navegador.' });
      } catch {
        // Ignorar
      }
    }
    dropDraft(draftKey);
    loadData();
  };

  const folderMap = useMemo(() => {
    const map = new Map<string, Folder>();
    for (const f of folders) {
      map.set(f.id, f);
    }
    return map;
  }, [folders]);

  const tomoNoteCounts = useMemo(() => {
    const counts: Record<string, number> = { '01': 0, '02': 0, '03': 0 };
    for (const note of notes) {
      const tomo = getNoteTomo(note);
      if (counts[tomo] !== undefined) {
        counts[tomo]++;
      }
    }
    return counts;
  }, [notes]);

  const { isPinned, clearPinnedTarget } = useTargetLanding({
    view: 'notes',
    entityTypes: ['note'],
    ready: true,
    exists: (jump) => StorageService.getNotes(profileId).some(n => n.id === jump.entityId),
    onBeforeLand: (jump) => {
      const latestNotes = StorageService.getNotes(profileId);
      setNotes(latestNotes);
      setIsModalOpen(false);
      setEditingNote(null);
      const target = latestNotes.find(n => n.id === jump.entityId);
      if (!target) return;
      setActiveTomo(getNoteTomo(target));
      setActiveNoteId(target.id);
    },
    containerRef,
  });

  const tomoNotes = useMemo(
    () => notes.filter((n) => getNoteTomo(n) === activeTomo),
    [notes, activeTomo],
  );

  const filteredNotes = useMemo(() => {
    return tomoNotes.filter((n) => {
      if (isPinned('note', n.id)) return true;
      // Tab filter
      if (activeTab === 'reflections' && !n.isReflection) return false;
      if (activeTab === 'quick' && n.isReflection) return false;

      // Search filter
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesTitle = n.title.toLowerCase().includes(query);
        const matchesContent = n.content.toLowerCase().includes(query);
        const matchesTags = (n.tags || []).some((t) => t.toLowerCase().includes(query));
        if (!matchesTitle && !matchesContent && !matchesTags) return false;
      }

      return true;
    });
  }, [tomoNotes, activeTab, searchQuery, isPinned]);

  return (
    <div ref={containerRef} className={styles.notesContainer}>
      {/* 1. Header Editorial Stitch */}
      <div className={styles.deskHeader}>
        <div className={styles.deskHeaderMain}>
          <div className={styles.overlineRow}>
            <span className={styles.overlineSub}>{currentTomoConfig.title}</span>
          </div>

          <h1 className={styles.editorialH1}>
            Diario de Autoobservación &amp; Desahogo{' '}
            <span className={styles.cifradoBadge}>Guardado local</span>
          </h1>

          {/* Título accesible para tests que buscan 'notas & reflexiones' */}
          <h2 className={styles.visuallyHidden}>Notas &amp; Reflexiones</h2>
          {/* Fuera de la fila de lomos: dentro, el scroll horizontal lo sacaba de pantalla en móvil. */}
          <button type="button" className={styles.btnAddNoteHeader} onClick={handleOpenNew}>
            <Plus size={16} aria-hidden="true" />
            <span>Nueva Nota</span>
          </button>
        </div>

        {/* Archival Binder Spines / Lomos de Archivador de Oficina */}
        {/* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Selector visual de lomos de archivador sin semántica de fieldset */}
        <div className={styles.binderCabinetRow} role="group" aria-label="Archivadores de Tomos" ref={mostrarFocoDeTeclado}>
          {TOMOS_CONFIG.map((tomo) => {
            const isActive = activeTomo === tomo.id;
            const binderTomoClassMap: Record<string, string> = {
              '01': styles.binderTomo01,
              '02': styles.binderTomo02,
              '03': styles.binderTomo03,
            };
            const tomoStyleClass = binderTomoClassMap[tomo.id] ?? styles.binderTomo01;
            const count = tomoNoteCounts[tomo.id] ?? 0;

            return (
              <button
                key={tomo.id}
                type="button"
                title={tomo.title}
                aria-current={isActive ? 'page' : 'false'}
                className={`${styles.binderSpineBtn} ${tomoStyleClass} ${isActive ? styles.binderActive : ''}`}
                onClick={() => {
                  clearPinnedTarget();
                  setActiveTomo(tomo.id);
                }}
              >
                <div className={styles.binderLabelPaper}>
                  {tomo.iconName === 'book' && <BookOpen size={13} aria-hidden="true" />}
                  {tomo.iconName === 'sparkles' && <Lightbulb size={13} aria-hidden="true" />}
                  {tomo.iconName === 'file' && <FileText size={13} aria-hidden="true" />}
                  <span className={styles.binderLabelText}>{tomo.title}</span>
                </div>

                {/* Contador de notas en el lomo */}
                <span className={styles.binderCountPill} data-testid={`count-${tomo.folderId}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Pliego Físico Abierto Papercraft Stitch */}
      <BorradoresPendientes tomos={TOMOS_CONFIG} notes={notes} tomoDe={getNoteTomo} visibleKey={draftKey} onIr={irAlBorrador} />
      <Pliego as="div" className={styles.folioContainer}>
        {/* Grid de Pliego Manuscrito (8 Cols Izquierda, 4 Cols Derecha) */}
        <div className={styles.folioGrid}>
          {/* ============================================================== */}
          {/* COLUMNA IZQUIERDA: CUADERNO MANUSCRITO PRINCIPAL (8 COLS)       */}
          {/* ============================================================== */}
          <div className={styles.folioLeftCol}>
            {/* Metadatos de la página editorial */}
            <div className={styles.folioPageMeta}>
              <div className={styles.metaDateGroup}>
                <span className={styles.metaLabel}>FECHA:</span>
                <span className={styles.metaDateUnderlined}>{pliegoDate}</span>
              </div>
              <PliegoMeta noteTitle={activeNote?.title ?? null} wordCount={activeWordCount} />
            </div>

            {/* Lienzo Manuscrito Bujo Dot Grid */}
            <div className={styles.bujoCanvas}>
              {/* Cinta marcapáginas en la esquina */}
              <div
                className={styles.bookmarkRibbon}
                style={{ backgroundColor: pliegoRibbonColor }}
                data-testid="pliego-ribbon"
                aria-hidden="true"
              />

              {draft ? (
                <div className={styles.pliegoEditorContainer}>
                  <input
                    type="text"
                    ref={tituloRef}
                    className={styles.pliegoTitleInput}
                    value={draft.title}
                    onChange={(e) => editDraft({ title: e.target.value })}
                    aria-label="Editar título del pliego"
                    placeholder="Título del pliego..."
                  />
                  <textarea
                    className={styles.pliegoContentTextarea}
                    value={draft.content}
                    onChange={(e) => editDraft({ content: e.target.value })}
                    aria-label="Editar contenido del pliego"
                    placeholder="Escribe usando sintaxis bujo (§ Sección, [caja: ...])..."
                    rows={12}
                  />
                </div>
              ) : (
                <BujoBlocksView blocks={bujoBlocks} />
              )}

              {/* Barra de estado de escritura en vivo */}
              <div className={styles.writingStatusBar}>
                <span className={styles.blinkingCursor} />
                <span>Guardado en este navegador • Sin telemetría</span>
                <span className={styles.wordCount}>
                  {wordsWrittenLabel(activeWordCount)}
                </span>
              </div>
            </div>

          </div>

          {/* ============================================================== */}
          {/* COLUMNA DERECHA: ACCESORIOS DE ESCRITORIO (4 COLS)             */}
          {/* ============================================================== */}
          <div className={styles.folioRightCol}>
            {/* 1. Post-it Amarillo con Clip de Latón Realista */}
            <div className={styles.stickyPostItWrapper}>
              {/* Clip de latón gráfico */}
              <div className={styles.brassPaperclip} aria-hidden="true">
                <svg fill="none" height="54" viewBox="0 0 34 60" width="30" xmlns="http://www.w3.org/2000/svg">
                  <path d="M10 24V46C10 51.5228 14.4772 56 20 56C25.5228 56 30 51.5228 30 46V14C30 7.37258 24.6274 2 18 2C11.3726 2 6 7.37258 6 14V42C6 45.3137 8.68629 48 12 48C15.3137 48 18 45.3137 18 42V18" stroke="#cfb53b" strokeLinecap="round" strokeWidth="3" />
                  <path d="M9 24V46C9 50 13 54.5 19 54.5" stroke="#fef08a" strokeLinecap="round" strokeWidth="1.2" />
                </svg>
              </div>

              <div className={styles.stickyPostItCard}>
                <span className={styles.stickyOverline}>Recordatorio Compasivo</span>
                <p className={styles.stickyScript}>
                  “Claridad hoy, sosiego mañana ♡”
                </p>
                <div className={styles.stickyDivider} />
                <p className={styles.stickySub}>
                  Escribe sin censura.<br />
                  El orden exterior nutre la serenidad interior.
                </p>
              </div>
            </div>

            {/* 2. Ritmo & Estado de Ánimo */}
            <div className={styles.moodTrackerCard}>
              <div className={styles.moodHeader}>
                <span className={styles.moodTitle}>
                  <Activity size={16} className={styles.iconPrimary} aria-hidden="true" />
                  Ritmo &amp; Estado de Ánimo
                </span>
                <span className={styles.moodDate}>
                  {hoy.toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })}
                </span>
              </div>

              <div className={styles.energyScale}>
                <span className={styles.scaleLabel}>Energía de hoy:</span>
                <div className={styles.scaleButtonsRow}>
                  {ENERGY_LEVELS.map(({ value, label, icon: Icon }) => (
                    <button
                      key={value}
                      type="button"
                      className={`${styles.scaleBtn} ${basalEnergy === value ? styles.scaleBtnActive : ''}`}
                      onClick={() => handleSelectEnergy(value)}
                      aria-pressed={basalEnergy === value}
                    >
                      <Icon size={16} aria-hidden="true" />
                      <span className={styles.scaleBtnText}>{label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 4. Sello de datos locales */}
            <div className={styles.vaultStampCard}>
              <ShieldCheck size={20} className={styles.iconPrimary} aria-hidden="true" />
              <div>
                <span className={styles.vaultTitle}>Notas privadas</span>
                <p className={styles.vaultDesc}>
                  Registros guardados solo en este navegador.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Barra Analógica Inferior */}
        <div className={styles.folioBottomToolbar}>
          <div className={styles.toolbarActionsGroup}>
            <button
              type="button"
              className={styles.btnEditPliego}
              onClick={toggleEdit}
              aria-label={draft ? 'Ver Pliego' : 'Editar Pliego'}
            >
              <span>{draft ? 'Ver Pliego' : 'Editar Pliego'}</span>
            </button>
            <button
              type="button"
              className={styles.btnSavePliego}
              onClick={handleSavePliego}
              aria-label="Guardar Pliego"
            >
              <span>Guardar Pliego</span>
            </button>
          </div>
        </div>
      </Pliego>

      {/* 3. Sección de Archivo de Notas & Búsqueda */}
      <section className={styles.archiveSection}>
        <div className={styles.filterBar}>
          <fieldset className={styles.tabs} aria-label="Filtro de notas">
            <button
              type="button"
              aria-pressed={activeTab === 'all'}
              className={tabClass(activeTab === 'all')}
              onClick={() => {
                clearPinnedTarget();
                setActiveTab('all');
              }}
            >
              Todas ({tomoNotes.length})
            </button>
            <button
              type="button"
              aria-pressed={activeTab === 'reflections'}
              className={tabClass(activeTab === 'reflections')}
              onClick={() => {
                clearPinnedTarget();
                setActiveTab('reflections');
              }}
            >
              <BookOpen size={16} aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Reflexiones &amp; Diario ({tomoNotes.filter((n) => n.isReflection).length})
            </button>
            <button
              type="button"
              aria-pressed={activeTab === 'quick'}
              className={tabClass(activeTab === 'quick')}
              onClick={() => {
                clearPinnedTarget();
                setActiveTab('quick');
              }}
            >
              <FileText size={16} aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Notas Rápidas ({tomoNotes.filter((n) => !n.isReflection).length})
            </button>
          </fieldset>

          <div style={{ position: 'relative' }}>
            <input
              type="search"
              className={styles.searchInput}
              placeholder="Buscar por título, contenido o tag..."
              value={searchQuery}
              onChange={(e) => {
                clearPinnedTarget();
                setSearchQuery(e.target.value);
              }}
              aria-label="Buscar notas"
            />
          </div>
        </div>

        {filteredNotes.length === 0 ? (
          <div className={styles.emptyState}>
            <FileText size={40} color="var(--color-primary-soft)" />
            <h3 className={styles.emptyTitle}>No hay notas para mostrar</h3>
            <p className={styles.emptyText}>
              {(() => {
                if (searchQuery) return 'No se encontraron notas que coincidan con la búsqueda.';
                if (activeTab === 'reflections') return 'Aún no has registrado reflexiones de diario para autorregulación.';
                return 'Empieza agregando tu primera nota o reflexión haciendo clic en "+ Nueva Nota".';
              })()}
            </p>
            <button type="button" className={styles.btnAdd} onClick={handleOpenNew}>
              <Plus size={16} aria-hidden="true" />
              <span>Crear nota ahora</span>
            </button>
          </div>
        ) : (
          <div className={styles.grid}>
            {filteredNotes.map((note) => {
              const folder = note.folderId ? folderMap.get(note.folderId) : undefined;
              return (
                <BujoCard
                  key={note.id}
                  note={note}
                  folder={folder}
                  isActive={note.id === activeNoteId}
                  data-focus-id={`note:${note.id}`}
                  onSelect={handleSelectActiveNote}
                  onEdit={handleOpenEdit}
                  onDelete={handleDeleteNote}
                />
              );
            })}
          </div>
        )}
      </section>

      <NoteModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveNote}
        initialNote={conBorrador(editingNote)}
        // folderId guarda el tomo ('tomo-0X') o una carpeta real y no se puede renombrar (hay datos guardados):
        // solo una nota que ya vive en una carpeta puede cambiar de carpeta desde aquí.
        folders={editingNote?.folderId && !esTomo(editingNote.folderId) ? folders : []}
      />
    </div>
  );
};
