"use client";

import {BookOpen} from "lucide-react";
import {pluralRu} from "@/lib/rag/upload";
import {cn} from "./format";
import type {Source} from "./types";

type SourceListProps = {
  sources: Source[];
  open: ReadonlySet<number>;
  onToggle: (index: number) => void;
};

const percent = (score: number) => `${Math.round(score * 100)}%`;

// Источники ответа: по кнопке на каждый найденный фрагмент. Номер на кнопке
// совпадает с меткой [n] в тексте, по клику раскрывается сам фрагмент.
export function SourceList({sources, open, onToggle}: SourceListProps) {
  return (
    <div className="mt-4 border-t border-line pt-3">
      <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
        <BookOpen size={14} />
        Источники ·{" "}
        {pluralRu(sources.length, ["фрагмент", "фрагмента", "фрагментов"])}
      </p>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {sources.map((source, index) => {
          const isOpen = open.has(index);
          return (
            <li key={index}>
              <button
                type="button"
                aria-expanded={isOpen}
                title={
                  source.text
                    ? "Показать фрагмент. Процент — схожесть фрагмента с вопросом"
                    : undefined
                }
                onClick={() => onToggle(index)}
                className={cn(
                  "chip max-w-full",
                  isOpen && "border-accent bg-accent-soft text-accent-ink hover:bg-accent-soft",
                  !source.text && "cursor-default opacity-70",
                )}
              >
                <span className="font-semibold">[{index + 1}]</span>
                <span className="max-w-[13rem] truncate">{source.docName}</span>
                <span className="text-muted">· {percent(source.score)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {sources.map((source, index) =>
        open.has(index) && source.text ? (
          <div
            key={`text-${index}`}
            className="rise mt-2 rounded-xl border border-line bg-surface p-3.5"
          >
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-2">
              {source.text}
            </p>
            <p className="mt-2 text-xs text-muted">
              Фрагмент {index + 1} · {source.docName} · схожесть {percent(source.score)}
            </p>
          </div>
        ) : null,
      )}
    </div>
  );
}
