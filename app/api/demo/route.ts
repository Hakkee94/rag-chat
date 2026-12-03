import {readdir, readFile} from "node:fs/promises";
import {join} from "node:path";
import {splitIntoChunks} from "@/lib/rag/chunk";
import {embedTexts} from "@/lib/rag/embed";
import {readRagConfig} from "@/lib/rag/config";
import {addDocument} from "@/lib/rag/store";
import {updateStore} from "@/lib/rag/server-store";
import {describeUpstreamError} from "@/lib/rag/errors";
import {originAllowed} from "@/lib/chat/security";

const DEMO_DIR = join(process.cwd(), "demo");

const json = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: {"Cache-Control": "no-store"},
  });

// Индексирует демонстрационные документы из папки demo/ —
// чтобы база знаний работала сразу после клонирования, одним нажатием.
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

  let files: string[];
  try {
    files = (await readdir(DEMO_DIR)).filter((name) => name.endsWith(".md")).sort();
  } catch {
    return json({error: "Демо-документы не найдены."}, 404);
  }
  if (!files.length) {
    return json({error: "Демо-документы не найдены."}, 404);
  }

  let indexed = 0;
  try {
    await updateStore(async (store) => {
      // Наращиваем одну цепочку изменений и сохраняем результат один раз:
      // addDocument возвращает новый снимок хранилища, поэтому добавлять
      // в захваченный на старте store нельзя — потерялись бы документы.
      let working = store;
      for (const file of files) {
        const text = await readFile(join(DEMO_DIR, file), "utf8");
        // Стабильный id: повторное нажатие обновляет документы, а не дублирует.
        const docId = `demo:${file}`;
        const chunks = splitIntoChunks(docId, text);
        if (!chunks.length) {
          continue;
        }
        const vectors = await embedTexts(
          chunks.map((chunk) => chunk.text),
          config,
          request.signal,
        );
        working = addDocument(
          working,
          {id: docId, name: file, chunkCount: chunks.length, indexedAt: Date.now()},
          chunks,
          vectors,
        );
        indexed += 1;
      }
      return working;
    });
  } catch (error) {
    return json(
      {error: `Не удалось проиндексировать примеры: ${describeUpstreamError(error, "эмбеддингов", config.embedBase)}`},
      502,
    );
  }

  return json({indexed});
}
