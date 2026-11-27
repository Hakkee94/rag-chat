import type {RagConfig} from "./config";

export class EmbedError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "EmbedError";
  }
}

const EMBED_TIMEOUT_MS = 60000;

// Запрос эмбеддингов к OpenAI-совместимому API (Ollama, Z.ai, OpenRouter, OpenAI).
export async function embedTexts(
  texts: string[],
  config: RagConfig,
  signal?: AbortSignal,
): Promise<number[][]> {
  if (!texts.length) {
    return [];
  }

  const response = await fetch(`${config.embedBase}/embeddings`, {
    method: "POST",
    headers: embedHeaders(config.embedApiKey),
    body: JSON.stringify({model: config.embedModel, input: texts}),
    redirect: "manual",
    signal: AbortSignal.any([signal, AbortSignal.timeout(EMBED_TIMEOUT_MS)].filter(Boolean) as AbortSignal[]),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new EmbedError(upstreamError(response.status), response.status >= 500 ? 502 : response.status);
  }

  const result = (await response.json().catch(() => null)) as {
    data?: Array<{embedding?: unknown; index?: number}>;
  } | null;

  const data = result?.data;
  if (!Array.isArray(data) || data.length !== texts.length) {
    throw new EmbedError("Модель эмбеддингов вернула неожиданный формат ответа.", 502);
  }

  const vectors: number[][] = [];
  for (let index = 0; index < texts.length; index++) {
    const vector = normalizeVector(data[index]?.embedding, index);
    vectors[index] = vector;
  }
  return vectors;
}

function embedHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = {"Content-Type": "application/json"};
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  return headers;
}

function normalizeVector(value: unknown, index: number): number[] {
  if (!Array.isArray(value) || !value.length) {
    throw new EmbedError(`Модель эмбеддингов не вернула вектор для фрагмента ${index}.`, 502);
  }
  const vector = value.map((component) => Number(component));
  if (vector.some((component) => !Number.isFinite(component))) {
    throw new EmbedError(`Модель эмбеддингов вернула нечисловой вектор для фрагмента ${index}.`, 502);
  }
  return vector;
}

function upstreamError(status: number): string {
  const messages: Record<number, string> = {
    400: "Модель эмбеддингов отклонила запрос. Проверьте EMBED_MODEL.",
    401: "Ключ эмбеддинг-модели отклонён. Проверьте EMBED_API_KEY.",
    403: "Доступ к эмбеддинг-модели запрещён. Проверьте ключ и тариф.",
    404: "Модель эмбеддингов не найдена. Проверьте EMBED_MODEL и адрес EMBED_BASE.",
    429: "Слишком много запросов к эмбеддинг-модели. Подождите немного.",
  };
  return messages[status] || `Эмбеддинг-сервис недоступен (HTTP ${status}).`;
}
