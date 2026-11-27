import {embedTexts} from "@/lib/rag/embed";
import {readRagConfig} from "@/lib/rag/config";
import {buildContext, buildPromptMessages} from "@/lib/rag/retrieval";
import {searchTopK} from "@/lib/rag/store";
import {getStore} from "@/lib/rag/server-store";
import {streamChatDeltas} from "@/lib/rag/llm";

const MAX_QUESTION_CHARS = 2000;
const SEARCH_TOP_K = 5;

const encoder = new TextEncoder();
const sseEvent = (payload: unknown) =>
  encoder.encode(`data: ${JSON.stringify(payload)}\n\n`);

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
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
    const message = error instanceof Error ? error.message : "Ошибка эмбеддингов.";
    return Response.json({error: `Не удалось обработать вопрос: ${message}`}, {status: 502});
  }

  const matches = searchTopK(store, queryVector[0], SEARCH_TOP_K);
  const context = buildContext(matches);
  const messages = buildPromptMessages(question, context);
  const sources = matches.map((match) => ({
    docName: match.docName,
    score: Math.round(match.score * 100) / 100,
  }));

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(sseEvent({sources}));
      try {
        for await (const part of streamChatDeltas(config, messages, request.signal)) {
          if (part.content) {
            controller.enqueue(sseEvent({delta: part.content}));
          }
          if (part.reasoning) {
            controller.enqueue(sseEvent({thinking: part.reasoning}));
          }
        }
      } catch (error) {
        const aborted = error instanceof Error && error.name === "AbortError";
        if (!aborted) {
          const message = error instanceof Error ? error.message : "Ошибка генерации.";
          controller.enqueue(sseEvent({error: message}));
        }
      } finally {
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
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
