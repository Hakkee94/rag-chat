import {mkdir, readFile, writeFile} from "node:fs/promises";
import {splitIntoChunks} from "@/lib/rag/chunk";
import {embedTexts} from "@/lib/rag/embed";
import {readRagConfig} from "@/lib/rag/config";
import {
  addDocument,
  parseStore,
  removeDocument,
  serializeStore,
  createStore,
  type VectorStore,
} from "@/lib/rag/store";

const INDEX_DIR = ".rag-data";
const INDEX_FILE = `${INDEX_DIR}/index.json`;
const MAX_DOC_CHARS = 200000;

const json = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: {"Cache-Control": "no-store"},
  });

// Хранилище живёт в памяти процесса и досинхронизируется с файлом на диске:
// в dev-режиме переживает перезапуск, на Vercel файловая система read-only —
// тогда индекс живёт только в памяти текущего инстанса.
const globalRef = globalThis as unknown as {__ragStore?: VectorStore; __ragStoreLoaded?: boolean};
const store: VectorStore = (globalRef.__ragStore ??= createStore());

async function ensureLoaded() {
  if (globalRef.__ragStoreLoaded) {
    return;
  }
  globalRef.__ragStoreLoaded = true;
  try {
    const raw = await readFile(INDEX_FILE, "utf8");
    const restored = parseStore(raw);
    if (restored) {
      globalRef.__ragStore = restored;
    }
  } catch {
    // файла ещё нет — начинаем с пустого индекса
  }
}

async function persist() {
  try {
    await mkdir(INDEX_DIR, {recursive: true});
    await writeFile(INDEX_FILE, serializeStore(store), "utf8");
  } catch {
    // недоступная для записи файловая система — работаем в памяти
  }
}

export async function GET() {
  await ensureLoaded();
  return json({docs: store.docs});
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return json({error: "Запрос с другого сайта запрещён."}, 403);
  }

  const config = readRagConfig();
  if (!config) {
    return json(
      {error: "AI не настроен: задайте переменные окружения LLM_MODEL и EMBED_MODEL."},
      503,
    );
  }

  let body: {name?: unknown; text?: unknown};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({error: "Некорректный формат запроса."}, 400);
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const text = typeof body.text === "string" ? body.text : "";
  if (!name || name.length > 120) {
    return json({error: "Укажите имя документа (до 120 символов)."}, 400);
  }
  if (!text.trim()) {
    return json({error: "Документ пустой."}, 400);
  }
  if (text.length > MAX_DOC_CHARS) {
    return json({error: `Документ слишком большой: лимит ${MAX_DOC_CHARS} символов.`}, 413);
  }

  await ensureLoaded();

  const docId = crypto.randomUUID();
  const chunks = splitIntoChunks(docId, text);
  if (!chunks.length) {
    return json({error: "В документе не нашлось текста для индексации."}, 400);
  }

  let vectors: number[][];
  try {
    vectors = await embedTexts(
      chunks.map((chunk) => chunk.text),
      config,
      request.signal,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ошибка эмбеддингов.";
    return json({error: `Не удалось проиндексировать документ: ${message}`}, 502);
  }

  const meta = {
    id: docId,
    name,
    chunkCount: chunks.length,
    indexedAt: Date.now(),
  };
  globalRef.__ragStore = addDocument(store, meta, chunks, vectors);
  await persist();

  return json({docId, name, chunkCount: chunks.length});
}

export async function DELETE(request: Request) {
  await ensureLoaded();
  const docId = new URL(request.url).searchParams.get("docId");
  if (!docId) {
    return json({error: "Укажите docId."}, 400);
  }
  globalRef.__ragStore = removeDocument(store, docId);
  await persist();
  return json({removed: docId});
}
