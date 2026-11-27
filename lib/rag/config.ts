export type RagConfig = {
  /** OpenAI-совместимый базовый адрес генерации, например http://127.0.0.1:11434/v1. */
  llmBase: string;
  llmModel: string;
  /** Пустая строка допустима: локальному Ollama ключ не нужен. */
  llmApiKey: string;
  embedBase: string;
  embedModel: string;
  embedApiKey: string;
};

// Конфигурация провайдеров. По умолчанию — локальный Ollama (бесплатно и
// работает без внешних сервисов); любая переменная переключает на
// OpenAI-совместимый API (Z.ai, OpenRouter, OpenAI и т.п.).
//
//   LLM_BASE      — базовый адрес генерации (по умолчанию http://127.0.0.1:11434/v1)
//   LLM_MODEL     — имя модели генерации (обязательно)
//   LLM_API_KEY   — ключ API генерации (не обязателен для локального Ollama)
//   EMBED_BASE    — базовый адрес эмбеддингов (по умолчанию как LLM_BASE)
//   EMBED_MODEL   — имя модели эмбеддингов (обязательно), например nomic-embed-text
//   EMBED_API_KEY — ключ API эмбеддингов (не обязателен для локального Ollama)
export function readRagConfig(
  env: Record<string, string | undefined> = process.env,
): RagConfig | null {
  const llmBase = normalizeBase(env.LLM_BASE || "http://127.0.0.1:11434/v1");
  const embedBase = normalizeBase(env.EMBED_BASE || env.LLM_BASE || "http://127.0.0.1:11434/v1");
  if (!llmBase || !embedBase) {
    return null;
  }

  const llmModel = env.LLM_MODEL || "";
  const embedModel = env.EMBED_MODEL || "";
  if (!llmModel || !embedModel) {
    return null;
  }

  return {
    llmBase,
    llmModel,
    llmApiKey: env.LLM_API_KEY || "",
    embedBase,
    embedModel,
    embedApiKey: env.EMBED_API_KEY || env.LLM_API_KEY || "",
  };
}

function normalizeBase(base: string): string {
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    return "";
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return "";
  }
  return url.origin === "null" ? base.replace(/\/+$/, "") : base.replace(/\/+$/, "");
}
