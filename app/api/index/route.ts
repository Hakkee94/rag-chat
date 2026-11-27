import {splitIntoChunks} from "@/lib/rag/chunk";
import {embedTexts} from "@/lib/rag/embed";
import {readRagConfig} from "@/lib/rag/config";
import {addDocument, removeDocument} from "@/lib/rag/store";
import {getStore, replaceStore} from "@/lib/rag/server-store";

const MAX_DOC_CHARS = 200000;

const json = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: {"Cache-Control": "no-store"},
  });

export async function GET() {
  const store = await getStore();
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
  await replaceStore(addDocument(await getStore(), meta, chunks, vectors));

  return json({docId, name, chunkCount: chunks.length});
}

export async function DELETE(request: Request) {
  const docId = new URL(request.url).searchParams.get("docId");
  if (!docId) {
    return json({error: "Укажите docId."}, 400);
  }
  await replaceStore(removeDocument(await getStore(), docId));
  return json({removed: docId});
}
