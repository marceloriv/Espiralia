import type { Profile, AgendaEvent, PlannerBlock, TodoItem, Area, TaskStatus, Priority, Goal, Note, Folder, LinkItem, HabitTrackerItem, MoodEntry, Disposition } from '../types';
import { isoWeekKey, parseIsoWeekMonday } from '../utils/localDate';

const PROFILES_KEY = 'espiralia_profiles';
const ACTIVE_PROFILE_KEY = 'espiralia_active_profile_id';

const getScopedKey = (profileId: string, domain: string) => `espiralia_${profileId}_${domain}`;

/** Semana de un bloque del Planner. Los guardados antes de que existiera `weekKey` o con formato corrupto cuentan como de la semana de `hoy`. */
export const blockWeekKey = (block: PlannerBlock, hoy: Date = new Date()): string =>
  block.weekKey && parseIsoWeekMonday(block.weekKey) ? block.weekKey : isoWeekKey(hoy);

const SEMANA_SIN_MARCAS = (): boolean[] => Array<boolean>(7).fill(false);

const readPrimitiveString = (value: unknown, fallback: string): string => {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  return fallback;
};

export const STORAGE_ERROR_EVENT = 'espiralia:storage-error';

/** Cuota típica de localStorage por origen en navegadores de escritorio y móvil. */
export const LOCALSTORAGE_QUOTA_BYTES = 5 * 1024 * 1024;

/** Escribe en localStorage sin lanzar: ante QuotaExceededError avisa con STORAGE_ERROR_EVENT y devuelve false. */
function writeItem(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    window.dispatchEvent(new CustomEvent(STORAGE_ERROR_EVENT, { detail: { key } }));
    return false;
  }
}

// ponytail: persistencia directa y sincrónica en localStorage. Si un perfil excede 5MB (QuotaExceeded), migrar a IndexedDB asíncrono.
function getScopedList<T>(key: string): T[] {
  try {
    const data = localStorage.getItem(key);
    if (!data) return [];
    const parsed: unknown = JSON.parse(data);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function saveScopedItem<T extends { id: string }>(key: string, item: T): boolean {
  const list = getScopedList<T>(key);
  const existingIndex = list.findIndex(i => i.id === item.id);
  if (existingIndex >= 0) {
    list[existingIndex] = item;
  } else {
    list.push(item);
  }
  return writeItem(key, JSON.stringify(list));
}

function deleteScopedItem<T extends { id: string }>(key: string, id: string): boolean {
  const list = getScopedList<T>(key).filter(i => i.id !== id);
  return writeItem(key, JSON.stringify(list));
}

function getScopedData<T>(key: string, fallback: T): T {
  try {
    const data = localStorage.getItem(key);
    return data ? (JSON.parse(data) as T) : fallback;
  } catch {
    return fallback;
  }
}

const DEFAULT_AREAS = [
  { name: 'Estudios', color: '#7b8c9e' },
  { name: 'Personal', color: '#5a826d' },
  { name: 'Universidad', color: '#8b5cf6' },
  { name: 'General', color: '#6b7280' },
];

export const StorageService = {
  // Profiles
  getProfiles(): Profile[] {
    return getScopedList<Profile>(PROFILES_KEY);
  },

  saveProfile(profile: Profile): boolean {
    return saveScopedItem(PROFILES_KEY, profile);
  },

  deleteProfile(id: string): boolean {
    if (!deleteScopedItem<Profile>(PROFILES_KEY, id)) return false;

    // Cascade delete profile data
    const domains = ['events', 'planner', 'goals', 'todos', 'areas', 'notes', 'folders', 'links', 'habits', 'moods', 'distractions', 'daily_energy', 'daily_focus', 'last_backup'];
    for (const d of domains) {
      localStorage.removeItem(getScopedKey(id, d));
    }
    // Los PDF de Carpetas viven en IndexedDB; import() para no cargar fileStore en el arranque.
    void import('./fileStore').then(m => m.deleteProfileFiles(id)).catch(() => {});

    if (this.getActiveProfileId() === id) {
      this.clearActiveProfileId();
    }
    return true;
  },

  /** Fecha ISO del último respaldo descargado. Es del navegador: no viaja en el respaldo ni la toca restaurar. */
  getLastBackup(profileId: string): string | null {
    const value = localStorage.getItem(getScopedKey(profileId, 'last_backup'));
    return value && !Number.isNaN(Date.parse(value)) ? value : null;
  },

  setLastBackup(profileId: string, iso: string): boolean {
    return writeItem(getScopedKey(profileId, 'last_backup'), iso);
  },

  /** Bytes que ocupa un perfil en localStorage (UTF-16: 2 bytes por carácter de clave y valor). */
  getProfileStorageBytes(profileId: string): number {
    const prefix = `espiralia_${profileId}_`;
    let chars = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(prefix)) chars += key.length + (localStorage.getItem(key)?.length ?? 0);
    }
    return chars * 2;
  },

  getActiveProfileId(): string | null {
    return localStorage.getItem(ACTIVE_PROFILE_KEY);
  },

  setActiveProfileId(id: string): boolean {
    return writeItem(ACTIVE_PROFILE_KEY, id);
  },

  clearActiveProfileId(): void {
    localStorage.removeItem(ACTIVE_PROFILE_KEY);
  },

  // Agenda Events
  getEvents(profileId: string): AgendaEvent[] {
    return getScopedList<AgendaEvent>(getScopedKey(profileId, 'events'));
  },

  saveEvent(event: AgendaEvent): boolean {
    return saveScopedItem(getScopedKey(event.profileId, 'events'), event);
  },

  deleteEvent(profileId: string, eventId: string): boolean {
    return deleteScopedItem<AgendaEvent>(getScopedKey(profileId, 'events'), eventId);
  },

  // Planner
  getPlanner(profileId: string): PlannerBlock[] {
    return getScopedList<PlannerBlock>(getScopedKey(profileId, 'planner'));
  },

  savePlanner(block: PlannerBlock): boolean {
    return saveScopedItem(getScopedKey(block.profileId, 'planner'), block);
  },

  deletePlanner(profileId: string, blockId: string): boolean {
    return deleteScopedItem<PlannerBlock>(getScopedKey(profileId, 'planner'), blockId);
  },
  /** Borra los bloques semanales de una semana ISO y devuelve cuántos borró; las demás semanas y periodos se conservan. */
  clearWeeklyPlanner(profileId: string, weekKey: string = isoWeekKey(new Date())): number {
    const key = getScopedKey(profileId, 'planner');
    const list = getScopedList<PlannerBlock>(key);
    const kept = list.filter(b => b.period !== 'semanal' || blockWeekKey(b) !== weekKey);
    if (!writeItem(key, JSON.stringify(kept))) return 0;
    return list.length - kept.length;
  },

  // Goals
  getGoals(profileId: string): Goal[] {
    return getScopedList<Goal>(getScopedKey(profileId, 'goals'));
  },

  saveGoal(goal: Goal): boolean {
    return saveScopedItem(getScopedKey(goal.profileId, 'goals'), goal);
  },

  deleteGoal(profileId: string, goalId: string): boolean {
    return deleteScopedItem<Goal>(getScopedKey(profileId, 'goals'), goalId);
  },

  // Areas
  getAreas(profileId: string): Area[] {
    try {
      const data = localStorage.getItem(getScopedKey(profileId, 'areas'));
      if (data) {
        const parsed: unknown = JSON.parse(data);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed as Area[];
      }
      const seeded: Area[] = DEFAULT_AREAS.map((def, idx) => ({
        id: `area-${idx + 1}-${Date.now()}`,
        profileId,
        name: def.name,
        color: def.color,
        createdAt: new Date().toISOString(),
      }));
      writeItem(getScopedKey(profileId, 'areas'), JSON.stringify(seeded));
      return seeded;
    } catch {
      return [];
    }
  },

  saveArea(area: Area): boolean {
    return saveScopedItem(getScopedKey(area.profileId, 'areas'), area);
  },

  deleteArea(profileId: string, areaId: string): boolean {
    const list = this.getAreas(profileId).filter(a => a.id !== areaId);
    if (!writeItem(getScopedKey(profileId, 'areas'), JSON.stringify(list))) return false;

    // Reasignar tareas huérfanas al área General o la primera disponible
    const fallbackArea = list.find(a => a.name.toLowerCase() === 'general') ?? list[0];
    if (fallbackArea) {
      const todos = this.getTodos(profileId);
      let changed = false;
      for (const t of todos) {
        if (t.areaId === areaId) {
          t.areaId = fallbackArea.id;
          changed = true;
        }
      }
      if (changed) {
        writeItem(getScopedKey(profileId, 'todos'), JSON.stringify(todos));
      }
    }

    // Notas y vínculos no necesitan área: quedan sin ella en vez de apuntar a una que ya no existe.
    for (const domain of ['notes', 'links']) {
      const items = getScopedList<{ areaId?: string }>(getScopedKey(profileId, domain));
      if (items.some(i => i.areaId === areaId)) {
        writeItem(getScopedKey(profileId, domain), JSON.stringify(items.map(i => (i.areaId === areaId ? { ...i, areaId: undefined } : i))));
      }
    }
    return true;
  },

  // Todos
  getTodos(profileId: string): TodoItem[] {
    try {
      const data = localStorage.getItem(getScopedKey(profileId, 'todos'));
      const parsed: unknown = data ? JSON.parse(data) : [];
      if (!Array.isArray(parsed)) return [];
      const rawList = parsed as Array<Record<string, unknown>>;

      const areas = this.getAreas(profileId);
      const defaultArea = areas.find(a => a.name.toLowerCase() === 'general') ?? areas[0];

      return rawList.map(raw => {
        const status: TaskStatus = (raw.status as TaskStatus) ?? (raw.completed ? 'completada' : 'pendiente');
        let areaId = typeof raw.areaId === 'string' ? raw.areaId : undefined;
        if (!areaId && typeof raw.category === 'string') {
          const match = areas.find(a => a.name.toLowerCase() === (raw.category as string).toLowerCase());
          areaId = match ? match.id : defaultArea?.id;
        }
        if (!areaId && defaultArea) {
          areaId = defaultArea.id;
        }

        return {
          id: readPrimitiveString(raw.id, `todo-${Date.now()}`),
          profileId: readPrimitiveString(raw.profileId, profileId),
          title: readPrimitiveString(raw.title, ''),
          priority: (raw.priority as Priority) ?? 'media',
          createdAt: readPrimitiveString(raw.createdAt, new Date().toISOString()),
          dueDate: typeof raw.dueDate === 'string' ? raw.dueDate : undefined,
          status,
          completed: status === 'completada',
          areaId: areaId ?? 'default',
        };
      });
    } catch {
      return [];
    }
  },

  saveTodo(todo: TodoItem): boolean {
    const list = this.getTodos(todo.profileId);
    const status: TaskStatus = todo.status ?? (todo.completed ? 'completada' : 'pendiente');
    const normalized: TodoItem = {
      ...todo,
      status,
      completed: status === 'completada',
    };
    const existingIndex = list.findIndex(t => t.id === todo.id);
    if (existingIndex >= 0) {
      list[existingIndex] = normalized;
    } else {
      list.push(normalized);
    }
    return writeItem(getScopedKey(todo.profileId, 'todos'), JSON.stringify(list));
  },

  deleteTodo(profileId: string, todoId: string): boolean {
    return deleteScopedItem<TodoItem>(getScopedKey(profileId, 'todos'), todoId);
  },

  toggleTodo(profileId: string, todoId: string): boolean {
    const list = this.getTodos(profileId);
    const todo = list.find(t => t.id === todoId);
    if (todo) {
      if (todo.status === 'completada') {
        todo.status = 'pendiente';
        todo.completed = false;
      } else {
        todo.status = 'completada';
        todo.completed = true;
      }
      return writeItem(getScopedKey(profileId, 'todos'), JSON.stringify(list));
    }
    return false;
  },

  setTodoStatus(profileId: string, todoId: string, status: TaskStatus): boolean {
    const list = this.getTodos(profileId);
    const todo = list.find(t => t.id === todoId);
    if (todo) {
      todo.status = status;
      todo.completed = status === 'completada';
      return writeItem(getScopedKey(profileId, 'todos'), JSON.stringify(list));
    }
    return false;
  },

  // Notes
  getNotes(profileId: string): Note[] {
    return getScopedList<Note>(getScopedKey(profileId, 'notes'));
  },

  saveNote(note: Note): boolean {
    return saveScopedItem(getScopedKey(note.profileId, 'notes'), note);
  },

  deleteNote(profileId: string, noteId: string): boolean {
    return deleteScopedItem<Note>(getScopedKey(profileId, 'notes'), noteId);
  },

  // Folders
  getFolders(profileId: string): Folder[] {
    return getScopedList<Folder>(getScopedKey(profileId, 'folders'));
  },

  saveFolder(folder: Folder): boolean {
    return saveScopedItem(getScopedKey(folder.profileId, 'folders'), folder);
  },

  deleteFolder(profileId: string, folderId: string): boolean {
    if (!deleteScopedItem<Folder>(getScopedKey(profileId, 'folders'), folderId)) return false;
    // Sus notas y vínculos quedan sin carpeta, como avisa la confirmación; los tomos de Notas ('tomo-0X') no se tocan.
    for (const domain of ['notes', 'links']) {
      const items = getScopedList<{ folderId?: string }>(getScopedKey(profileId, domain));
      if (items.some(i => i.folderId === folderId)) {
        writeItem(getScopedKey(profileId, domain), JSON.stringify(items.map(i => (i.folderId === folderId ? { ...i, folderId: undefined } : i))));
      }
    }
    return true;
  },

  // Links
  getLinks(profileId: string): LinkItem[] {
    return getScopedList<LinkItem>(getScopedKey(profileId, 'links'));
  },

  saveLink(link: LinkItem): boolean {
    return saveScopedItem(getScopedKey(link.profileId, 'links'), link);
  },

  deleteLink(profileId: string, linkId: string): boolean {
    return deleteScopedItem<LinkItem>(getScopedKey(profileId, 'links'), linkId);
  },

  // Habits
  /**
   * Hábitos con las marcas de la semana pedida (por defecto, la actual). Las marcas guardadas son de una sola semana:
   * si son de otra, el hábito llega sin marcar. Sin `weekKey` (versiones anteriores) cuentan como de la semana pedida.
   */
  getHabits(profileId: string, weekKey: string = isoWeekKey(new Date())): HabitTrackerItem[] {
    return getScopedList<HabitTrackerItem>(getScopedKey(profileId, 'habits')).map(h =>
      h.weekKey && h.weekKey !== weekKey ? { ...h, daysCompleted: SEMANA_SIN_MARCAS(), weekKey } : h,
    );
  },

  saveHabit(habit: HabitTrackerItem): boolean {
    return saveScopedItem(getScopedKey(habit.profileId, 'habits'), habit);
  },

  deleteHabit(profileId: string, habitId: string): boolean {
    return deleteScopedItem<HabitTrackerItem>(getScopedKey(profileId, 'habits'), habitId);
  },

  toggleHabitDay(profileId: string, habitId: string, dayIndex: number, weekKey: string = isoWeekKey(new Date())): boolean {
    const habits = this.getHabits(profileId, weekKey);
    const habit = habits.find(h => h.id === habitId);
    if (!habit) return false;

    const days = [...(habit.daysCompleted ?? SEMANA_SIN_MARCAS())];
    while (days.length < 7) {
      days.push(false);
    }
    days[dayIndex] = !days[dayIndex];
    return this.saveHabit({ ...habit, daysCompleted: days, weekKey });
  },

  // Distractions
  getDistractions(profileId: string): string[] {
    return getScopedData<string[]>(getScopedKey(profileId, 'distractions'), []);
  },

  saveDistractions(profileId: string, items: string[]): boolean {
    return writeItem(getScopedKey(profileId, 'distractions'), JSON.stringify(items));
  },

  // Moods
  getMoods(profileId: string): MoodEntry[] {
    return getScopedList<MoodEntry>(getScopedKey(profileId, 'moods'));
  },

  saveMood(mood: MoodEntry): boolean {
    return saveScopedItem(getScopedKey(mood.profileId, 'moods'), mood);
  },

  getTodayMood(profileId: string, dateStr: string): string | undefined {
    const data = getScopedData<Record<string, string>>(getScopedKey(profileId, 'daily_energy'), {});
    return data[dateStr];
  },

  setTodayMood(profileId: string, dateStr: string, energy: string): boolean {
    const key = getScopedKey(profileId, 'daily_energy');
    const data = getScopedData<Record<string, string>>(key, {});
    data[dateStr] = energy;
    return writeItem(key, JSON.stringify(data));
  },

  getTodayDisposition(profileId: string, dateStr: string): Disposition | undefined {
    return this.getMoods(profileId).find(m => m.date === dateStr)?.disposition;
  },

  setTodayDisposition(profileId: string, dateStr: string, disposition: Disposition): boolean {
    const existing = this.getMoods(profileId).find(m => m.date === dateStr);
    return this.saveMood({ ...(existing ?? { id: `mood-${dateStr}`, profileId, date: dateStr }), disposition });
  },

  /** Foco fijado del Dashboard: fecha local -> id de la tarea. */
  getTodayFocus(profileId: string, dateStr: string): string | undefined {
    return getScopedData<Record<string, string>>(getScopedKey(profileId, 'daily_focus'), {})[dateStr];
  },

  setTodayFocus(profileId: string, dateStr: string, todoId: string | null): boolean {
    const key = getScopedKey(profileId, 'daily_focus');
    const data = getScopedData<Record<string, string>>(key, {});
    if (todoId) data[dateStr] = todoId;
    else delete data[dateStr];
    return writeItem(key, JSON.stringify(data));
  },

  /** Un dominio del perfil tal como está guardado, sin normalizar (respaldos). */
  getDomain<T>(profileId: string, domain: string, fallback: T): T {
    return getScopedData<T>(getScopedKey(profileId, domain), fallback);
  },

  /**
   * Instantánea en crudo de la lista de perfiles y de unos dominios de un perfil. Devuelve cómo reponerla;
   * la reposición da false si alguna clave no se pudo volver a escribir.
   */
  snapshotProfile(profileId: string, domains: string[]): () => boolean {
    const keys = [PROFILES_KEY, ...domains.map(domain => getScopedKey(profileId, domain))];
    const before = keys.map(key => [key, localStorage.getItem(key)] as const);
    return () => {
      const changed = before.filter(([key, value]) => localStorage.getItem(key) !== value);
      // Primero se quitan todas las claves tocadas: así los valores anteriores caben en la cuota.
      changed.forEach(([key]) => localStorage.removeItem(key));
      let complete = true;
      for (const [key, value] of changed) {
        if (value !== null && !writeItem(key, value)) complete = false;
      }
      return complete;
    };
  },

  /** Reemplaza un dominio completo del perfil (restauración de respaldos). */
  replaceDomain(profileId: string, domain: string, value: unknown): boolean {
    return writeItem(getScopedKey(profileId, domain), JSON.stringify(value));
  },
};
