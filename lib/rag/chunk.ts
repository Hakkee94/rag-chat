export type Chunk = {
  /** Уникальный в пределах документа идентификатор вида `${docId}:${index}`. */
  id: string;
  docId: string;
  index: number;
  text: string;
};

/** Ориентировочный размер чанка в символах. */
export const TARGET_CHUNK_CHARS = 600;
/** Сколько символов конца предыдущего чанка добавлять в начало следующего. */
export const CHUNK_OVERLAP_CHARS = 120;
/** Чанки меньше этого размера склеиваются с предыдущим. */
export const MIN_CHUNK_CHARS = 120;

export type ChunkOptions = {
  target?: number;
  overlap?: number;
  min?: number;
};

// Режет документ на чанки для эмбеддингов: по абзацам, склеивая мелкие
// и разрезая длинные; каждый чанк, кроме первого, начинается с конца
// предыдущего (перекрытие), чтобы разрезанный смысл не терялся на границе.
export function splitIntoChunks(
  docId: string,
  text: string,
  options: ChunkOptions = {},
): Chunk[] {
  const target = options.target ?? TARGET_CHUNK_CHARS;
  const overlap = options.overlap ?? CHUNK_OVERLAP_CHARS;
  const min = options.min ?? MIN_CHUNK_CHARS;

  const normalized = text.replace(/\r\n?/g, "\n");
  const blocks: string[] = [];
  for (const paragraph of normalized.split(/\n{2,}/)) {
    const trimmed = paragraph.trim();
    if (trimmed) {
      blocks.push(...splitParagraph(trimmed, target));
    }
  }

  const merged: string[] = [];
  for (const block of blocks) {
    const last = merged.at(-1);
    if (last && last.length + 1 + block.length <= target) {
      merged[merged.length - 1] = `${last} ${block}`;
    } else {
      merged.push(block);
    }
  }

  if (merged.length > 1 && merged.at(-1)!.length < min) {
    const tail = merged.pop()!;
    merged[merged.length - 1] = `${merged.at(-1)} ${tail}`;
  }

  return merged.map((chunkText, index) => {
    const prefix = index === 0 ? "" : `${chunkTailOverlap(merged[index - 1], overlap)} `;
    return {id: `${docId}:${index}`, docId, index, text: `${prefix}${chunkText}`};
  });
}

function splitParagraph(paragraph: string, target: number): string[] {
  if (paragraph.length <= target) {
    return [paragraph];
  }

  const sentences = paragraph.match(/[^.!?…\n]+[.!?…]*\s*/g) ?? [paragraph];
  const parts: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) {
      continue;
    }
    if (trimmed.length > target) {
      if (current) {
        parts.push(current);
        current = "";
      }
      parts.push(...splitLongText(trimmed, target));
      continue;
    }
    if (current && current.length + 1 + trimmed.length > target) {
      parts.push(current);
      current = trimmed;
    } else {
      current = current ? `${current} ${trimmed}` : trimmed;
    }
  }
  if (current) {
    parts.push(current);
  }
  return parts;
}

function splitLongText(text: string, limit: number): string[] {
  const words = text.split(/\s+/);
  const parts: string[] = [];
  let current = "";
  for (const word of words) {
    if (current && current.length + 1 + word.length > limit) {
      parts.push(current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current) {
    parts.push(current);
  }
  return parts;
}

/** Последние `overlap` символов текста, обрезанные до начала слова. */
export function chunkTailOverlap(text: string, overlap: number): string {
  if (overlap <= 0) {
    return "";
  }
  if (text.length <= overlap) {
    return text;
  }
  const cut = text.slice(-overlap);
  const firstSpace = cut.search(/\s/);
  return firstSpace === -1 ? cut : cut.slice(firstSpace + 1);
}
