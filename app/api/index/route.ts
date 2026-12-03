import {splitIntoChunks} from "@/lib/rag/chunk";
import {embedTexts} from "@/lib/rag/embed";
import {readRagConfig} from "@/lib/rag/config";
import {addDocument, removeDocument} from "@/lib/rag/store";
import {getStore, updateStore} from "@/lib/rag/server-store";
import {describeUpstreamError} from "@/lib/rag/errors";
import {originAllowed} from "@/lib/chat/security";
import {MAX_DOC_CHARS} from "@/lib/rag/upload";

const json = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: {"Cache-Control": "no-store"},
  });

export async function GET() {
  const store = await getStore();
  const config = readRagConfig();
  return json({
    docs: store.docs,
    // Имена моделей — для строки состояния в интерфейсе. Ключи не отдаём.
    models: config ? {llm: config.llmModel, embed: config.embedModel} : null,
  });
}

export async function POST(request: Request) {
  if (!originAllowed(request)) {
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

  // Документ с тем же именем заменяет прежнюю версию, а не плодит копию.
  const existing = (await getStore()).docs.find((doc) => doc.name === name);
  const docId = existing?.id ?? crypto.randomUUID();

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
    return json(
      {
        error: `Не удалось проиндексировать документ: ${describeUpstreamError(error, "эмбеддингов", config.embedBase)}`,
      },
      502,
    );
  }

  const meta = {
    id: docId,
    name,
    chunkCount: chunks.length,
    indexedAt: Date.now(),
  };
  await updateStore((current) => addDocument(current, meta, chunks, vectors));

  return json({docId, name, chunkCount: chunks.length, updated: Boolean(existing)});
}

export async function DELETE(request: Request) {
  if (!originAllowed(request)) {
    return json({error: "Запрос с другого сайта запрещён."}, 403);
  }

  const docId = new URL(request.url).searchParams.get("docId");
  if (!docId) {
    return json({error: "Укажите docId."}, 400);
  }
  await updateStore((current) => removeDocument(current, docId));
  return json({removed: docId});
}
