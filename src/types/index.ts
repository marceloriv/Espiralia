import type { EventFormState } from '../components/agenda/eventForm';

export type Priority = 'alta' | 'media' | 'baja';

export type EventCategory = 'trabajo' | 'personal' | 'urgente' | 'estudio' | 'universidad';

export type PlannerPeriod = 'semanal' | 'mensual';

export type TimeSlot = 'mañana' | 'tarde' | 'noche' | 'meta';

export type ViewType = 'dashboard' | 'agenda' | 'planner' | 'todo' | 'notes' | 'folders' | 'integrations';

export interface Profile {
  id: string;
  name: string;
  avatar: string;
  /** Legado: PIN en texto plano. Se migra a pinHash/pinSalt al abrir la pantalla de perfiles. */
  pin?: string;
  pinHash?: string; // PBKDF2-SHA-256, hex de 32 bytes
  pinSalt?: string; // hex de 16 bytes
  pinIterations?: number; // iteraciones PBKDF2; ausente = 100000 (perfiles anteriores)
  createdAt: string;
}

export interface EventRecurrence {
  daysOfWeek: number[]; // 0 = domingo … 6 = sábado
  until?: string; // YYYY-MM-DD inclusive
}

export interface AgendaEvent {
  id: string;
  profileId: string;
  title: string;
  date: string; // YYYY-MM-DD hora local; en recurrentes = inicio de la serie
  startTime?: string; // HH:mm; ausente = todo el día
  endTime?: string; // HH:mm; ausente con startTime = 1 h
  category?: EventCategory;
  notes?: string;
  recurrence?: EventRecurrence;
}

export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Domingo, 1 = Lunes, ..., 6 = Sábado

export interface PlannerBlock {
  id: string;
  profileId: string;
  period: PlannerPeriod;
  timeSlot: TimeSlot;
  title: string;
  priority: Priority;
  notes?: string;
  completed: boolean;
  dayOfWeek?: DayOfWeek;
  time?: string;
  /** Semana ISO 'AAAA-Www'. Ausente en bloques de versiones anteriores: cuentan como de la semana en curso. */
  weekKey?: string;
}

export interface GoalSubItem {
  id: string;
  title: string;
  completed: boolean;
}

export interface Goal {
  id: string;
  profileId: string;
  title: string;
  description?: string;
  category?: string;
  period: PlannerPeriod;
  items: GoalSubItem[];
  createdAt: string;
}

export type TaskStatus = 'pendiente' | 'en_progreso' | 'completada';

export interface Area {
  id: string;
  profileId: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface TodoItem {
  id: string;
  profileId: string;
  title: string;
  areaId: string;
  category?: string;
  priority: Priority;
  status: TaskStatus;
  completed?: boolean;
  dueDate?: string; // YYYY-MM-DD hora local
  createdAt: string;
}

export interface Folder {
  id: string;
  profileId: string;
  name: string;
  color?: string;
  createdAt: string;
}

export interface Note {
  id: string;
  profileId: string;
  folderId?: string;
  areaId?: string;
  title: string;
  content: string;
  isReflection?: boolean;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
}

/** PDF subido a una carpeta. El contenido (Blob) vive en IndexedDB, no en localStorage (src/services/fileStore.ts). */
export interface StoredFile {
  id: string;
  profileId: string;
  folderId?: string;
  name: string;
  size: number; // bytes
  createdAt: string; // ISO 8601
}

export interface LinkItem {
  id: string;
  profileId: string;
  folderId?: string;
  areaId?: string;
  title: string;
  url: string;
  description?: string;
  createdAt: string;
}


export interface HabitTrackerItem {
  id: string;
  profileId: string;
  name: string;
  /** Lunes a domingo de la semana `weekKey`. */
  daysCompleted: boolean[];
  category?: string;
  /** Semana ISO de las marcas. Ausente en hábitos de versiones anteriores: cuentan como de la semana en curso. */
  weekKey?: string;
}

/** Ánimo del día que comparten el Dashboard y la Agenda. */
export type Disposition = 'plena' | 'calma' | 'neutra' | 'cansada';

export interface MoodEntry {
  id: string;
  profileId: string;
  date: string;
  moonPhase?: 'new' | 'crescent' | 'full';
  energyLevel?: 'low' | 'medium' | 'high';
  note?: string;
  disposition?: Disposition;
}

export type FilterStatus = 'todas' | 'pendientes' | 'en_progreso' | 'completadas';

export type CategoryFilter = EventCategory | 'todas';

export type TabType = 'all' | 'reflections' | 'quick';

export type NavigationTargetType = 'todo' | 'event' | 'note' | 'goal' | 'planner' | 'link';

export interface PendingJump {
  targetView: ViewType;
  entityType: NavigationTargetType;
  entityId: string;
  nonce: number;
}

export interface SessionViewFilters {
  todo?: { selectedAreaId: string; filterStatus: FilterStatus };
  planner?: { weekOffset: number; priorityFilter: 'todas' | Priority };
  agenda?: { filter: CategoryFilter; selectedDate: string };
  notes?: { activeTomo: string; activeTab: TabType; activeNoteId: string | null };
  folders?: { selectedFolderId: string | null };
  // Borradores sin guardar. Solo en memoria: un perfil con PIN no deja texto a la vista al bloquearse.
  todoDraft?: { title: string; areaId: string; priority: Priority; dueDate: string };
  /** Por destino: el id de la nota, o 'nuevo:<tomo>' si el tomo muestra su hoja en blanco. */
  noteDrafts?: Record<string, { title: string; content: string }>;
  agendaForm?: EventFormState;
  /** Tarea y evento rápidos del espacio de cada área. */
  areaDrafts?: Record<string, { todo: string; event: string }>;
}

