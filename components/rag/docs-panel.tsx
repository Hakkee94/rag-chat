"use client";

import {useEffect, useState} from "react";
import {LoaderCircle, Sparkles, Trash2, TriangleAlert, Upload, X} from "lucide-react";
import {fileExtension, pluralRu, SUPPORTED_EXTENSIONS} from "@/lib/rag/upload";
import type {DocMeta} from "@/lib/rag/store";
import {BrandMark} from "./brand-mark";
import {cn, formatDate} from "./format";
import type {Models, UploadItem} from "./types";

type DocsPanelProps = {
  docs: DocMeta[];
  /** Только что добавленный документ — подсвечивается в списке. */
  freshId: string | null;
  uploads: UploadItem[];
  /** Идёт индексация файла или примеров. */
  uploading: boolean;
  /** Идёт генерация: менять базу знаний сейчас нельзя. */
  locked: boolean;
  models: Models | undefined;
  dragging: boolean;
  error: string;
  onUpload: () => void;
  onRemove: (docId: string) => void;
  onLoadDemo: () => void;
  onClose: () => void;
};

// Подтверждение удаления сбрасывается, если передумали.
const CONFIRM_RESET_MS = 4000;

// Левая панель: база знаний — загрузка, список и удаление документов.
export function DocsPanel(props: DocsPanelProps) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const sorted = [...props.docs].sort((a, b) => b.indexedAt - a.indexedAt);
  const busy = props.uploading || props.locked;

  // Кнопка «Удалить?» сама возвращается назад, если клика не было.
  useEffect(() => {
    if (!confirming) {
      return;
    }
    const timer = setTimeout(() => setConfirming(null), CONFIRM_RESET_MS);
    return () => clearTimeout(timer);
  }, [confirming]);

  return (
    <aside className="flex h-full w-full flex-col border-r border-line bg-surface">
      <div className="flex items-center gap-2.5 px-4 pb-3 pt-4">
        <BrandMark />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight tracking-tight text-ink">RAG Chat</p>
          <p className="text-xs text-muted">поиск по документам</p>
        </div>
        <button
          type="button"
          className="icon-btn lg:hidden"
          aria-label="Закрыть панель документов"
          onClick={props.onClose}
        >
          <X size={18} />
        </button>
      </div>

      <div className="px-3 pt-1">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
            База знаний
          </h2>
          <span className="text-xs tabular-nums text-muted">{props.docs.length}</span>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={props.onUpload}
          className={cn(
            "mt-2 flex w-full cursor-pointer flex-col items-center gap-0.5 rounded-xl border border-dashed px-3 py-3.5 text-center transition disabled:cursor-not-allowed disabled:opacity-50",
            props.dragging
              ? "border-accent bg-accent-soft"
              : "border-line-strong hover:border-accent hover:bg-surface-2",
          )}
        >
          <Upload size={18} className="text-muted" />
          <span className="text-sm font-medium text-ink">
            {props.uploading ? "Индексация…" : "Перетащите файлы сюда"}
          </span>
          <span className="text-xs text-muted">
            или нажмите · {SUPPORTED_EXTENSIONS.slice(0, 2).join(", ")}
          </span>
        </button>
      </div>

      {props.error && (
        <p
          role="alert"
          className="mx-3 mt-3 rounded-lg bg-danger-soft px-3 py-2 text-xs leading-5 text-danger"
        >
          {props.error}
        </p>
      )}

      <ul className="flex-1 overflow-y-auto px-2 pb-2 pt-2">
        {props.uploads.map((upload) => (
          <li key={upload.id} className="rise rounded-xl px-2.5 py-2">
            <p className="flex items-center gap-2 text-sm text-ink">
              {upload.error ? (
                <TriangleAlert size={15} className="shrink-0 text-danger" />
              ) : (
                <LoaderCircle size={15} className="shrink-0 animate-spin text-accent" />
              )}
              <span className="truncate">{upload.name}</span>
              <span className="shrink-0 text-xs text-muted">
                {upload.error ? "не добавлен" : "индексация…"}
              </span>
            </p>
            {upload.error && (
              <p className="mt-1 pl-[23px] text-xs leading-5 text-danger">{upload.error}</p>
            )}
          </li>
        ))}

        {sorted.map((doc) => {
          const isMarkdown = fileExtension(doc.name) === ".md";
          return (
            <li
              key={doc.id}
              className={cn(
                "group flex items-center gap-2.5 rounded-xl px-2.5 py-2 transition-colors hover:bg-surface-2",
                props.freshId === doc.id && "fresh",
              )}
            >
              <span
                title={isMarkdown ? "Markdown" : "Текстовый файл"}
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold tracking-wide",
                  isMarkdown
                    ? "bg-accent-soft text-accent-ink"
                    : "bg-surface-2 text-ink-2 group-hover:bg-canvas",
                )}
              >
                {isMarkdown ? "MD" : "TXT"}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink" title={doc.name}>
                  {doc.name}
                </p>
                <p className="truncate text-xs text-muted">
                  {pluralRu(doc.chunkCount, ["фрагмент", "фрагмента", "фрагментов"])} ·{" "}
                  {formatDate(doc.indexedAt)}
                </p>
              </div>
              {confirming === doc.id ? (
                <button
                  type="button"
                  className="shrink-0 cursor-pointer rounded-md px-2 py-1 text-xs font-semibold text-danger hover:bg-danger-soft"
                  onClick={() => {
                    setConfirming(null);
                    props.onRemove(doc.id);
                  }}
                >
                  Удалить?
                </button>
              ) : (
                <button
                  type="button"
                  aria-label={`Удалить документ ${doc.name}`}
                  title="Удалить документ"
                  disabled={props.locked || props.uploading}
                  onClick={() => setConfirming(doc.id)}
                  className="icon-btn h-8 w-8 cursor-pointer text-muted opacity-0 hover:text-danger focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100 disabled:opacity-0"
                >
                  <Trash2 size={15} />
                </button>
              )}
            </li>
          );
        })}

        {!props.docs.length && !props.uploads.length && (
          <li className="px-2 py-6 text-center">
            <p className="text-xs leading-5 text-muted">
              Документов пока нет. Добавьте файл — или начните с готовых примеров.
            </p>
            <button
              type="button"
              className="btn btn-secondary mt-3 w-full"
              disabled={busy}
              onClick={props.onLoadDemo}
            >
              {props.uploading ? (
                <LoaderCircle size={14} className="animate-spin" />
              ) : (
                <Sparkles size={14} />
              )}
              {props.uploading ? "Индексирую примеры…" : "Загрузить примеры"}
            </button>
          </li>
        )}
      </ul>

      <div className="border-t border-line px-4 py-3">
        {props.models === null ? (
          <p className="flex items-center gap-2 text-xs text-danger">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-danger" />
            AI не настроен
          </p>
        ) : props.models ? (
          <p
            className="flex items-center gap-2 truncate text-xs text-muted"
            title="Модель генерации и модель эмбеддингов из настроек сервера"
          >
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-ok" />
            <span className="truncate">{props.models.llm}</span>
            <span className="shrink-0">·</span>
            <span className="truncate">{props.models.embed}</span>
          </p>
        ) : null}
      </div>
    </aside>
  );
}
