import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Folder as FolderIcon,
  ExternalLink,
  Pencil,
  Trash2,
  BookmarkPlus,
  FolderPlus,
  Shield,
  FileText,
  Pin,
  FileUp,
} from 'lucide-react';
import { sileo } from 'sileo';
import { mostrarFocoDeTeclado } from '../utils/focoDeTeclado';
import { confirmar } from '../utils/confirmar';
import { useSessionFilter } from '../utils/sessionNavigation';
import { useTargetLanding } from '../utils/useTargetLanding';
import type { Folder, LinkItem, Note, Profile, StoredFile } from '../types';
import { StorageService, LOCALSTORAGE_QUOTA_BYTES } from '../services/storage';
import { addFile, deleteFile, deleteFolderFiles, getFileBlob, listFiles } from '../services/fileStore';
import { formatBytes } from '../utils/formatBytes';
import { folderTabColors } from '../utils/folderTabColors';
import { Esqueleto } from './common/Esqueleto';
import { downloadFile } from '../utils/downloadFile';
import { textOnColor } from '../utils/textOnColor';
import { VaultService, normalizeWebUrl } from '../services/vaultService';
import { FolderModal } from './folders/FolderModal';
import { LinkModal } from './folders/LinkModal';
import { NoteModal } from './notes/NoteModal';
import { recordBackup } from '../services/backupRecord';
import { useNoteDrafts } from './notes/usePliegoDraft';
import { Papel } from './common/Papel';
import { TINTE_DE_MODULO } from './common/tintes';
import styles from './FoldersView.module.css';

interface FoldersViewProps {
  profileId?: string;
  profile?: Profile;
}

export const FoldersView: React.FC<FoldersViewProps> = ({ profileId: propProfileId, profile }) => {
  const profileId = profile?.id ?? propProfileId ?? '';
  const [folders, setFolders] = useState<Folder[]>(() => StorageService.getFolders(profileId));
  const [links, setLinks] = useState<LinkItem[]>(() => StorageService.getLinks(profileId));
  const [notes, setNotes] = useState<Note[]>(() => StorageService.getNotes(profileId));
  const [sessionFilters, setSessionFilters] = useSessionFilter('folders', () => ({
    selectedFolderId: null as string | null,
  }));
  const userSelectedFolderId = sessionFilters.selectedFolderId;
  const setUserSelectedFolderId = useCallback(
    (nextId: string | null) => setSessionFilters({ selectedFolderId: nextId }),
    [setSessionFilters],
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const [quickUrl, setQuickUrl] = useState('');
  const [quickFolderId, setQuickFolderId] = useState('');
  const isFirstMountRef = useRef(true);

  // Modals state
  const [isFolderModalOpen, setIsFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<Folder | null>(null);

  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<LinkItem | null>(null);

  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const { conBorrador, dropDraft } = useNoteDrafts();

  // PDFs: viven en IndexedDB, así que se cargan de forma asíncrona y pueden fallar o tardar.
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [filesStatus, setFilesStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadFiles = useCallback(async () => {
    try {
      setFiles(await listFiles(profileId));
      setFilesStatus('ready');
    } catch {
      setFilesStatus('error');
    }
  }, [profileId]);

  // IndexedDB es un sistema externo: se sincroniza al montar y al cambiar de perfil, ignorando respuestas de un perfil anterior.
  useEffect(() => {
    let current = true;
    listFiles(profileId).then(
      (list) => {
        if (!current) return;
        setFiles(list);
        setFilesStatus('ready');
      },
      () => {
        if (current) setFilesStatus('error');
      },
    );
    return () => {
      current = false;
    };
  }, [profileId]);

  const loadData = useCallback(() => {
    setFolders(StorageService.getFolders(profileId));
    setLinks(StorageService.getLinks(profileId));
    setNotes(StorageService.getNotes(profileId));
  }, [profileId]);

  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }
    loadData();
  }, [loadData]);

  const displayFolders = useMemo(
    () =>
      folders.map((f, idx) => ({
        id: f.id,
        num: String(idx + 1).padStart(2, '0'),
        name: f.name,
        color: f.color || '#7b8c9e',
        desc: 'Carpeta temática archivada en tu navegador local.',
        specs: `${links.filter((l) => l.folderId === f.id).length + notes.filter((n) => n.folderId === f.id).length + files.filter((d) => d.folderId === f.id).length} Elementos`,
        icon: <FolderIcon size={26} aria-hidden="true" />,
        tag: `${String(idx + 1).padStart(2, '0')} / ARCHIVO`,
        isCustom: true,
      })),
    [folders, links, notes, files],
  );

  const selectedFolderId = useMemo(() => {
    if (userSelectedFolderId && displayFolders.some((f) => f.id === userSelectedFolderId)) {
      return userSelectedFolderId;
    }
    return displayFolders[0]?.id ?? '';
  }, [displayFolders, userSelectedFolderId]);

  const activeFolder = useMemo(() => {
    return displayFolders.find((f) => f.id === selectedFolderId) || displayFolders[0];
  }, [displayFolders, selectedFolderId]);

  const { clearPinnedTarget } = useTargetLanding({
    view: 'folders',
    entityTypes: ['link'],
    ready: filesStatus !== 'loading',
    exists: (jump) => StorageService.getLinks(profileId).some(l => l.id === jump.entityId),
    onBeforeLand: (jump) => {
      setIsFolderModalOpen(false);
      setEditingFolder(null);
      setIsLinkModalOpen(false);
      setEditingLink(null);
      setIsNoteModalOpen(false);
      setEditingNote(null);
      const latestLinks = StorageService.getLinks(profileId);
      setLinks(latestLinks);
      const target = latestLinks.find(l => l.id === jump.entityId);
      if (target && target.folderId && displayFolders.some(f => f.id === target.folderId)) {
        setUserSelectedFolderId(target.folderId);
      }
    },
    containerRef,
  });

  const storageBytes = StorageService.getProfileStorageBytes(profileId);

  // Notas asociadas a la carpeta activa
  const folderNotes = useMemo(() => {
    if (!activeFolder) return [];
    return notes.filter((n) => n.folderId === activeFolder.id);
  }, [notes, activeFolder]);

  // Enlaces asociados a la carpeta activa
  const folderLinks = useMemo(() => {
    if (!activeFolder) return [];
    return links.filter((l) => l.folderId === activeFolder.id);
  }, [links, activeFolder]);

  // PDFs de la carpeta activa
  const folderFiles = useMemo(() => {
    if (!activeFolder) return [];
    return files.filter((f) => f.folderId === activeFolder.id);
  }, [files, activeFolder]);

  // Elementos unificados para la tabla de fichas
  const folderItems = useMemo(() => {
    const items: Array<
      | { type: 'note'; id: string; code: string; title: string; format: string; date: string; note: Note }
      | { type: 'link'; id: string; code: string; title: string; format: string; date: string; link: LinkItem }
      | { type: 'file'; id: string; code: string; title: string; format: string; date: string; file: StoredFile }
    > = [];

    folderNotes.forEach((n, idx) => {
      const dateStr = n.updatedAt || n.createdAt || '';
      const dateFormatted = dateStr ? dateStr.slice(0, 10) : 'Hoy';
      items.push({
        type: 'note',
        id: n.id,
        code: `DOC-N.${idx + 1}`,
        title: n.title || 'Nota sin título',
        format: n.isReflection ? 'Pliego Reflexivo' : 'Nota de Bitácora',
        date: dateFormatted,
        note: n,
      });
    });

    folderLinks.forEach((l, idx) => {
      const dateStr = l.createdAt || '';
      const dateFormatted = dateStr ? dateStr.slice(0, 10) : 'Hoy';
      items.push({
        type: 'link',
        id: l.id,
        code: `LNK-${idx + 1}`,
        title: l.title || l.url,
        format: 'Vínculo Web',
        date: dateFormatted,
        link: l,
      });
    });

    folderFiles.forEach((f, idx) => {
      items.push({
        type: 'file',
        id: f.id,
        code: `PDF-${idx + 1}`,
        title: f.name,
        format: `PDF · ${formatBytes(f.size)}`,
        date: f.createdAt.slice(0, 10),
        file: f,
      });
    });

    return items;
  }, [folderNotes, folderLinks, folderFiles]);

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (selected.length === 0) return;
    if (!activeFolder) {
      sileo.error({ title: 'Crea una carpeta antes de subir un PDF' });
      return;
    }
    setIsUploading(true);
    // Cada PDF se valida y se guarda en su propia transacción: no dependen entre sí, así que van en paralelo.
    // allSettled conserva el aviso por archivo: uno que falla no frena ni oculta a los demás.
    const results = await Promise.allSettled(selected.map((file) => addFile(profileId, activeFolder.id, file))).finally(() =>
      setIsUploading(false),
    );
    results.forEach((result, i) => {
      if (result.status === 'rejected') {
        sileo.error({ title: `No se subió "${selected[i].name}"`, description: (result.reason as Error).message });
      }
    });
    const saved = results.filter((r) => r.status === 'fulfilled').length;
    if (saved > 0) sileo.success({ title: saved === 1 ? 'PDF subido' : `${saved} PDF subidos`, description: `En la carpeta ${activeFolder.name}.` });
    await loadFiles();
  };

  const withFileBlob = async (file: StoredFile, onUrl: (url: string) => void) => {
    const blob = await getFileBlob(profileId, file.id).catch(() => null);
    if (!blob) {
      sileo.error({ title: 'No se encontró el PDF', description: 'Puede que se haya borrado. Recarga la página.' });
      return;
    }
    const url = URL.createObjectURL(blob);
    onUrl(url);
    // El visor de la pestaña nueva necesita la URL viva un momento; después se libera la memoria.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const handleOpenFile = (file: StoredFile) =>
    withFileBlob(file, (url) => {
      if (!window.open(url, '_blank')) {
        sileo.error({ title: 'El navegador bloqueó la pestaña nueva', description: 'Usa Descargar o permite ventanas emergentes.' });
      }
    });

  const handleDownloadFile = async (file: StoredFile) => {
    const blob = await getFileBlob(profileId, file.id).catch(() => null);
    if (!blob) {
      sileo.error({ title: 'No se encontró el PDF', description: 'Puede que se haya borrado. Recarga la página.' });
      return;
    }
    downloadFile(blob, file.name, 'application/pdf');
  };

  const handleDeleteFile = (file: StoredFile) => {
    confirmar(`¿Eliminar el PDF "${file.name}"? No se puede deshacer.`, () => {
      void (async () => {
        try {
          await deleteFile(profileId, file.id);
          sileo.success({ title: 'PDF eliminado' });
        } catch (err) {
          sileo.error({ title: 'No se pudo eliminar el PDF', description: (err as Error).message });
        }
        await loadFiles();
      })();
    });
  };

  const handleOpenNewNote = () => {
    setEditingNote(null);
    setIsNoteModalOpen(true);
  };

  const handleOpenViewNote = (note: Note) => {
    setEditingNote(note);
    setIsNoteModalOpen(true);
  };

  const handleOpenViewLink = (link: LinkItem) => {
    if (link.url) {
      window.open(link.url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleSaveNote = (noteData: {
    title: string;
    content: string;
    isReflection: boolean;
    folderId?: string;
    tags: string[];
  }) => {
    if (editingNote) {
      const updated: Note = {
        ...editingNote,
        ...noteData,
        updatedAt: new Date().toISOString(),
      };
      if (StorageService.saveNote(updated) === false) return false;
      dropDraft(updated.id);
      try {
        sileo.success({ title: 'Nota actualizada', description: `Se guardaron los cambios en ${noteData.title}` });
      } catch { /* el aviso es opcional: la nota ya se guardó */ }
    } else {
      const newNote: Note = {
        id: `note-${Date.now()}`,
        profileId,
        folderId: noteData.folderId || activeFolder?.id,
        ...noteData,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      if (StorageService.saveNote(newNote) === false) return false;
      try {
        sileo.success({ title: 'Nota creada', description: `Se creó la nota ${noteData.title}` });
      } catch { /* el aviso es opcional: la nota ya se guardó */ }
    }
    setIsNoteModalOpen(false);
    loadData();
    return true;
  };

  // Handlers para carpetas
  const handleOpenNewFolder = () => {
    setEditingFolder(null);
    setIsFolderModalOpen(true);
  };

  const handleOpenEditFolder = (folder: Folder, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingFolder(folder);
    setIsFolderModalOpen(true);
  };

  const handleSaveFolder = (data: { name: string; color?: string }) => {
    if (editingFolder) {
      const updated: Folder = {
        ...editingFolder,
        name: data.name,
        color: data.color,
      };
      if (StorageService.saveFolder(updated) === false) return false;
      try {
        sileo.success({ title: 'Carpeta actualizada', description: `Se guardaron los cambios de ${data.name}.` });
      } catch {
        // Ignorar
      }
    } else {
      const newFolder: Folder = {
        id: `folder-${Date.now()}`,
        profileId,
        name: data.name,
        color: data.color,
        createdAt: new Date().toISOString(),
      };
      if (StorageService.saveFolder(newFolder) === false) return false;
      setUserSelectedFolderId(newFolder.id);
      try {
        sileo.success({ title: 'Carpeta creada', description: `Se creó la carpeta ${data.name}.` });
      } catch {
        // Ignorar
      }
    }
    loadData();
    return true;
  };

  // Los PDF van primero: si no se pueden borrar, la carpeta se queda y ninguno queda huérfano en IndexedDB.
  const deleteFolderWithFiles = async (folder: Folder) => {
    // Sin IndexedDB no pudo guardarse ningún PDF.
    if (typeof indexedDB !== 'undefined') {
      try {
        await deleteFolderFiles(profileId, folder.id);
      } catch (err) {
        sileo.error({ title: 'No se eliminó la carpeta', description: `No se pudieron borrar sus PDF. ${(err as Error).message}` });
        return;
      }
      await loadFiles();
    }
    if (StorageService.deleteFolder(profileId, folder.id) === false) return;
    try {
      sileo.info({ title: 'Carpeta eliminada', description: `Se eliminó la carpeta ${folder.name}.` });
    } catch {
      // Ignorar
    }
    loadData();
  };

  const handleDeleteFolder = (folder: Folder, e: React.MouseEvent) => {
    e.stopPropagation();
    // Los vínculos y notas siguen visibles en sus propias vistas; un PDF sin carpeta no tendría dónde verse, así que se borra con ella.
    const pdfCount = files.filter((f) => f.folderId === folder.id).length;
    let pdfWarning = '';
    // Sin la lista no se sabe cuántos hay: se avisa igual.
    if (filesStatus !== 'ready') {
      pdfWarning = ' Sus PDF, si tiene, también se borrarán.';
    } else if (pdfCount === 1) {
      pdfWarning = ' Su PDF sí se borrará.';
    } else if (pdfCount > 1) {
      pdfWarning = ` Sus ${pdfCount} PDF sí se borrarán.`;
    }
    confirmar(`¿Seguro que deseas eliminar la carpeta "${folder.name}"? Los vínculos y notas no se borrarán pero quedarán sin carpeta.${pdfWarning}`, () => {
      void deleteFolderWithFiles(folder);
    });
  };

  // Handlers para vínculos
  const handleOpenNewLink = () => {
    setEditingLink(null);
    setIsLinkModalOpen(true);
  };

  const handleOpenEditLink = (link: LinkItem) => {
    setEditingLink(link);
    setIsLinkModalOpen(true);
  };

  const handleSaveLink = (data: { title: string; url: string; description?: string; folderId?: string }) => {
    if (editingLink) {
      const updated: LinkItem = {
        ...editingLink,
        ...data,
      };
      if (StorageService.saveLink(updated) === false) return false;
      try {
        sileo.success({ title: 'Vínculo actualizado', description: 'El enlace se ha modificado.' });
      } catch {
        // Ignorar
      }
    } else {
      const newLink: LinkItem = {
        id: `link-${Date.now()}`,
        profileId,
        title: data.title,
        url: data.url,
        description: data.description,
        folderId: data.folderId || activeFolder?.id,
        createdAt: new Date().toISOString(),
      };
      if (StorageService.saveLink(newLink) === false) return false;
      try {
        sileo.success({ title: 'Vínculo guardado', description: 'Enlace web registrado.' });
      } catch {
        // Ignorar
      }
    }
    loadData();
    return true;
  };

  const handleDeleteLink = (link: LinkItem) => {
    confirmar(`¿Deseas eliminar el vínculo "${link.title}"?`, () => {
      if (StorageService.deleteLink(profileId, link.id) === false) return;
      try {
        sileo.info({ title: 'Vínculo eliminado', description: 'Enlace borrado correctamente.' });
      } catch {
        // Ignorar
      }
      loadData();
    });
  };

  const handleQuickCapture = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!quickUrl.trim()) return;
    const normalizedUrl = normalizeWebUrl(quickUrl);
    if (!normalizedUrl) {
      sileo.error({ title: 'Solo se permiten enlaces web http o https' });
      return;
    }

    // Sin carpetas el enlace se guarda sin carpeta, nunca con un id inventado.
    const targetFolderId = quickFolderId || folders[0]?.id;

    const cleanTitle = normalizedUrl.replace(/^https?:\/\//i, '').replace(/\/$/, '');
    const newLink: LinkItem = {
      id: `link-${Date.now()}`,
      profileId,
      title: cleanTitle,
      url: normalizedUrl,
      description: 'Enlace archivado velozmente desde portapapeles.',
      folderId: targetFolderId,
      createdAt: new Date().toISOString(),
    };
    if (StorageService.saveLink(newLink) === false) return;
    setQuickUrl('');
    loadData();
    try {
      sileo.success({ title: 'Vínculo archivado', description: `Se guardó ${cleanTitle}.` });
    } catch {
      // Ignorar
    }
  };

  const handleDeleteNote = (note: Note) => {
    confirmar(`¿Eliminar la nota "${note.title}"? No se puede deshacer.`, () => {
      if (StorageService.deleteNote(profileId, note.id) === false) return;
      dropDraft(note.id);
      sileo.info({ title: 'Nota eliminada', description: `Se eliminó la nota ${note.title}.` });
      loadData();
    });
  };

  // Antes generaba un JSON propio que nada podía importar; ahora es el mismo respaldo que restaura la Bóveda.
  const handleExportJson = async () => {
    const backup = await VaultService.exportProfileWithFiles(profileId).catch(() => VaultService.exportProfile(profileId));
    downloadFile(JSON.stringify(backup, null, 2), VaultService.backupFilename(backup.profile.name, 'json'), 'application/json');
    recordBackup(profileId);
    sileo.success({ title: 'Copia completa descargada', description: 'Restáurala desde Bóveda Offline.' });
  };

  return (
    <div ref={containerRef} className={styles.container}>
      {/* Accessible hidden header for legacy test assertions */}
      <h2 className={styles.visuallyHidden}>Carpetas &amp; Vínculos</h2>

      {/* Top Header & Stationery Actions */}
      <header className={styles.header}>
        <div className={styles.titleArea}>
          <h1 className={styles.title}>Explorador de Carpetas &amp; Vínculos</h1>
          <p className={styles.subtitle}>
            Tus carpetas, notas y enlaces guardados en este navegador.
          </p>
        </div>

        <div className={styles.actionsArea}>
          <button
            type="button"
            className={styles.btnSecondary}
            onClick={handleOpenNewLink}
            aria-label="+ Guardar Enlace"
          >
            <BookmarkPlus size={18} aria-hidden="true" />
            <span>+ Guardar Enlace</span>
          </button>
          <button
            type="button"
            className={styles.btnAdd}
            onClick={handleOpenNewFolder}
            aria-label="+ Nueva Carpeta"
          >
            <FolderPlus size={18} aria-hidden="true" />
            <span>+ Nueva Carpeta</span>
          </button>
        </div>
      </header>

      {/* Hero Desk Stage: Folders & Sticky Ephemera */}
      <div className={styles.deskStage}>
        {/* Left: Stepped Solapas Cabinet (8 Cols) */}
        <section className={styles.ficheroSection}>
          <div className={styles.ficheroTopBar}>
            <div className={styles.ficheroBrand}>
              <FolderIcon size={20} color="var(--color-text-primary)" aria-hidden="true" />
              <span className={styles.ficheroTitle}>Fichero de Índice Manuscrito</span>
              <span className={styles.countBadge}>{displayFolders.length} Carpetas Activas</span>
            </div>
          </div>

          {displayFolders.length === 0 ? (
            <div className={styles.emptyFolders}>
              <FolderPlus size={32} aria-hidden="true" />
              <h3 className={styles.emptyFoldersTitle}>Aún no tienes carpetas</h3>
              <p className={styles.emptyFoldersText}>
                Crea una para ordenar tus notas y enlaces. También puedes guardar enlaces sin carpeta.
              </p>
              <button type="button" className={styles.btnAdd} onClick={handleOpenNewFolder}>
                <FolderPlus size={18} aria-hidden="true" />
                <span>Crear mi primera carpeta</span>
              </button>
            </div>
          ) : (
            <>
          {/* Stepped Tabbed File Cabinet System */}
          <div style={{ paddingTop: '0.5rem', position: 'relative' }}>
            {/* Flat Modern Folder Tabs */}
            <div className={styles.flatFoldersRow} role="tablist" aria-label="Solapas de carpetas" ref={mostrarFocoDeTeclado}>
              {displayFolders.map((df) => {
                const isActive = df.id === selectedFolderId;
                const { fill } = folderTabColors(df.color || '#E5B23E');
                const ink = textOnColor(fill);

                return (
                  <button
                    key={df.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={df.name}
                    className={`${styles.flatFolderTab} ${isActive ? styles.flatFolderActive : ''}`}
                    onClick={() => {
                      clearPinnedTarget();
                      setUserSelectedFolderId(df.id);
                    }}
                    style={{ '--folder-color': fill, '--folder-ink': ink, color: ink } as React.CSSProperties}
                  >
                    <div className={styles.flatBackFlap} aria-hidden="true" />
                    <div className={styles.flatSheets} data-testid="folder-flat-sheets" aria-hidden="true">
                      <div className={`${styles.sheetFlatLine} ${styles.sheetFlatAccent}`} />
                      <div className={styles.sheetFlatLine} />
                    </div>
                    <div className={styles.flatFrontFlap} data-front-flap="true">
                      <div className={styles.flatFolderTitle}>
                        <span className={styles.flatTabNum}>{df.num}</span>
                        <span>{df.name}</span>
                      </div>
                      <span className={styles.flatCountPill}>
                        {df.specs.split(' ')[0]}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Main File Folder Body (Heavy Cartulina Paper) */}
            <Papel as="div" tinte={TINTE_DE_MODULO.carpetas}>
              {/* Folder Header Details */}
              <div className={styles.folderHeaderDetails}>
                <div className={styles.folderLead}>
                  <div className={styles.folderIconBox}>
                    {activeFolder?.icon}
                  </div>
                  <div className={styles.folderTitleGroup}>
                    <div className={styles.folderTitleRow}>
                      <h3 className={styles.folderTitle}>
                        {activeFolder?.num}. {activeFolder?.name}
                      </h3>
                      {activeFolder?.isCustom && (
                        <div style={{ display: 'inline-flex', gap: 6, marginLeft: 8 }}>
                          <button
                            type="button"
                            className={styles.btnActionTable}
                            onClick={(e) => {
                              const found = folders.find((f) => f.id === activeFolder.id);
                              if (found) handleOpenEditFolder(found, e);
                            }}
                            title="Editar Carpeta"
                          >
                            <Pencil size={13} aria-hidden="true" style={{ marginRight: 4 }} />
                            Editar
                          </button>
                          <button
                            type="button"
                            className={styles.btnActionTable}
                            onClick={(e) => {
                              const found = folders.find((f) => f.id === activeFolder.id);
                              if (found) handleDeleteFolder(found, e);
                            }}
                            disabled={isUploading}
                            title="Eliminar Carpeta"
                          >
                            <Trash2 size={13} aria-hidden="true" style={{ marginRight: 4 }} />
                            Eliminar
                          </button>
                        </div>
                      )}
                    </div>
                    <p className={styles.folderDesc}>{activeFolder?.desc}</p>
                  </div>
                </div>

                {/* Folder Meta Specs */}
                <div className={styles.folderMetaSpecs}>
                  <div className={styles.metaCol}>
                    <span className={styles.metaLabel}>INVENTARIO</span>
                    <span className={styles.metaValAccent}>{activeFolder?.specs}</span>
                  </div>
                </div>
              </div>

              {/* Inner Folder Filing Grid: Documents & Ledger Items */}
              <div className={styles.ledgerContainer}>
                <div className={styles.ledgerSubheader}>
                  <span>Fichas &amp; Manuscritos en esta Carpeta</span>
                </div>

                {/* Ledger Table Layout */}
                <div className={styles.ledgerTableWrapper}>
                  <table className={styles.ledgerTable}>
                    <thead className={styles.ledgerThead}>
                      <tr>
                        <th className={styles.ledgerTh}>CÓDIGO</th>
                        <th className={styles.ledgerTh}>TÍTULO DEL DOCUMENTO</th>
                        <th className={styles.ledgerTh}>TIPO / FORMATO</th>
                        <th className={styles.ledgerTh}>REGISTRO</th>
                        <th className={styles.ledgerTh} style={{ textAlign: 'right' }}>ACCIÓN</th>
                      </tr>
                    </thead>
                    <tbody>
                      {folderItems.length === 0 ? (
                        <tr>
                          <td colSpan={5} className={styles.emptyTableTd}>
                            <div className={styles.emptyTableBox}>
                              {filesStatus === 'loading' ? (
                                <output className={styles.cargaPdf} aria-busy="true">
                                  <span className="visually-hidden">Cargando los PDF de esta carpeta…</span>
                                  <Esqueleto ancho="100%" alto="2.25rem" />
                                  <Esqueleto ancho="100%" alto="2.25rem" />
                                  <Esqueleto ancho="70%" alto="2.25rem" />
                                </output>
                              ) : (
                                <p className={styles.emptyTableText}>Esta carpeta no contiene notas, enlaces ni PDF todavía.</p>
                              )}
                              <div className={styles.emptyTableActions}>
                                <button
                                  type="button"
                                  className={styles.emptyTableBtn}
                                  onClick={() => fileInputRef.current?.click()}
                                  disabled={isUploading}
                                >
                                  + Subir PDF
                                </button>
                                <button
                                  type="button"
                                  className={styles.emptyTableBtn}
                                  onClick={handleOpenNewNote}
                                >
                                  + Nueva Nota
                                </button>
                                <button
                                  type="button"
                                  className={styles.emptyTableBtn}
                                  onClick={handleOpenNewLink}
                                >
                                  + Nuevo Enlace
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        folderItems.map((item) => (
                          <tr
                            key={item.id}
                            data-focus-id={item.type === 'link' ? `link:${item.id}` : undefined}
                            tabIndex={item.type === 'link' ? -1 : undefined}
                            className={styles.ledgerRow}
                          >
                            <td className={`${styles.ledgerTd} ${styles.docCode}`}>
                              <div className={styles.docCodeBox}>
                                <span className={styles.catalogRodHole} aria-hidden="true" />
                                {item.code}
                              </div>
                            </td>
                            <td className={styles.ledgerTd}>
                              <div className={styles.docTitleBox}>
                                {item.type === 'note' && (
                                  <FileText size={18} color="var(--color-text-primary)" aria-hidden="true" />
                                )}
                                {item.type === 'file' && (
                                  <FileUp size={18} color="var(--color-text-error)" aria-hidden="true" />
                                )}
                                {item.type === 'link' && (
                                  <ExternalLink size={18} color="var(--color-accent-teal, #5db8a6)" aria-hidden="true" />
                                )}
                                <span className={styles.docTitle}>{item.title}</span>
                              </div>
                            </td>
                            <td className={styles.ledgerTd}>
                              <span className={styles.docFormatPill}>{item.format}</span>
                            </td>
                            <td className={`${styles.ledgerTd} ${styles.docDate}`}>{item.date}</td>
                            <td className={styles.ledgerTd} style={{ textAlign: 'right' }}>
                              {item.type === 'file' && (
                                <div className={styles.fileActions}>
                                  <button type="button" className={styles.btnActionTable} onClick={() => void handleOpenFile(item.file)} aria-label={`Abrir ${item.title}`}>
                                    Abrir
                                  </button>
                                  <button type="button" className={styles.btnActionTable} onClick={() => void handleDownloadFile(item.file)} aria-label={`Descargar ${item.title}`}>
                                    Descargar
                                  </button>
                                  <button type="button" className={styles.btnActionTable} onClick={() => handleDeleteFile(item.file)} aria-label={`Eliminar ${item.title}`}>
                                    Eliminar
                                  </button>
                                </div>
                              )}
                              {item.type === 'note' && (
                                <div className={styles.fileActions}>
                                  <button type="button" className={styles.btnActionTable} onClick={() => handleOpenViewNote(item.note)} aria-label={`Ver ficha ${item.title}`}>
                                    Ver Ficha
                                  </button>
                                  <button type="button" className={styles.btnActionTable} onClick={() => handleDeleteNote(item.note)} aria-label={`Eliminar nota ${item.title}`}>
                                    Eliminar
                                  </button>
                                </div>
                              )}
                              {item.type === 'link' && (
                                <button
                                  type="button"
                                  className={styles.btnActionTable}
                                  onClick={() => handleOpenViewLink(item.link)}
                                  aria-label={`Ver ficha ${item.title}`}
                                >
                                  Ver Ficha
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Index Footnote & Quick Sub-Actions */}
                <div className={styles.ledgerFootnote}>
                  {filesStatus === 'error' && (
                    <p className={styles.filesError} role="alert">
                      No se pudieron cargar los PDF de este navegador. Recarga la página; si sigue, revisa que no estés en modo privado.
                    </p>
                  )}
                  <div className={styles.ledgerSubActions}>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/pdf,.pdf"
                      multiple
                      hidden
                      onChange={(e) => void handleUploadFiles(e)}
                      aria-label="Elegir PDF para subir"
                    />
                    <button
                      type="button"
                      className={styles.btnSubAction}
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isUploading || filesStatus === 'error'}
                    >
                      {isUploading ? 'Subiendo PDF…' : '+ Subir PDF (máx. 10 MB)'}
                    </button>
                    <button
                      type="button"
                      className={styles.btnSubAction}
                      onClick={handleOpenNewLink}
                      aria-label="+ Agregar Vínculo"
                    >
                      + Agregar Vínculo
                    </button>
                  </div>
                </div>
              </div>
            </Papel>
          </div>

          {/* Inactive Folders as Stacked Preview Strip */}
          <div className={styles.stackedPreviewGrid}>
            {displayFolders
              .filter((f) => f.id !== selectedFolderId)
              .slice(0, 3)
              .map((df) => (
                <button
                  key={df.id}
                  type="button"
                  className={styles.miniFolderCard}
                  onClick={() => setUserSelectedFolderId(df.id)}
                  aria-label={`Seleccionar carpeta ${df.name}`}
                >
                  <span className={styles.miniWatermark} aria-hidden="true">{df.num}</span>
                  <div className={styles.miniHeader}>
                    <span className={styles.miniTag}>{df.tag}</span>
                    <span style={{ color: 'var(--color-ink-muted, #6c6a64)' }}>{df.icon}</span>
                  </div>
                  <h4 className={styles.miniTitle}>{df.name}</h4>
                  <p className={styles.miniDesc}>{df.desc}</p>
                  <div className={styles.miniFooter}>
                    <span>{df.specs}</span>
                  </div>
                </button>
              ))}
          </div>
            </>
          )}
        </section>

        {/* Right: Tangible Paper Ephemera & Fast Capture (4 Cols) */}
        <div className={styles.ephemeraColumn}>
          {/* Sticky Adhesive Note with Gold Paperclip */}
          <div className={styles.stickyWrapper}>
            <div className={styles.goldClip} aria-hidden="true"></div>
            <div className={styles.stickyNote}>
              <div className={styles.stickyHeader}>
                <span className={styles.stickyLabel}>MANIFIESTO DEL TALLER</span>
                <Pin size={13} aria-hidden="true" />
              </div>
              <p className={styles.stickyQuote}>
                “Tus documentos y enlaces organizados como en un fichero de roble físico, 100% en tu navegador.”
              </p>
            </div>
          </div>

          {/* Quick Capture Card */}
          <Papel as="section" tinte={TINTE_DE_MODULO.carpetas} aria-label="Captura veloz de enlace">
            <div className={styles.quickCaptureCard}>
              <div className={styles.quickCaptureHeader}>
                <div className={styles.quickCaptureLead}>
                  <BookmarkPlus size={20} color="var(--color-text-primary)" aria-hidden="true" />
                  <h4 className={styles.quickCaptureTitle}>Captura Veloz de Enlace</h4>
                </div>
              </div>
              <p className={styles.quickCaptureDesc}>
                Pega una URL y elige la carpeta donde guardarla.
              </p>
              <form noValidate onSubmit={handleQuickCapture} className={styles.quickCaptureForm}>
                <input
                  type="url"
                  className={styles.inputUrl}
                  placeholder="https://..."
                  value={quickUrl}
                  onChange={(e) => setQuickUrl(e.target.value)}
                  aria-label="URL para captura veloz"
                />
                <div className={styles.quickCaptureRow}>
                  <select
                    className={styles.selectFolder}
                    value={quickFolderId}
                    onChange={(e) => setQuickFolderId(e.target.value)}
                    aria-label="Carpeta de destino"
                  >
                    {displayFolders.length === 0 && <option value="">Sin carpeta</option>}
                    {displayFolders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.num}. {f.name}
                      </option>
                    ))}
                  </select>
                  <button type="submit" className={styles.btnArchivar}>
                    Archivar
                  </button>
                </div>
              </form>
            </div>
          </Papel>

          {/* Storage Physical Analogy Widget */}
          <div className={styles.storageWidget}>
            <div className={styles.storageHeader}>
              <span className={styles.storageTitle}>Almacenamiento Local (localStorage)</span>
              <span className={styles.storageValue}>{formatBytes(storageBytes)} de ~{formatBytes(LOCALSTORAGE_QUOTA_BYTES)}</span>
            </div>
            <div className={styles.storageProgressBar}>
              <div
                className={styles.storageProgressFill}
                style={{ width: `${Math.min(100, (storageBytes / LOCALSTORAGE_QUOTA_BYTES) * 100)}%` }}
              ></div>
            </div>
            <div className={styles.storageFooter}>
              <span className={styles.shieldText}>
                <Shield size={14} color="#5db872" aria-hidden="true" />
                <span>Sin telemetría externa</span>
              </span>
              <button
                type="button"
                className={styles.btnBackupLink}
                onClick={() => void handleExportJson()}
              >
                Descargar copia completa (.json)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2: Catálogo de Vínculos & Recursos Web */}
      <section className={styles.catalogSection}>
        <div className={styles.catalogHeaderRow}>
          <div className={styles.catalogLead}>
            <div className={styles.catalogIconBox}>
              <BookmarkPlus size={20} aria-hidden="true" />
            </div>
            <div>
              <h3 className={styles.catalogTitle}>Catálogo de Vínculos &amp; Recursos Web</h3>
            </div>
          </div>

        </div>

        {/* Bento Grid of Ephemeral Bookmarks */}
        <div className={styles.bookmarkGrid}>
          {links.length === 0 ? (
            <div
              style={{
                gridColumn: '1 / -1',
                padding: '36px 20px',
                textAlign: 'center',
                backgroundColor: 'var(--color-surface-card)',
                borderRadius: 'var(--radius-md)',
                border: '1px dashed var(--color-hairline)',
                color: 'var(--color-ink-muted)',
              }}
            >
              <BookmarkPlus size={32} style={{ margin: '0 auto 12px auto', opacity: 0.6 }} aria-hidden="true" />
              <p style={{ margin: '0 0 6px 0', fontSize: '0.9375rem', fontWeight: 600, color: 'var(--color-ink)' }}>
                Sin marcadores guardados todavía
              </p>
              <p style={{ margin: '0 0 16px 0', fontSize: '0.8125rem' }}>
                Guarda tus enlaces y referencias web para tenerlos a mano en tu escritorio.
              </p>
              <button
                type="button"
                className={styles.pillBtn}
                style={{ margin: '0 auto' }}
                onClick={() => {
                  setEditingLink(null);
                  setIsLinkModalOpen(true);
                }}
              >
                + Guardar Enlace
              </button>
            </div>
          ) : (
            links.map((link) => {
              const folder = folders.find(f => f.id === link.folderId);
              const isOrphan = !folder;
              const badgeText = folder ? folder.name.toUpperCase() : 'VÍNCULO LOCAL';
              const domain = link.url.replace(/^https?:\/\//, '').split('/')[0];

              return (
                <Papel
                  key={link.id}
                  as="article"
                  tinte={TINTE_DE_MODULO.carpetas}
                  className={styles.bookmarkCardWrapper}
                  data-focus-id={isOrphan ? `link:${link.id}` : `link-card:${link.id}`}
                  tabIndex={isOrphan ? -1 : undefined}
                >
                  <div className={styles.bookmarkCard}>
                    <div>
                      <div className={styles.bookmarkTop}>
                        <span className={`${styles.bookmarkAreaBadge} ${styles.bookmarkAreaBadgePurple}`}>
                          {badgeText}
                        </span>
                        <div className={styles.userLinkActions}>
                          <a
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.bookmarkLinkAnchor}
                            aria-label={`Abrir ${link.title}`}
                          >
                            <ExternalLink size={16} aria-hidden="true" />
                          </a>
                          <button
                            type="button"
                            className={styles.iconBtn}
                            onClick={() => handleOpenEditLink(link)}
                            aria-label={`Editar vínculo ${link.title}`}
                          >
                            <Pencil size={14} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className={styles.iconBtn}
                            onClick={() => handleDeleteLink(link)}
                            aria-label={`Eliminar vínculo ${link.title}`}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                      <h4 className={styles.bookmarkCardTitle}>{link.title}</h4>
                      <p className={styles.bookmarkCardSnippet}>
                        {link.description || 'Vínculo web guardado en tu cartulina local.'}
                      </p>
                    </div>
                    <div className={styles.bookmarkCardFooter}>
                      <span className={styles.bookmarkDomain}>{domain}</span>
                      <span className={styles.bookmarkExtra}>{folder ? folder.name : 'Local'}</span>
                    </div>
                  </div>
                </Papel>
              );
            })
          )}
        </div>
      </section>

      {/* Modals for Folder & Link Creation */}
      <FolderModal
        isOpen={isFolderModalOpen}
        onClose={() => setIsFolderModalOpen(false)}
        onSave={handleSaveFolder}
        initialFolder={editingFolder}
      />

      <LinkModal
        isOpen={isLinkModalOpen}
        onClose={() => setIsLinkModalOpen(false)}
        onSave={handleSaveLink}
        initialLink={editingLink}
        defaultFolderId={activeFolder?.id}
        folders={folders}
      />

      <NoteModal
        isOpen={isNoteModalOpen}
        onClose={() => setIsNoteModalOpen(false)}
        onSave={handleSaveNote}
        initialNote={conBorrador(editingNote)}
        folders={folders}
      />
    </div>
  );
};
