"use client";

import {useLayoutEffect, useRef} from "react";
import {ArrowUp, Paperclip, Square} from "lucide-react";
import {cn} from "./format";

type ComposerProps = {
  value: string;
  /** Ответ генерируется: вместо «Отправить» показываем «Остановить». */
  busy: boolean;
  /** Документов нет — отправлять вопрос некуда. */
  disabled: boolean;
  placeholder: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  onAttach: () => void;
};

const MAX_HEIGHT_PX = 200;

// Поле ввода: растёт вместе с текстом, Enter отправляет, Shift+Enter переносит строку.
export function Composer(props: ComposerProps) {
  const input = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const element = input.current;
    if (!element) {
      return;
    }
    element.style.height = "0px";
    element.style.height = `${Math.min(element.scrollHeight, MAX_HEIGHT_PX)}px`;
  }, [props.value]);

  function onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (!props.busy) {
        props.onSend();
      }
    }
  }

  const canSend = !props.busy && !props.disabled && Boolean(props.value.trim());

  return (
    <div className="rounded-[22px] border border-line bg-canvas shadow-[0_8px_30px_-12px_rgba(0,0,0,0.18)] transition-[border-color,box-shadow] focus-within:border-line-strong focus-within:shadow-[0_0_0_4px_color-mix(in_oklab,var(--accent)_14%,transparent),0_8px_30px_-12px_rgba(0,0,0,0.18)]">
      <textarea
        ref={input}
        aria-label="Вопрос"
        rows={1}
        placeholder={props.placeholder}
        disabled={props.disabled}
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
        onKeyDown={onKeyDown}
        className="block max-h-[200px] w-full resize-none bg-transparent px-4 pt-3.5 pb-1 text-[15px] leading-6 text-ink outline-none placeholder:text-muted disabled:cursor-not-allowed"
      />
      <div className="flex items-center gap-2 px-2.5 pb-2.5 pt-1">
        <button
          type="button"
          className="icon-btn h-9 w-9 rounded-full"
          aria-label="Добавить документ"
          title="Добавить документ (.txt, .md)"
          disabled={props.busy}
          onClick={props.onAttach}
        >
          <Paperclip size={17} />
        </button>
        <p className="hidden min-w-0 flex-1 truncate text-xs text-muted sm:block">
          Enter — отправить · Shift + Enter — перенос строки
        </p>
        <p className="min-w-0 flex-1 sm:hidden" />
        {props.busy ? (
          <button
            type="button"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-canvas text-ink transition hover:bg-surface-2"
            aria-label="Остановить генерацию"
            title="Остановить"
            onClick={props.onStop}
          >
            <Square size={13} fill="currentColor" />
          </button>
        ) : (
          <button
            type="button"
            className={cn(
              "flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-white transition",
              canSend
                ? "bg-accent shadow-[0_6px_16px_-8px_var(--accent)] hover:bg-accent-hover active:scale-95"
                : "bg-surface-2 text-muted",
            )}
            aria-label="Отправить вопрос"
            title="Отправить"
            disabled={!canSend}
            onClick={props.onSend}
          >
            <ArrowUp size={18} strokeWidth={2.4} />
          </button>
        )}
      </div>
    </div>
  );
}
