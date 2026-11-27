import type {RagConfig} from "./config";

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export class ChatError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "ChatError";
  }
}

// Таймаут генерации. Локальным моделям на слабом железе нужно время
// на холодную загрузку в память — поднимите CHAT_TIMEOUT_MS, если первый
// токен не успевает.
const CHAT_TIMEOUT_MS = Number(process.env.CHAT_TIMEOUT_MS) || 120000;

// Стриминговый запрос к OpenAI-совместимому API: отдаёт текст ответа
// по мере генерации (SSE-поток от провайдера разбирается на дельты).
export async function* streamChatDeltas(
  config: RagConfig,
  messages: ChatMessage[],
  signal?: AbortSignal,
): AsyncGenerator<string> {
  const response = await fetch(`${config.llmBase}/chat/completions`, {
    method: "POST",
    headers: chatHeaders(config.llmApiKey),
    body: JSON.stringify({model: config.llmModel, messages, stream: true}),
    redirect: "manual",
    signal: AbortSignal.any(
      [signal, AbortSignal.timeout(CHAT_TIMEOUT_MS)].filter(Boolean) as AbortSignal[],
    ),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new ChatError(upstreamError(response.status), response.status >= 500 ? 502 : response.status);
  }
  if (!response.body) {
    throw new ChatError("Модель не вернула поток ответа.", 502);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) {
        break;
      }
      buffer += decoder.decode(value, {stream: true});
      let newline = buffer.indexOf("\n");
      while (newline !== -1) {
        const line = buffer.slice(0, newline).trimEnd();
        buffer = buffer.slice(newline + 1);
        const delta = parseDelta(line);
        if (delta) {
          yield delta;
        }
        newline = buffer.indexOf("\n");
      }
    }
    const delta = parseDelta(buffer.trimEnd());
    if (delta) {
      yield delta;
    }
  } finally {
    reader.releaseLock();
  }
}

function chatHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = {"Content-Type": "application/json"};
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  return headers;
}

// Одна строка SSE-потока → текстовая дельта или null.
// Пример строки: `data: {"choices":[{"delta":{"content":"при"}}]}`
export function parseDelta(line: string): string | null {
  if (!line.startsWith("data:")) {
    return null;
  }
  const payload = line.slice(5).trim();
  if (!payload || payload === "[DONE]") {
    return null;
  }
  let json: unknown;
  try {
    json = JSON.parse(payload);
  } catch {
    return null;
  }
  const content = (json as {choices?: Array<{delta?: {content?: unknown}}>}).choices?.[0]?.delta?.content;
  return typeof content === "string" && content ? content : null;
}

function upstreamError(status: number): string {
  const messages: Record<number, string> = {
    400: "Модель генерации отклонила запрос. Проверьте LLM_MODEL.",
    401: "Ключ модели генерации отклонён. Проверьте LLM_API_KEY.",
    403: "Доступ к модели запрещён. Проверьте ключ и тариф.",
    404: "Модель генерации не найдена. Проверьте LLM_MODEL и адрес LLM_BASE.",
    429: "Слишком много запросов к модели. Подождите немного.",
  };
  return messages[status] || `Сервис генерации недоступен (HTTP ${status}).`;
}
