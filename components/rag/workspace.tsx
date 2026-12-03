"use client";

import {useEffect, useState} from "react";
import {Eraser, PanelLeft, Upload} from "lucide-react";
import {pluralRu, SUPPORTED_EXTENSIONS} from "@/lib/rag/upload";
import {ChatPanel} from "./chat-panel";
import {DocsPanel} from "./docs-panel";
import {ThemeToggle} from "./theme-toggle";
import {cn} from "./format";
import {DEMO_SUGGESTIONS, GENERIC_SUGGESTIONS, useRagChat} from "./use-rag-chat";
import type {Message} from "./types";

const EMPTY_MESSAGES: Message[] = [];

// Рабочая область: панель документов слева и чат справа.
// Вся логика — переписка, загрузка, вызовы API — в хуке useRagChat.
export function RagWorkspace() {
  const {
    // данные
    messages,
    docs,
    docsReady,
    models,
    question,
    busy,
    uploads,
    indexing,
    error,
    docsError,
    freshId,
    dragging,
    // действия
    setMessages,
    setQuestion,
    setError,
    ask,
    retry,
    remove,
    loadDemo,
    stop,
    openPicker,
    fileInput,
    onPicked,
    dragHandlers,
  } = useRagChat();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Закрыть панель документов на телефоне по Escape.
  useEffect(() => {
    if (!sidebarOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSidebarOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sidebarOpen]);

  const chunkTotal = docs.reduce((total, doc) => total + doc.chunkCount, 0);
  const totalChunks = pluralRu(chunkTotal, ["фрагмент", "фрагмента", "фрагментов"]);
  const totalDocs = pluralRu(docs.length, ["документ", "документа", "документов"]);
  // Вопросы про кухню и животных имеют смысл только для примеров из папки demo/.
  const hasDemo = docs.some((doc) => doc.id.startsWith("demo:"));
  const suggestions = hasDemo ? [...DEMO_SUGGESTIONS, GENERIC_SUGGESTIONS[0]] : GENERIC_SUGGESTIONS;

  return (
    <div className="relative flex h-dvh overflow-hidden bg-canvas text-ink" {...dragHandlers}>
      <input
        ref={fileInput}
        type="file"
        multiple
        accept=".txt,.md,.markdown,text/plain,text/markdown"
        className="hidden"
        onChange={onPicked}
      />

      {sidebarOpen && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-[var(--overlay)] lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <div
        className={cn(
          "fixed inset-y-0 left-0 z-40 w-[300px] max-w-[85vw] shrink-0 transition-transform duration-200 ease-out lg:static lg:z-auto lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <DocsPanel
          docs={docs}
          freshId={freshId}
          uploads={uploads}
          uploading={indexing}
          locked={busy}
          models={models}
          dragging={dragging}
          error={docsError}
          onUpload={openPicker}
          onRemove={remove}
          onLoadDemo={loadDemo}
          onClose={() => setSidebarOpen(false)}
        />
      </div>

      <main className="flex h-full min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-1.5 border-b border-line px-3 sm:gap-2 sm:px-4">
          <button
            type="button"
            className="icon-btn lg:hidden"
            aria-label="Открыть базу знаний"
            title="База знаний"
            onClick={() => setSidebarOpen(true)}
          >
            <PanelLeft size={18} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink">
              {messages.length ? "Диалог" : "Новый диалог"}
            </p>
            <p className="truncate text-xs text-muted">
              {!docsReady
                ? "Загружаю базу знаний…"
                : docs.length
                  ? `${totalDocs} · ${totalChunks}`
                  : "База знаний пуста"}
            </p>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              className="btn btn-secondary h-9 px-2.5 text-xs"
              title="Очистить диалог"
              onClick={() => setMessages(EMPTY_MESSAGES)}
            >
              <Eraser size={15} />
              <span className="hidden sm:inline">Очистить</span>
            </button>
          )}
          <ThemeToggle />
        </header>

        <ChatPanel
          messages={messages}
          busy={busy}
          docsCount={docs.length}
          docsReady={docsReady}
          models={models}
          question={question}
          error={error}
          suggestions={suggestions}
          onQuestionChange={setQuestion}
          onSend={() => void ask(question)}
          onStop={stop}
          onRetry={retry}
          onAsk={(text) => void ask(text)}
          onUpload={openPicker}
          onLoadDemo={() => void loadDemo()}
          onDismissError={() => setError(null)}
        />
      </main>

      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-50 p-4">
          <div className="rise flex h-full flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-accent bg-canvas/90 text-center backdrop-blur-sm">
            <Upload size={40} className="text-accent" />
            <p className="text-xl font-semibold tracking-tight text-ink">
              Отпустите, чтобы добавить документы
            </p>
            <p className="text-sm text-muted">{SUPPORTED_EXTENSIONS.slice(0, 2).join(" и ")}</p>
          </div>
        </div>
      )}
    </div>
  );
}
