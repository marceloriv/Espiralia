import React, { useState, useRef, useId } from 'react';
import { useHoy } from '../utils/useHoy';
import {
  Calendar,
  CloudOff,
  Download,
  ExternalLink,
  Mail,
  Send,
  Shield,
  UploadCloud,
  FileCheck2,
  CalendarCheck,
} from 'lucide-react';
import { sileo } from 'sileo';
import type { Profile, AgendaEvent } from '../types';
import { CATEGORIES, FILTER_LABELS, categoryOf } from './agenda/eventMapping';
import type { CategoryFilter } from './agenda/eventMapping';
import { StorageService, LOCALSTORAGE_QUOTA_BYTES } from '../services/storage';
import { recordBackup } from '../services/backupRecord';
import { UltimoRespaldo } from './common/UltimoRespaldo';
import { formatBytes } from '../utils/formatBytes';
import { downloadFile } from '../utils/downloadFile';
import { addDaysToDateStr, defaultEndTime, toLocalDateStr } from '../utils/localDate';
import { upcomingOccurrences } from './dashboard/dashboardData';
import { IcsService } from '../services/icsService';
import { VaultService } from '../services/vaultService';
import { Papel } from './common/Papel';
import { TINTE_DE_MODULO } from './common/tintes';
import styles from './IntegrationsView.module.css';

export interface IntegrationsViewProps {
  profile?: Profile;
  profileId?: string;
}

export const IntegrationsView: React.FC<IntegrationsViewProps> = ({ profile: propProfile, profileId }) => {
  const hoy = useHoy();
  const profile = propProfile ?? (profileId ? StorageService.getProfiles().find(p => p.id === profileId) : null) ?? {
    id: profileId || 'default',
    name: 'Usuario',
    avatar: 'U',
    createdAt: hoy.toISOString(),
  };
  const storageBytes = StorageService.getProfileStorageBytes(profile.id);
  const todayStr = toLocalDateStr(hoy);
  const [events, setEvents] = useState<AgendaEvent[]>(() => StorageService.getEvents(profile.id));
  const upcomingEvents = upcomingOccurrences(events, todayStr, 2);
  // El .ics se filtra por categoría de evento (las de la Agenda), no por área de tareas.
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('todas');
  const exportables = selectedCategory === 'todas' ? events : events.filter(ev => categoryOf(ev) === selectedCategory);
  const [ultimoRespaldo, setUltimoRespaldo] = useState(() => StorageService.getLastBackup(profile.id));
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const areaSelectId = useId();

  // Si cambia el perfil con la vista montada, se vuelve a cargar su información. Se ajusta durante el render (patrón de React) y no en un efecto.
  const [perfilCargado, setPerfilCargado] = useState(profile.id);
  if (perfilCargado !== profile.id) {
    setPerfilCargado(profile.id);
    setUltimoRespaldo(StorageService.getLastBackup(profile.id));
    setEvents(StorageService.getEvents(profile.id));
  }

  const handleExportIcs = () => {
    const icsContent = IcsService.exportToIcs(exportables);
    downloadFile(icsContent, `espiralia-agenda-${profile.name.toLowerCase().replace(/\s+/g, '-')}.ics`, 'text/calendar;charset=utf-8');

    try {
      sileo.success({ title: 'Archivo .ics generado y descargado con éxito' });
    } catch {
      // Ignorar
    }
  };

  const handleFileImport = (file: File) => {
    if (!file.name.endsWith('.ics')) {
      try {
        sileo.error({
          title: 'Formato no soportado',
          description: 'Por favor selecciona un archivo con extensión .ics',
        });
      } catch {
        // Ignorar
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      const parsed = IcsService.parseIcs(content, profile.id);
      if (parsed.length === 0) {
        try {
          sileo.warning({ title: 'No se encontraron eventos válidos en el archivo' });
        } catch {
          // Ignorar
        }
        return;
      }

      let savedCount = 0;
      for (const ev of parsed) {
        if (StorageService.saveEvent(ev) === false) break;
        savedCount++;
      }
      setEvents(StorageService.getEvents(profile.id));
      if (savedCount < parsed.length) return;
      try {
        sileo.success({
          title: 'Eventos importados con éxito',
          description: `Se han añadido ${parsed.length} eventos a tu agenda local.`,
        });
      } catch {
        // Ignorar
      }
    };
    reader.onerror = () => {
      try {
        sileo.error({ title: 'Error al leer el archivo' });
      } catch {
        // Ignorar
      }
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileImport(e.dataTransfer.files[0]);
    }
  };

  // Mismo respaldo que el del Acceso y el de Bóveda Offline, así que se puede restaurar.
  const handleExportFullVault = async () => {
    // Con los PDF de Carpetas si IndexedDB responde; si no, la copia sale igual sin ellos.
    const backup = await VaultService.exportProfileWithFiles(profile.id).catch(() => VaultService.exportProfile(profile.id));
    downloadFile(JSON.stringify(backup, null, 2), VaultService.backupFilename(profile.name, 'json'), 'application/json');
    recordBackup(profile.id);
    setUltimoRespaldo(StorageService.getLastBackup(profile.id));
    try {
      sileo.success({ title: 'Copia completa descargada', description: 'Restáurala desde Bóveda Offline.' });
    } catch {
      // Ignorar
    }
  };

  const formatGoogleCalendarUrl = (ev: AgendaEvent) => {
    const cleanDate = ev.date.replace(/-/g, '');
    const dates = ev.startTime
      ? `${cleanDate}T${ev.startTime.replace(/:/g, '')}00/${cleanDate}T${(ev.endTime || defaultEndTime(ev.startTime)).replace(/:/g, '')}00`
      : `${cleanDate}/${addDaysToDateStr(ev.date, 1).replace(/-/g, '')}`;
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
      ev.title
    )}&dates=${dates}&details=${encodeURIComponent(ev.notes ?? '')}`;
  };

  return (
    <div className={styles.container}>
      {/* Master Paper Planner Sheet */}
      <article className={styles.masterPaperSheet}>
        <div className={styles.headerRow}>
          {/* Sovereignty Sticky Note with Brass Paperclip */}
          <aside className={styles.sovereigntyPostit}>
            <div className={styles.brassPaperclip} aria-hidden="true">
              <svg fill="none" height="42" viewBox="0 0 24 42" width="24">
                <path
                  d="M7 10 V 28 C 7 32 17 32 17 28 V 6 C 17 2 3 2 3 8 V 32 C 3 39 21 39 21 30 V 12"
                  stroke="#B89552"
                  strokeLinecap="round"
                  strokeWidth="2.6"
                ></path>
              </svg>
            </div>
            <div>
              <span className={styles.postitLabel}>Aforismo</span>
              <p className={styles.postitQuote}>
                «Tus compromisos y pensamientos no necesitan servidores; viven en tu propio pliego ♡»
              </p>
              <span className={styles.postitAuthor}>Bóveda local de Espiralia</span>
            </div>
          </aside>

          {/* 1. Cabecera Editorial */}
          <header className={styles.header}>
            <div className={styles.titleRow}>
              <h1 className={styles.title}>Integraciones &amp; Enlace Externo</h1>
            </div>

            <p className={styles.subtitle}>
              Exporta e importa tu agenda en archivos .ics, sin servidores intermediarios ni cuentas en la nube. Tus datos viven en este navegador.
            </p>
          </header>
        </div>

        {/* Workspace Layout */}
        <div className={styles.workspaceLayout}>
          {/* Right Workbench Content */}
          <div className={styles.workbenchContent}>
            {/* 2. Banner de Auditoría y Privacidad */}
            <section className={styles.privacyBanner} aria-label="Auditoría de Privacidad">
              <div className={styles.bannerLeft}>
                <div className={styles.bannerIcon} aria-hidden="true">
                  <CloudOff size={24} />
                </div>
                <div>
                  <div className={styles.bannerHeadingRow}>
                    <h2 className={styles.bannerTitle}>Datos solo en este navegador</h2>
                  </div>
                  <p className={styles.bannerText}>
                    Los datos viven en el localStorage de este navegador. Los archivos .ics siguen el formato RFC 5545 y abren en Google Calendar y Apple Calendario.
                  </p>
                </div>
              </div>
            </section>

            {/* 3. Bento Grid */}
            <div className={styles.bentoGrid}>
              {/* Columna Izquierda: Google Calendar & iCal (.ics) */}
              <Papel as="article" tinte={TINTE_DE_MODULO.integraciones} aria-labelledby="gcal-heading">
                <div className={styles.cardLeft}>

                <div className={styles.cardHeader}>
                  <div className={styles.cardHeaderIdentity}>
                    <div className={styles.cardIconWrapper} aria-hidden="true">
                      <Calendar size={22} />
                    </div>
                    <div>
                      <h2 id="gcal-heading" className={styles.cardTitle}>
                        Google Calendar &amp; iCal (.ics)
                      </h2>
                      <p className={styles.cardSubtitle}>
                        Formato estándar RFC 5545 • Exporta e importa archivos
                      </p>
                    </div>
                  </div>
                  <span className={styles.tagNoOAuth}>Sin OAuth requerido</span>
                </div>

                {/* Opción A: Exportar */}
                <div className={styles.optionSection}>
                  <div className={styles.optionHeaderRow}>
                    <div className={styles.optionLabel}>
                      <span className={styles.optionDot} style={{ backgroundColor: 'var(--color-primary)' }} />
                      <span>Opción A: Generar Archivo de Exportación (.ics)</span>
                    </div>
                  </div>
                  <p className={styles.optionDesc}>
                    Genera un archivo universal descargable de inmediato. Puedes arrastrarlo o abrirlo directamente en Google Calendar web o cualquier gestor de calendario sin sincronizar credenciales.
                  </p>

                  <div className={styles.controlsGrid}>
                    <div className={styles.controlField}>
                      <label htmlFor={areaSelectId} className={styles.controlLabel}>Filtro por categoría</label>
                      <select
                        id={areaSelectId}
                        className={styles.selectInput}
                        value={selectedCategory}
                        onChange={(e) => setSelectedCategory(e.target.value as CategoryFilter)}
                      >
                        <option value="todas">Todas las categorías</option>
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>{FILTER_LABELS[c]}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className={styles.exportActionRow}>
                    <button type="button" className={styles.btnPrimary} onClick={handleExportIcs}>
                      <CalendarCheck size={18} aria-hidden="true" />
                      <span>Descargar archivo .ics</span>
                    </button>
                    <span className={styles.eventsReadyCount}>
                      {exportables.length} {exportables.length === 1 ? 'evento listo' : 'eventos listos'} para exportar
                    </span>
                  </div>
                </div>

                <div className={styles.divider} aria-hidden="true" />

                {/* Opción B: Dropzone de Importación */}
                <div className={styles.optionSection}>
                  <div className={styles.optionLabel}>
                    <span className={styles.optionDot} style={{ backgroundColor: '#5db8a6' }} />
                    <span>Opción B: Importar Eventos hacia Bóveda Local</span>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".ics,text/calendar"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        handleFileImport(e.target.files[0]);
                      }
                    }}
                  />
                  <button
                    type="button"
                    className={styles.dropzone}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Importar archivo de calendario .ics"
                    style={{ borderColor: isDragging ? 'var(--color-primary)' : undefined }}
                  >
                    <span className={styles.dropzoneIconWrapper} aria-hidden="true">
                      <UploadCloud size={22} />
                    </span>
                    <span className={styles.dropzoneText}>
                      Arrastra tu archivo <code className={styles.codeBadge}>.ics</code> aquí o{' '}
                      <span style={{ color: 'var(--color-text-primary)', textDecoration: 'underline' }}>
                        explora tu equipo
                      </span>
                    </span>
                    <span className={styles.dropzoneHint}>
                      Lectura directa vía FileReader API en memoria. Ningún dato sale de este equipo.
                    </span>
                  </button>
                </div>

                <div className={styles.divider} aria-hidden="true" />

                {/* Opción C: Atajos directos a Google Calendar Web */}
                <div className={styles.optionSection}>
                  <div className={styles.optionHeaderRow}>
                    <div className={styles.optionLabel}>
                      <span className={styles.optionDot} style={{ backgroundColor: '#e8a55a' }} />
                      <span>Opción C: Atajos Directos "A un solo clic" (Google Calendar Web)</span>
                    </div>
                  </div>
                  <p className={styles.optionDesc}>
                    Añade tus hitos más críticos a Google Calendar en una pestaña nueva sin conceder permisos de acceso ni login a tu cuenta personal.
                  </p>

                  <div className={styles.quickLinksList}>
                    {upcomingEvents.length === 0 ? (
                      <p className={styles.optionDesc}>Aún no tienes eventos próximos para añadir. Crea uno en Agenda.</p>
                    ) : (
                      upcomingEvents.map(ev => (
                        <div key={ev.id} className={styles.quickLinkCard}>
                          <div className={styles.quickLinkInfo}>
                            <span className={styles.optionDot} style={{ backgroundColor: 'var(--color-primary)' }} />
                            <div>
                              <p className={styles.quickLinkTitle}>{ev.title}</p>
                              <p className={styles.quickLinkMeta}>
                                {ev.date}
                                {ev.startTime ? ` • ${ev.startTime} hrs` : ''}
                              </p>
                            </div>
                          </div>
                          <a
                            className={styles.btnSecondaryAction}
                            href={formatGoogleCalendarUrl(ev)}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <span>Añadir a Google</span>
                            <ExternalLink size={14} aria-hidden="true" />
                          </a>
                        </div>
                      ))
                    )}
                  </div>
                </div>
                </div>
              </Papel>

              {/* Columna Derecha: Gmail & Auditoría (5 Cols) */}
              <div className={styles.rightColumn}>
                {/* Tarjeta 2: Gmail & Plantillas */}
                <Papel as="article" tinte={TINTE_DE_MODULO.integraciones} aria-labelledby="gmail-heading">
                <div className={styles.cardRight}>

                  <div className={styles.cardHeader}>
                    <div className={styles.cardHeaderIdentity}>
                      <div className={styles.cardIconWrapper} aria-hidden="true">
                        <Mail size={22} />
                      </div>
                      <div>
                        <h2 id="gmail-heading" className={styles.cardTitle}>
                          Correo &amp; Plantillas
                        </h2>
                        <p className={styles.cardSubtitle}>
                          Borrador de correo con un enlace mailto:
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className={styles.securityCallout}>
                    <div className={styles.calloutTitle}>
                      <Shield size={16} aria-hidden="true" />
                      <span>¿Por qué no requiere API Key ni login?</span>
                    </div>
                    <p className={styles.calloutText}>
                      Espiralia arma un enlace mailto: con el asunto y el texto. Tu programa de correo lo abre; Espiralia no envía nada.
                    </p>
                  </div>

                  <div className={styles.templateCard}>
                    <div className={styles.templateHeader}>
                      <span className={`${styles.templateTag} ${styles.templateTagPersonal}`}>Personal</span>
                    </div>
                    <h3 className={styles.templateSubject}>Recordatorio por correo</h3>
                    <p className={styles.templatePreview}>
                      Abre un borrador de correo con un recordatorio listo para editar y enviar.
                    </p>
                    <a
                      className={styles.btnFullWidth}
                      href="mailto:?subject=Recordatorio%20de%20Espiralia"
                    >
                      <Send size={16} aria-hidden="true" />
                      <span>Redactar recordatorio</span>
                    </a>
                  </div>
                </div>
                </Papel>

                {/* Tarjeta 3: Registro de Auditoría Local */}
                <Papel as="article" tinte={TINTE_DE_MODULO.integraciones} aria-labelledby="audit-heading">
                <div className={styles.cardRight}>
                  <div className={styles.cardHeader}>
                    <div className={styles.cardHeaderIdentity}>
                      <div className={styles.cardIconWrapper} style={{ color: 'var(--color-text-success)' }} aria-hidden="true">
                        <FileCheck2 size={22} />
                      </div>
                      <div>
                        <h3 id="audit-heading" className={styles.cardTitle}>
                          Copia completa
                        </h3>
                        <p className={styles.cardSubtitle}>
                          Respaldo de este perfil en un archivo JSON
                        </p>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    className={styles.btnDownloadFullVault}
                    onClick={() => { void handleExportFullVault(); }}
                  >
                    <Download size={16} color="var(--color-text-primary)" aria-hidden="true" />
                    <span>Descargar copia completa (.json)</span>
                  </button>
                  <p className={styles.vaultSubhint}>
                    Es el mismo respaldo de Bóveda Offline: úsalo ahí para restaurar el perfil, con cifrado opcional.
                  </p>
                  <UltimoRespaldo fecha={ultimoRespaldo} />
                </div>
                </Papel>
              </div>
            </div>
          </div>
        </div>

        {/* Sheet Bottom Editorial Mantra */}
        <div className={styles.sheetBottomMantra}>
          <div className={styles.mantraStorage}>
            <span>Almacenamiento Local: <strong style={{ color: 'var(--color-ink)' }}>{formatBytes(storageBytes)} de ~{formatBytes(LOCALSTORAGE_QUOTA_BYTES)}</strong> (localStorage)</span>
          </div>
        </div>
      </article>

    </div>
  );
};
