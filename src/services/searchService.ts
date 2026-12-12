import type { ViewType } from '../types';
import { StorageService } from './storage';
import { yieldNow } from '../utils/scheduler';

export type SearchResultType = 'todo' | 'event' | 'note' | 'goal' | 'planner' | 'link';

export interface SearchResultItem {
  id: string;
  type: SearchResultType;
  title: string;
  subtitle?: string;
  badge?: string;
  dateInfo?: string;
  targetView: ViewType;
  score: number;
}

export interface GroupedSearchResults {
  todos: SearchResultItem[];
  events: SearchResultItem[];
  notes: SearchResultItem[];
  goals: SearchResultItem[];
  planner: SearchResultItem[];
  links: SearchResultItem[];
  totalCount: number;
}

export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function calculateScore(
  tokens: string[],
  normalizedQuery: string,
  title: string,
  meta: string,
  content: string
): number | null {
  const normTitle = normalizeSearchText(title);
  const normMeta = normalizeSearchText(meta);
  const normContent = normalizeSearchText(content);
  const fullText = `${normTitle} ${normMeta} ${normContent}`;

  // Todos los tokens deben coincidir en el texto completo
  const allMatch = tokens.every(token => fullText.includes(token));
  if (!allMatch) return null;

  let score = 0;
  if (normTitle === normalizedQuery) {
    score += 20;
  } else if (normTitle.startsWith(normalizedQuery)) {
    score += 15;
  } else if (tokens.every(token => normTitle.includes(token))) {
    score += 10;
  } else if (tokens.some(token => normTitle.includes(token))) {
    score += 5;
  }

  if (tokens.some(token => normMeta.includes(token))) {
    score += 3;
  }

  if (tokens.some(token => normContent.includes(token))) {
    score += 1;
  }

  return score;
}

const DAYS_MAP = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const sortByScore = (a: SearchResultItem, b: SearchResultItem) => b.score - a.score;

interface MatchCandidate {
  title: string;
  meta: string;
  content: string;
  build: (score: number) => SearchResultItem;
}

async function collectMatches<T>(
  items: T[],
  tokens: string[],
  normalizedQuery: string,
  describe: (item: T) => MatchCandidate,
): Promise<SearchResultItem[]> {
  const matches: SearchResultItem[] = [];
  for (const item of items) {
    const candidate = describe(item);
    const score = calculateScore(tokens, normalizedQuery, candidate.title, candidate.meta, candidate.content);
    if (score !== null) {
      matches.push(candidate.build(score));
    }
    await yieldNow();
  }
  matches.sort(sortByScore);
  return matches;
}

export const SearchService = {
  async search(profileId: string, rawQuery: string): Promise<GroupedSearchResults> {
    const emptyResult: GroupedSearchResults = {
      todos: [],
      events: [],
      notes: [],
      goals: [],
      planner: [],
      links: [],
      totalCount: 0,
    };

    const trimmed = rawQuery.trim();
    if (trimmed.length < 2) {
      return emptyResult;
    }

    const normalizedQuery = normalizeSearchText(trimmed);
    const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) {
      return emptyResult;
    }

    const areaMap = new Map(StorageService.getAreas(profileId).map(a => [a.id, a.name]));
    const folderMap = new Map(StorageService.getFolders(profileId).map(f => [f.id, f.name]));

    const todos = await collectMatches(StorageService.getTodos(profileId), tokens, normalizedQuery, todo => {
      const areaName = areaMap.get(todo.areaId) || todo.category || 'General';
      return {
        title: todo.title,
        meta: `${areaName} ${todo.priority} ${todo.status} ${todo.category || ''}`,
        content: '',
        build: score => ({
          id: todo.id,
          type: 'todo',
          title: todo.title,
          subtitle: `Prioridad: ${todo.priority} · Estado: ${todo.status}`,
          badge: areaName,
          dateInfo: todo.dueDate,
          targetView: 'todo',
          score,
        }),
      };
    });

    const events = await collectMatches(StorageService.getEvents(profileId), tokens, normalizedQuery, ev => {
      const category = ev.category || 'general';
      const timeRange = ev.startTime ? `${ev.startTime} - ${ev.endTime || ''}` : undefined;
      return {
        title: ev.title,
        meta: `${category} ${ev.startTime || ''} ${ev.endTime || ''}`,
        content: ev.notes || '',
        build: score => ({
          id: ev.id,
          type: 'event',
          title: ev.title,
          subtitle: ev.notes || timeRange,
          badge: category,
          dateInfo: ev.date,
          targetView: 'agenda',
          score,
        }),
      };
    });

    const notes = await collectMatches(StorageService.getNotes(profileId), tokens, normalizedQuery, note => {
      const folderName = note.folderId ? folderMap.get(note.folderId) : undefined;
      return {
        title: note.title,
        meta: `${folderName || ''} ${(note.tags || []).join(' ')}`,
        content: note.content,
        build: score => ({
          id: note.id,
          type: 'note',
          title: note.title,
          subtitle: note.content.slice(0, 100),
          badge: folderName || 'Reflexión',
          dateInfo: note.updatedAt || note.createdAt,
          targetView: 'notes',
          score,
        }),
      };
    });

    const goals = await collectMatches(StorageService.getGoals(profileId), tokens, normalizedQuery, goal => {
      const itemsList = goal.items || [];
      const completedCount = itemsList.filter(i => i.completed).length;
      return {
        title: goal.title,
        meta: `${goal.period} ${itemsList.map(i => i.title).join(' ')} ${goal.category || ''}`,
        content: goal.description || '',
        build: score => ({
          id: goal.id,
          type: 'goal',
          title: goal.title,
          subtitle: goal.description || `${completedCount}/${itemsList.length} sub-tareas completadas`,
          badge: `Meta ${goal.period}`,
          dateInfo: goal.createdAt,
          targetView: 'planner',
          score,
        }),
      };
    });

    const planner = await collectMatches(StorageService.getPlanner(profileId), tokens, normalizedQuery, block => {
      const dayName = block.dayOfWeek !== undefined ? DAYS_MAP[block.dayOfWeek] : '';
      const dayPart = dayName ? ` · ${dayName}` : '';
      const timePart = block.time ? ` (${block.time})` : '';
      return {
        title: block.title,
        meta: `${block.timeSlot} ${block.priority || ''} ${block.period} ${dayName}`,
        content: `${block.time || ''} ${block.notes || ''}`,
        build: score => ({
          id: block.id,
          type: 'planner',
          title: block.title,
          subtitle: `Franja: ${block.timeSlot}${dayPart}${timePart}`,
          badge: block.priority ? `Prioridad ${block.priority}` : 'Bloque',
          targetView: 'planner',
          score,
        }),
      };
    });

    const links = await collectMatches(StorageService.getLinks(profileId), tokens, normalizedQuery, link => {
      const folderName = link.folderId ? folderMap.get(link.folderId) : undefined;
      return {
        title: link.title,
        meta: `${folderName || ''} ${link.url}`,
        content: link.description || '',
        build: score => ({
          id: link.id,
          type: 'link',
          title: link.title,
          subtitle: link.description || link.url,
          badge: folderName || 'Vínculo',
          targetView: 'folders',
          score,
        }),
      };
    });

    const totalCount =
      todos.length +
      events.length +
      notes.length +
      goals.length +
      planner.length +
      links.length;

    return { todos, events, notes, goals, planner, links, totalCount };
  },
};
