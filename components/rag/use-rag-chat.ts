"use client";

import {useCallback, useEffect, useRef, useState} from "react";
import {readChatStream} from "@/lib/rag/chat-client";
import {
  MAX_DOC_CHARS,
  partitionBySupport,
  SUPPORTED_EXTENSIONS,
} from "@/lib/rag/upload";
import type {DocMeta} from "@/lib/rag/store";
import type {Message, Models, Source, UploadItem} from "./types";
import {useStoredState} from "./use-stored-state";

const MESSAGES_KEY = "rag-chat-messages";
// Переписка хранится в localStorage — берём только хвост, чтобы она не росла бесконечно.
const MAX_STORED_MESSAGES = 60;
const FRESH_RESET_MS = 2000;
const FAILED_UPLOAD_RESET_MS = 8000;
const EMPTY_MESSAGES: Message[] = [];

const newId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

function isSource(value: unknown): value is Source {
  const candidate = value as Partial<Source> | null;
  return Boolean(
    candidate &&
      typeof candidate.docName === "string" &&
      typeof candidate.score === "number" &&
      Number.isFinite(candidate.score),
  );
}

// Проверяет переписку, восстановленную из localStorage: битые записи отбрасываются.
function sanitizeMessages(value: unknown): Message[] {
  if (!Array.isArray(value)) {
    return EMPTY_MESSAGES;
  }
  const messages: Message[] = [];
  for (const item of value.slice(-MAX_STORED_MESSAGES)) {
    const candidate = item as Partial<Message> | null;
    if (
      !candidate ||
      typeof candidate.id !== "string" ||
      (candidate.role !== "user" && candidate.role !== "assistant") ||
      typeof candidate.text !== "string"
    ) {
      continue;
    }
    const message: Message = {id: candidate.id, role: candidate.role, text: candidate.text};
    if (Array.isArray(candidate.sources)) {
      message.sources = candidate.sources.filter(isSource).map((source) => ({
        docName: source.docName,
        score: source.score,
        ...(typeof source.text === "string" ? {text: source.text} : {}),
      }));
    }
    if (typeof candidate.thinking === "string" && candidate.thinking) {
      message.thinking = candidate.thinking;
    }
    if (typeof candidate.durationMs === "number" && Number.isFinite(candidate.durationMs)) {
      message.durationMs = candidate.durationMs;
    }
    if (candidate.failed === true) {
      message.failed = true;
    }
    if (candidate.stopped === true) {
      message.stopped = true;
    }
    // Страницу перезагрузили посреди генерации — ответ остался пустым.
    if (message.role === "assistant" && !message.text) {
      message.text = "Страница была перезагружена во время генерации. Задайте вопрос ещё раз.";
      message.failed = true;
    }
    messages.push(message);
  }
  return messages;
}

export const DEMO_SUGGESTIONS = [
  "Во сколько закрывается кухня?",
  "В какой день можно привести животное в офис?",
  "Что такое эмбеддинги?",
];

export const GENERIC_SUGGESTIONS = [
  "О чём эти документы? Дай краткую сводку.",
  "Перечисли главные тезисы документов.",
  "Какие вопросы документы не раскрывают?",
];

// Вся логика рабочей области: переписка, база знаний, загрузка файлов
// и перенос мышью. Сам интерфейс — в workspace.tsx.
export function useRagChat() {
  const [messages, setMessages, getMessages] = useStoredState<Message[]>(
    MESSAGES_KEY,
    EMPTY_MESSAGES,
    sanitizeMessages,
  );
  const [docs, setDocs] = useState<DocMeta[]>([]);
  // undefined — список ещё грузится; null — AI не настроен.
  const [models, setModels] = useState<Models | undefined>(undefined);
  const [docsReady, setDocsReady] = useState(false);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [indexing, setIndexing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [docsError, setDocsError] = useState("");
  const [freshId, setFreshId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  // Ссылки на идущие операции: по chatAbort кнопка «Стоп» прерывает запрос,
  // а indexingNow не даёт запустить вторую индексацию поверх первой.
  const chatAbort = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const indexingNow = useRef(false);

  const refreshDocs = useCallback(async () => {
    try {
      const response = await fetch("/api/index", {cache: "no-store"});
      const result = (await response.json().catch(() => null)) as
        | {docs?: DocMeta[]; models?: Models; error?: string}
        | null;
      if (!response.ok || !Array.isArray(result?.docs)) {
        throw new Error(result?.error || "Не удалось загрузить список документов.");
      }
      setDocs(result.docs);
      if (result.models !== undefined) {
        setModels(result.models);
      }
      setDocsError("");
    } catch (requestError) {
      setDocsError(
        requestError instanceof Error
          ? requestError.message
          : "Не удалось загрузить документы. Проверьте, что сервер запущен.",
      );
    } finally {
      setDocsReady(true);
    }
  }, []);

  useEffect(() => {
    // Монтирование — легитимный момент для первой загрузки списка:
    // все setState здесь выполняются после await, то есть асинхронно.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshDocs();
  }, [refreshDocs]);

  // Сброс подсветки нового документа.
  useEffect(() => {
    if (!freshId) {
      return;
    }
    const timer = setTimeout(() => setFreshId(null), FRESH_RESET_MS);
    return () => clearTimeout(timer);
  }, [freshId]);

  const ask = useCallback(
    async (raw: string, options: {appendQuestion?: boolean} = {}) => {
      const text = raw.trim();
      if (!text || chatAbort.current) {
        return;
      }

      const controller = new AbortController();
      chatAbort.current = controller;
      const assistantId = newId();
      const started = Date.now();

      setQuestion("");
      setError(null);
      setBusy(true);
      setMessages((previous) => [
        ...previous,
        ...(options.appendQuestion === false ? [] : [{id: newId(), role: "user" as const, text}]),
        {id: assistantId, role: "assistant" as const, text: ""},
      ]);

      // Все события потока относятся к одному сообщению — правим его по id.
      const patch = (update: (message: Message) => Message) => {
        setMessages((previous) =>
          previous.map((message) => (message.id === assistantId ? update(message) : message)),
        );
      };

      let streamError = "";
      let partialText = "";
      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: {"Content-Type": "application/json"},
          body: JSON.stringify({question: text}),
          signal: controller.signal,
        });

        if (!response.ok) {
          const result = (await response.json().catch(() => null)) as {error?: string} | null;
          throw new Error(result?.error || "Не удалось получить ответ.");
        }

        await readChatStream(response, {
          onSources: (sources) => patch((message) => ({...message, sources})),
          onThinking: (thinking) =>
            patch((message) => ({...message, thinking: (message.thinking ?? "") + thinking})),
          onDelta: (delta) => patch((message) => ({...message, text: message.text + delta})),
          onError: (message) => {
            streamError = message;
          },
        });

        patch((message) => {
          partialText = message.text;
          return {
            ...message,
            durationMs: Date.now() - started,
            // После сбоя показываем уже полученный текст и причину; без текста — причину вместо ответа.
            ...(streamError
              ? message.text
                ? {stopped: true}
                : {failed: true, text: streamError}
              : {}),
          };
        });
        if (streamError && partialText) {
          setError(streamError);
        }
      } catch (requestError) {
        if (controller.signal.aborted) {
          // Нажали «Стоп»: полученный текст остаётся, вопрос можно повторить.
          patch((message) => ({
            ...message,
            stopped: true,
            ...(message.text ? {durationMs: Date.now() - started} : {}),
          }));
        } else {
          const message =
            requestError instanceof Error ? requestError.message : "Ошибка сети.";
          patch((current) => ({...current, failed: true, text: message}));
        }
      } finally {
        if (chatAbort.current === controller) {
          chatAbort.current = null;
        }
        setBusy(false);
      }
    },
    [setMessages],
  );

  // Повтор последнего вопроса: неудавшийся ответ убирается, вопрос остаётся в истории.
  const retry = useCallback(() => {
    if (chatAbort.current) {
      return;
    }
    const current = getMessages();
    const last = current.at(-1);
    const userQuestion = current.at(-2);
    if (!last || last.role !== "assistant" || !userQuestion || userQuestion.role !== "user") {
      return;
    }
    setError(null);
    setMessages((previous) => previous.slice(0, -1));
    void ask(userQuestion.text, {appendQuestion: false});
  }, [ask, getMessages, setMessages]);

  const uploadFiles = useCallback(
    async (files: File[]) => {
      if (indexingNow.current) {
        return;
      }
      setError(null);
      const {accepted, rejected} = partitionBySupport(files);
      if (rejected.length) {
        setError(
          `Формат не поддерживается: ${rejected.map((file) => file.name).join(", ")}. Подходят файлы ${SUPPORTED_EXTENSIONS.join(", ")}.`,
        );
      }
      if (!accepted.length) {
        return;
      }

      indexingNow.current = true;
      setIndexing(true);

      // Файлы индексируются по очереди: локальной модели тяжело считать
      // эмбеддинги для нескольких документов одновременно.
      for (const file of accepted) {
        const uploadId = newId();
        setUploads((previous) => [...previous, {id: uploadId, name: file.name}]);
        try {
          const text = await file.text();
          if (!text.trim()) {
            throw new Error("Файл пустой.");
          }
          if (text.length > MAX_DOC_CHARS) {
            throw new Error(`Слишком большой: лимит ${MAX_DOC_CHARS} символов.`);
          }
          const response = await fetch("/api/index", {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({name: file.name, text}),
          });
          const result = (await response.json().catch(() => null)) as
            | {docId?: string; error?: string}
            | null;
          if (!response.ok || !result?.docId) {
            throw new Error(
              result?.error || "Не удалось проиндексировать документ. Попробуйте ещё раз.",
            );
          }
          setUploads((previous) => previous.filter((upload) => upload.id !== uploadId));
          setFreshId(result.docId);
          await refreshDocs();
        } catch (uploadError) {
          const message = uploadError instanceof Error ? uploadError.message : "Ошибка сети.";
          setUploads((previous) =>
            previous.map((upload) =>
              upload.id === uploadId ? {...upload, error: message} : upload,
            ),
          );
          setTimeout(() => {
            setUploads((previous) => previous.filter((upload) => upload.id !== uploadId));
          }, FAILED_UPLOAD_RESET_MS);
        }
      }

      indexingNow.current = false;
      setIndexing(false);
    },
    [refreshDocs],
  );

  const loadDemo = useCallback(async () => {
    if (indexingNow.current || chatAbort.current) {
      return;
    }
    indexingNow.current = true;
    setIndexing(true);
    setError(null);
    try {
      const response = await fetch("/api/demo", {method: "POST"});
      const result = (await response.json().catch(() => null)) as {error?: string} | null;
      if (!response.ok) {
        throw new Error(result?.error || "Не удалось загрузить примеры.");
      }
      await refreshDocs();
    } catch (demoError) {
      setError(demoError instanceof Error ? demoError.message : "Ошибка сети.");
    } finally {
      indexingNow.current = false;
      setIndexing(false);
    }
  }, [refreshDocs]);

  const remove = useCallback(
    async (docId: string) => {
      setError(null);
      try {
        const response = await fetch(`/api/index?docId=${encodeURIComponent(docId)}`, {
          method: "DELETE",
        });
        const result = (await response.json().catch(() => null)) as {error?: string} | null;
        if (!response.ok) {
          throw new Error(result?.error || "Не удалось удалить документ.");
        }
        await refreshDocs();
      } catch (removeError) {
        setError(removeError instanceof Error ? removeError.message : "Ошибка сети.");
      }
    },
    [refreshDocs],
  );

  const openPicker = useCallback(() => fileInput.current?.click(), []);

  const hasFiles = (event: React.DragEvent) =>
    Array.from(event.dataTransfer.types).includes("Files");

  // Перенос файлов мышью: счётчик вложенных enter/leave не даёт подсветке мигать.
  const onDragEnter = (event: React.DragEvent) => {
    if (!hasFiles(event)) {
      return;
    }
    event.preventDefault();
    dragDepth.current += 1;
    if (!busy) {
      setDragging(true);
    }
  };

  const onDragOver = (event: React.DragEvent) => {
    if (!hasFiles(event)) {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = busy ? "none" : "copy";
  };

  const onDragLeave = (event: React.DragEvent) => {
    if (!hasFiles(event)) {
      return;
    }
    dragDepth.current -= 1;
    if (dragDepth.current <= 0) {
      dragDepth.current = 0;
      setDragging(false);
    }
  };

  const onDrop = (event: React.DragEvent) => {
    if (!hasFiles(event)) {
      return;
    }
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (busy) {
      setError("Дождитесь окончания ответа модели, затем добавьте документы.");
      return;
    }
    void uploadFiles(Array.from(event.dataTransfer.files));
  };

  const onPicked = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length && !busy) {
      void uploadFiles(files);
    }
  };

  return {
    // данные
    messages, docs, docsReady, models, question, busy, uploads, indexing,
    error, docsError, freshId, dragging,
    // действия
    setMessages, setQuestion, setError,
    ask, retry, uploadFiles, loadDemo, remove,
    stop: () => chatAbort.current?.abort(),
    openPicker, fileInput, onPicked,
    dragHandlers: {onDragEnter, onDragOver, onDragLeave, onDrop},
  };
}
