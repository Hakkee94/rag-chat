"use client";

import {useRef} from "react";
import {FilePlus2, Trash2} from "lucide-react";

export type DocMeta = {
  id: string;
  name: string;
  chunkCount: number;
  indexedAt: number;
};

type DocsPanelProps = {
  docs: DocMeta[];
  uploading: boolean;
  demoLoading: boolean;
  disabled: boolean;
  error: string;
  onUpload: (file: File) => void;
  onRemove: (docId: string) => void;
  onLoadDemo: () => void;
};

// Левая панель: документы базы знаний, загрузка и удаление.
export function DocsPanel(props: DocsPanelProps) {
  const fileInput = useRef<HTMLInputElement>(null);

  function pickFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) {
      props.onUpload(file);
    }
    event.target.value = "";
  }

  return (
    <aside className="flex h-full w-72 flex-col border-r border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-center justify-between px-4 py-3">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">База знаний</h2>
        <button
          className="flex items-center gap-1.5 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
          disabled={props.uploading || props.disabled}
          onClick={() => fileInput.current?.click()}
        >
          <FilePlus2 size={14} />
          {props.uploading ? "Индексирую…" : "Загрузить"}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".txt,.md,.markdown,text/plain"
          className="hidden"
          onChange={pickFile}
        />
      </div>

      {props.error && (
        <p className="mx-4 mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs leading-5 text-red-700 dark:bg-red-950 dark:text-red-300">
          {props.error}
        </p>
      )}

      <div className="flex-1 overflow-auto px-2 pb-2">
        {!props.docs.length && (
          <div className="px-2 py-6">
            <p className="text-xs leading-5 text-zinc-500 dark:text-zinc-400">
              Документов пока нет. Загрузите .txt или .md — и задавайте вопросы по их
              содержанию.
            </p>
            <button
              className="mt-3 w-full rounded-lg border border-zinc-300 px-2.5 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
              disabled={props.uploading || props.demoLoading || props.disabled}
              onClick={props.onLoadDemo}
            >
              {props.demoLoading ? "Индексирую примеры…" : "Загрузить примеры"}
            </button>
          </div>
        )}
        {props.docs.map((doc) => (
          <div
            key={doc.id}
            className="group flex items-center justify-between gap-2 rounded-lg px-2 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-900"
          >
            <div className="min-w-0">
              <p className="truncate text-sm text-zinc-900 dark:text-zinc-100">{doc.name}</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {doc.chunkCount} фрагм.
              </p>
            </div>
            <button
              aria-label={`Удалить документ ${doc.name}`}
              className="shrink-0 rounded-md p-1.5 text-zinc-400 opacity-0 transition hover:text-red-600 group-hover:opacity-100 focus-visible:opacity-100 dark:hover:text-red-400"
              disabled={props.disabled}
              onClick={() => props.onRemove(doc.id)}
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>
    </aside>
  );
}
