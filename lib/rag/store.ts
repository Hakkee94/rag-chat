import type {Chunk} from "./chunk";

export type DocMeta = {
  id: string;
  name: string;
  chunkCount: number;
  indexedAt: number;
};

export type IndexedChunk = {
  chunkId: string;
  docId: string;
  text: string;
  vector: number[];
};

export type VectorStore = {
  docs: DocMeta[];
  chunks: IndexedChunk[];
};

export type SearchMatch = {
  docId: string;
  docName: string;
  chunkId: string;
  text: string;
  score: number;
};

export function createStore(): VectorStore {
  return {docs: [], chunks: []};
}

// Добавляет документ целиком: старые чанки того же docId заменяются,
// поэтому повторная индексация не дублирует данные.
export function addDocument(
  store: VectorStore,
  meta: DocMeta,
  chunks: Chunk[],
  vectors: number[][],
): VectorStore {
  if (chunks.length !== vectors.length) {
    throw new Error("Количество чанков и векторов не совпадает.");
  }

  const withoutOld = removeDocument(store, meta.id);
  return {
    docs: [...withoutOld.docs, meta],
    chunks: [
      ...withoutOld.chunks,
      ...chunks.map((chunk, index) => ({
        chunkId: chunk.id,
        docId: meta.id,
        text: chunk.text,
        vector: vectors[index],
      })),
    ],
  };
}

export function removeDocument(store: VectorStore, docId: string): VectorStore {
  return {
    docs: store.docs.filter((doc) => doc.id !== docId),
    chunks: store.chunks.filter((chunk) => chunk.docId !== docId),
  };
}

export function searchTopK(store: VectorStore, queryVector: number[], k = 5): SearchMatch[] {
  const docName = new Map(store.docs.map((doc) => [doc.id, doc.name]));
  return store.chunks
    .map((chunk) => ({
      chunkId: chunk.chunkId,
      docId: chunk.docId,
      docName: docName.get(chunk.docId) ?? chunk.docId,
      text: chunk.text,
      score: cosineSimilarity(queryVector, chunk.vector),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

/** Косинусная близость двух векторов; нулевой вектор даёт 0. */
export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length) {
    throw new Error(`Размерность векторов не совпадает: ${a.length} и ${b.length}.`);
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let index = 0; index < a.length; index++) {
    dot += a[index] * b[index];
    normA += a[index] * a[index];
    normB += b[index] * b[index];
  }
  if (normA === 0 || normB === 0) {
    return 0;
  }
  return dot / Math.sqrt(normA * normB);
}

export function serializeStore(store: VectorStore): string {
  return JSON.stringify(store);
}

// Восстанавливает хранилище из JSON, отбрасывая битые записи.
export function parseStore(json: string): VectorStore | null {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return null;
  }
  const store = value as Partial<VectorStore> | null;
  if (!store || !Array.isArray(store.docs) || !Array.isArray(store.chunks)) {
    return null;
  }
  const validDocs = store.docs.filter(isValidDoc);
  const validDocIds = new Set(validDocs.map((doc) => doc.id));
  const validChunks = store.chunks.filter(
    (chunk) =>
      isValidChunk(chunk) && validDocIds.has((chunk as IndexedChunk).docId),
  );
  return {docs: validDocs, chunks: validChunks};
}

function isValidDoc(doc: unknown): doc is DocMeta {
  const candidate = doc as Partial<DocMeta> | null;
  return Boolean(
    candidate &&
      typeof candidate.id === "string" &&
      typeof candidate.name === "string" &&
      typeof candidate.chunkCount === "number" &&
      typeof candidate.indexedAt === "number",
  );
}

function isValidChunk(chunk: unknown): chunk is IndexedChunk {
  const candidate = chunk as Partial<IndexedChunk> | null;
  return Boolean(
    candidate &&
      typeof candidate.chunkId === "string" &&
      typeof candidate.docId === "string" &&
      typeof candidate.text === "string" &&
      Array.isArray(candidate.vector) &&
      candidate.vector.every(
        (component) => typeof component === "number" && Number.isFinite(component),
      ),
  );
}
