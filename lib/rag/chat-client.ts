export type StreamSource = {
  docName: string;
  score: number;
};

export type ChatStreamHandlers = {
  onSources?: (sources: StreamSource[]) => void;
  onDelta?: (delta: string) => void;
  onThinking?: (delta: string) => void;
  onError?: (message: string) => void;
};

// Читает SSE-поток ответа /api/chat: первое событие — {sources},
// дальше — {delta} по мере генерации, {error} при сбое, в конце data: [DONE].
export async function readChatStream(
  response: Response,
  handlers: ChatStreamHandlers = {},
): Promise<void> {
  if (!response.ok) {
    const result = (await response.json().catch(() => null)) as {error?: string} | null;
    handlers.onError?.(result?.error || `Ошибка сервера (HTTP ${response.status}).`);
    return;
  }
  if (!response.body) {
    handlers.onError?.("Сервер не вернул поток ответа.");
    return;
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
        handleLine(buffer.slice(0, newline), handlers);
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf("\n");
      }
    }
    handleLine(buffer, handlers);
  } finally {
    reader.releaseLock();
  }
}

function handleLine(line: string, handlers: ChatStreamHandlers): void {
  const trimmed = line.trim();
  if (!trimmed.startsWith("data:")) {
    return;
  }
  const payload = trimmed.slice(5).trim();
  if (!payload || payload === "[DONE]") {
    return;
  }

  let event: unknown;
  try {
    event = JSON.parse(payload);
  } catch {
    return;
  }

  const {delta, sources, error, thinking} = (event ?? {}) as {
    delta?: unknown;
    sources?: unknown;
    error?: unknown;
    thinking?: unknown;
  };

  if (typeof error === "string" && error) {
    handlers.onError?.(error);
    return;
  }
  if (Array.isArray(sources)) {
    handlers.onSources?.(sources.filter(isSource));
  }
  if (typeof thinking === "string" && thinking) {
    handlers.onThinking?.(thinking);
  }
  if (typeof delta === "string" && delta) {
    handlers.onDelta?.(delta);
  }
}

function isSource(value: unknown): value is StreamSource {
  const candidate = value as Partial<StreamSource> | null;
  return Boolean(
    candidate &&
      typeof candidate.docName === "string" &&
      typeof candidate.score === "number",
  );
}
