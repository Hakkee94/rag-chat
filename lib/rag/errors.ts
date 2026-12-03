// Переводит ошибки запросов к провайдеру (Ollama, Z.ai, OpenRouter…)
// в понятные сообщения на русском. Без этого обработчика сетевой сбой
// выглядит как «fetch failed», а таймаут — как английская строка
// «The operation was aborted due to timeout».

export type UpstreamService = "генерации" | "эмбеддингов";

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);

export function describeUpstreamError(
  error: unknown,
  service: UpstreamService,
  base: string,
): string {
  const candidate = (error ?? {}) as {name?: unknown; message?: unknown};
  const name = typeof candidate.name === "string" ? candidate.name : "";
  const message = typeof candidate.message === "string" ? candidate.message : String(error);

  // Ошибки, которые embed.ts и llm.ts уже перевели на русский.
  if (name === "EmbedError" || name === "ChatError") {
    return message;
  }
  if (name === "AbortError") {
    return "Запрос остановлен.";
  }
  if (name === "TimeoutError") {
    return service === "эмбеддингов"
      ? "Модель эмбеддингов не успела обработать запрос. Подождите немного и повторите попытку."
      : "Модель не успела ответить за отведённое время. Попробуйте модель поменьше или увеличьте CHAT_TIMEOUT_MS.";
  }
  if (name === "TypeError" && /fetch failed|network/i.test(message)) {
    return [
      `Сервис ${service} недоступен по адресу ${base}.`,
      isLocalAddress(base)
        ? "Похоже, Ollama не запущена: откройте приложение Ollama или выполните в терминале ollama serve."
        : "Проверьте соединение, адрес и ключ API.",
    ].join(" ");
  }
  return `Ошибка сервиса ${service}: ${message}`;
}

function isLocalAddress(base: string): boolean {
  try {
    return LOCAL_HOSTS.has(new URL(base).hostname);
  } catch {
    return false;
  }
}
