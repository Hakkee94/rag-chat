"use client";

import {useCallback, useEffect, useState} from "react";
import {readChatStream} from "@/lib/rag/chat-client";
import {ChatPanel, type Message} from "./chat-panel";
import {DocsPanel, type DocMeta} from "./docs-panel";

// Рабочая область: состояние переписки и базы знаний, вызовы API.
export function RagWorkspace() {
  const [docs, setDocs] = useState<DocMeta[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState("");
  const [docsError, setDocsError] = useState("");

  const refreshDocs = useCallback(async () => {
    try {
      const response = await fetch("/api/index", {cache: "no-store"});
      const result = (await response.json().catch(() => null)) as
        | {docs?: DocMeta[]; error?: string}
        | null;
      if (!response.ok || !Array.isArray(result?.docs)) {
        throw new Error(result?.error || "Не удалось загрузить список документов.");
      }
      setDocs(result.docs);
      setDocsError("");
    } catch (requestError) {
      setDocsError(requestError instanceof Error ? requestError.message : "Ошибка сети.");
    }
  }, []);

  useEffect(() => {
    // Монтирование — легитимный момент для первой загрузки списка:
    // все setState здесь выполняются после await, то есть асинхронно.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshDocs();
  }, [refreshDocs]);

  async function upload(file: File) {
    setUploading(true);
    setError("");
    try {
      let text: string;
      try {
        text = await file.text();
      } catch {
        throw new Error("Не удалось прочитать файл. Поддерживаются .txt и .md.");
      }
      const response = await fetch("/api/index", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({name: file.name, text}),
      });
      const result = (await response.json().catch(() => null)) as {error?: string} | null;
      if (!response.ok) {
        throw new Error(result?.error || "Не удалось проиндексировать документ.");
      }
      await refreshDocs();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Ошибка сети.");
    } finally {
      setUploading(false);
    }
  }

  async function loadDemo() {
    setDemoLoading(true);
    setError("");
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
      setDemoLoading(false);
    }
  }

  async function remove(docId: string) {
    setError("");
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
  }

  async function ask() {
    const trimmed = question.trim();
    if (!trimmed || busy || !docs.length) {
      return;
    }

    setQuestion("");
    setError("");
    setBusy(true);
    setMessages((prev) => [
      ...prev,
      {role: "user", text: trimmed},
      {role: "assistant", text: ""},
    ]);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({question: trimmed}),
      });

      if (!response.ok) {
        const result = (await response.json().catch(() => null)) as {error?: string} | null;
        throw new Error(result?.error || "Не удалось получить ответ.");
      }

      let streamError = "";
      await readChatStream(response, {
        onSources: (sources) => {
          setMessages((prev) => {
            const next = [...prev];
            next[next.length - 1] = {...next[next.length - 1], sources};
            return next;
          });
        },
        onThinking: (thinking) => {
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            next[next.length - 1] = {...last, thinking: (last.thinking || "") + thinking};
            return next;
          });
        },
        onDelta: (delta) => {
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            next[next.length - 1] = {...last, text: last.text + delta};
            return next;
          });
        },
        onError: (message) => {
          streamError = message;
        },
      });

      if (streamError) {
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          next[next.length - 1] = {
            ...last,
            text: last.text || "Не удалось получить ответ.",
            failed: !last.text,
          };
          return next;
        });
        setError(streamError);
      }
    } catch (askError) {
      const message = askError instanceof Error ? askError.message : "Ошибка сети.";
      setMessages((prev) => {
        const next = [...prev];
        const last = next[next.length - 1];
        next[next.length - 1] = {...last, text: message, failed: true};
        return next;
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-dvh overflow-hidden">
      <DocsPanel
        docs={docs}
        uploading={uploading}
        demoLoading={demoLoading}
        disabled={busy}
        error={docsError}
        onUpload={upload}
        onRemove={remove}
        onLoadDemo={loadDemo}
      />
      <ChatPanel
        messages={messages}
        question={question}
        busy={busy}
        disabled={!docs.length}
        error={error}
        onQuestion={setQuestion}
        onSend={ask}
      />
    </div>
  );
}
