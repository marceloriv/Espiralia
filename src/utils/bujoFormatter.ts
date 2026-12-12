/**
 * Utilidades de formateo editorial Bujo para notas y cuadernos de Espiralia.
 * Provee parser de texto a bloques estructurados (secciones §, cajas/hitos, párrafos),
 * conteo seguro de palabras y resolución cromática de cintas marcapáginas.
 */

export type BujoBlockType = 'heading' | 'callout' | 'paragraph';

export interface BujoHeadingBlock {
  type: 'heading';
  symbol: string;
  title: string;
}

export interface BujoCalloutBlock {
  type: 'callout';
  icon: string;
  title: string;
  badge?: string;
  text: string;
}

export interface BujoParagraphBlock {
  type: 'paragraph';
  text: string;
}

export type BujoBlock = BujoHeadingBlock | BujoCalloutBlock | BujoParagraphBlock;

const STUDY_TAGS = [
  'estudio',
  'estudios',
  'conaset',
  'examen',
  'universidad',
  'apuntes',
  'study',
  'lectura',
  'curso',
];

const REFLECTION_TAGS = ['reflexion', 'reflexión', 'diario', 'terapia', 'autoobservacion', 'autoobservación'];

const IDEA_TAGS = ['idea', 'ideas', 'proyecto', 'proyectos', 'importante', 'pendiente'];

const DEFAULT_TAG_ICONS: Record<string, string> = {
  hito: '🎯',
  caja: '📌',
  callout: '💡',
};

/**
 * Limpia prefijos numéricos o símbolos residuales de un título de sección.
 */
function cleanHeadingTitle(raw: string): string {
  return raw
    .replace(/^(?:#+|§)\s*/, '')
    .replace(/^\d+[.)]\s*/, '')
    .trim();
}

/**
 * Calcula el número exacto de palabras de un texto ignorando espacios repetidos y saltos de línea.
 */
export function countWords(text: string): number {
  if (!text || typeof text !== 'string') {
    return 0;
  }
  const trimmed = text.trim();
  if (!trimmed) {
    return 0;
  }
  return trimmed.split(/\s+/).filter(Boolean).length;
}

/**
 * Determina el color cromático de la cinta marcapáginas según la naturaleza de la nota.
 */
export function getCategoryRibbonColor(isReflection?: boolean, tags?: string[]): string {
  const normalizedTags = (tags || []).map((t) => t.toLowerCase().trim());

  const isStudy = normalizedTags.some((t) => STUDY_TAGS.includes(t));
  if (isStudy) {
    return '#047857'; // Tono esmeralda / teal editorial para estudio
  }

  if (isReflection || normalizedTags.some((t) => REFLECTION_TAGS.includes(t))) {
    return 'var(--color-primary)'; // Tono púrpura institucional de Espiralia
  }

  const isIdea = normalizedTags.some((t) => IDEA_TAGS.includes(t));
  if (isIdea) {
    return '#d97706'; // Tono ámbar cálido para ideas y proyectos
  }

  return 'var(--color-primary)';
}

const CALLOUT_PREFIX_RE = /^\[(?:caja|hito|callout):/;
const CALLOUT_BLOCK_RE = /^\[(caja|hito|callout):([^|\]]+)(?:\|([^|\]]+))?(?:\|([^\]]+))?\]/;
const LEADING_EMOJI_RE = /^\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*/u;

function parseCalloutBlock(lines: string[], startIndex: number): { block: BujoBlock; endIndex: number } | null {
  let calloutText = lines[startIndex].trim();
  let cursor = startIndex;
  while (!calloutText.includes(']') && cursor + 1 < lines.length) {
    const nextTrimmed = lines[cursor + 1].trim();
    if (!nextTrimmed || /^(?:#+|§|\[(?:caja|hito|callout):)/.test(nextTrimmed)) {
      break;
    }
    cursor++;
    calloutText += ` ${nextTrimmed}`;
  }

  const match = calloutText.match(CALLOUT_BLOCK_RE);
  if (!match) return null;

  const tag = match[1];
  const part1 = (match[2] || '').trim();
  const hasPart3 = typeof match[4] === 'string';
  const part2 = typeof match[3] === 'string' ? match[3].trim() : undefined;
  const badge = hasPart3 ? part2 : undefined;
  const text = hasPart3 ? match[4].trim() : (part2 ?? '');

  const emojiMatch = part1.match(LEADING_EMOJI_RE);
  const icon = emojiMatch ? emojiMatch[0] : (DEFAULT_TAG_ICONS[tag] || '📌');
  const title = emojiMatch ? part1.slice(emojiMatch[0].length).trim() : part1;

  return {
    endIndex: cursor,
    block: {
      type: 'callout',
      icon,
      title,
      ...(badge ? { badge } : {}),
      text,
    },
  };
}

const flushParagraphLines = (currentParagraphLines: string[], blocks: BujoBlock[]): void => {
  if (currentParagraphLines.length === 0) return;
  const text = currentParagraphLines.join(' ').replace(/\s+/g, ' ').trim();
  if (text) {
    blocks.push({ type: 'paragraph', text });
  }
  currentParagraphLines.length = 0;
};

const buildHeadingBlock = (rawLine: string, prefixLen: number, index: number, cleanDefault: string): BujoBlock => {
  const cleanTitle = cleanHeadingTitle(rawLine.slice(prefixLen).trim());
  return {
    type: 'heading',
    symbol: `§ ${index}.`,
    title: cleanTitle || cleanDefault || `Sección ${index}`,
  };
};

/**
 * Parsea el contenido de texto plano enriquecido de una nota en bloques editoriales bujo.
 */
export function parseBujoContent(content: string, defaultTitle?: string): BujoBlock[] {
  const cleanDefault = defaultTitle ? cleanHeadingTitle(defaultTitle) : '';

  if (!content || typeof content !== 'string') {
    return cleanDefault ? [{ type: 'heading', symbol: '§ 1.', title: cleanDefault }] : [];
  }

  const lines = content.split(/\r?\n/);
  const blocks: BujoBlock[] = [];
  const currentParagraphLines: string[] = [];
  let headingCount = 0;

  let i = 0;
  while (i < lines.length) {
    const trimmed = lines[i].trim();

    if (!trimmed) {
      flushParagraphLines(currentParagraphLines, blocks);
      i++;
      continue;
    }

    // 1. Detección de encabezados (§ o #)
    const headingMatch = trimmed.match(/^(?:#+|§)/);
    if (headingMatch) {
      flushParagraphLines(currentParagraphLines, blocks);
      headingCount++;
      blocks.push(buildHeadingBlock(trimmed, headingMatch[0].length, headingCount, cleanDefault));
      i++;
      continue;
    }

    // 2. Detección de bloques callout / caja [caja: ...], [hito: ...] o [callout: ...]
    const parsedCallout = CALLOUT_PREFIX_RE.test(trimmed) ? parseCalloutBlock(lines, i) : null;
    if (parsedCallout) {
      flushParagraphLines(currentParagraphLines, blocks);
      i = parsedCallout.endIndex + 1;
      blocks.push(parsedCallout.block);
      continue;
    }

    // 3. Acumulación de líneas de párrafo
    currentParagraphLines.push(trimmed);
    i++;
  }

  flushParagraphLines(currentParagraphLines, blocks);

  // Si no se detectaron encabezados explícitos y se suministró un defaultTitle, se agrega § 1.
  if (headingCount === 0 && cleanDefault) {
    blocks.unshift({
      type: 'heading',
      symbol: '§ 1.',
      title: cleanDefault,
    });
  }

  return blocks;
}

/** "1 palabra escrita" / "N palabras escritas", para la barra de estado del pliego. */
export const wordsWrittenLabel = (count: number): string => `${count} ${count === 1 ? 'palabra escrita' : 'palabras escritas'}`;
