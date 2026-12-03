import {embedTexts} from "@/lib/rag/embed";
import {readRagConfig} from "@/lib/rag/config";
import {buildContext, buildPromptMessages} from "@/lib/rag/retrieval";
import {searchTopK, type SearchMatch} from "@/lib/rag/store";
import {getStore} from "@/lib/rag/server-store";
import {streamChatDeltas} from "@/lib/rag/llm";
import {describeUpstreamError} from "@/lib/rag/errors";
import {originAllowed} from "@/lib/chat/security";

const MAX_QUESTION_CHARS = 2000;
const SEARCH_TOP_K = 5;

// Единственная ошибка, которую бросает searchTopK, — векторы разной длины.
// Так бывает, когда модель эмбеддингов сменилась после индексации.
const EMBED_MODEL_CHANGED =
  "Векторы в базе не совпадают с текущей моделью эмбеддингов. Похоже, EMBED_MODEL изменился после индексации: удалите документы и загрузите их заново.";

const encoder = new TextEncoder();
const sseEvent = (payload: unknown) =>
  encoder.encode(`data: ${JSON.stringify(payload)}\n\n`);

export async function POST(request: Request) {
  if (!originAllowed(request)) {
    return Response.json({error: "Запрос с другого сайта запрещён."}, {status: 403});
  }

  const config = readRagConfig();
  if (!config) {
    return Response.json(
      {error: "AI не настроен: задайте переменные окружения LLM_MODEL и EMBED_MODEL."},
      {status: 503},
    );
  }

  let body: {question?: unknown};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({error: "Некорректный формат запроса."}, {status: 400});
  }

  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (!question) {
    return Response.json({error: "Задайте вопрос."}, {status: 400});
  }
  if (question.length > MAX_QUESTION_CHARS) {
    return Response.json(
      {error: `Вопрос слишком длинный: лимит ${MAX_QUESTION_CHARS} символов.`},
      {status: 400},
    );
  }

  const store = await getStore();
  if (!store.chunks.length) {
    return Response.json(
      {error: "Сначала загрузите документы — база знаний пуста."},
      {status: 409},
    );
  }

  let queryVector: number[][];
  try {
    queryVector = await embedTexts([question], config, request.signal);
  } catch (error) {
    return Response.json(
      {
        error: `Не удалось обработать вопрос: ${describeUpstreamError(error, "эмбеддингов", config.embedBase)}`,
      },
      {status: 502},
    );
  }

  let matches: SearchMatch[];
  try {
    matches = searchTopK(store, queryVector[0], SEARCH_TOP_K);
  } catch {
    return Response.json({error: EMBED_MODEL_CHANGED}, {status: 409});
  }
  const context = buildContext(matches);
  const messages = buildPromptMessages(question, context);
  // Номера источников = номера фрагментов [1], [2]… в промпте.
  const sources = matches.map((match) => ({
    docName: match.docName,
    score: Math.round(match.score * 100) / 100,
    text: match.text,
  }));

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      // Если клиент отключился (например, нажал «Стоп»), поток уже отменён:
      // запись в него бросает ошибку, поэтому каждая отправка защищена.
      const sendRaw = (chunk: Uint8Array) => {
        try {
          controller.enqueue(chunk);
        } catch {
          // поток закрыт — получателя больше нет
        }
      };
      const send = (payload: unknown) => sendRaw(sseEvent(payload));

      send({sources});
      try {
        for await (const part of streamChatDeltas(config, messages, request.signal)) {
          if (part.content) {
            send({delta: part.content});
          }
          if (part.reasoning) {
            send({thinking: part.reasoning});
          }
        }
      } catch (error) {
        const aborted = error instanceof Error && error.name === "AbortError";
        if (!aborted) {
          send({error: describeUpstreamError(error, "генерации", config.llmBase)});
        }
      } finally {
        sendRaw(encoder.encode("data: [DONE]\n\n"));
        try {
          controller.close();
        } catch {
          // поток уже отменён — закрывать нечего
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}
