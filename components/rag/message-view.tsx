"use client";

import {memo, useCallback, useEffect, useState} from "react";
import {Brain, ChevronDown, LoaderCircle, RotateCcw, TriangleAlert} from "lucide-react";
import {CopyButton} from "./copy-button";
import {BrandMark} from "./brand-mark";
import {cn, formatDuration} from "./format";
import {Markdown} from "./markdown";
import {SourceList} from "./source-list";
import type {Message} from "./types";

type MessageViewProps = {
  message: Message;
  /** Это последнее сообщение, и ответ ещё идёт. */
  streaming: boolean;
  onRetry: () => void;
};

export const MessageView = memo(function MessageView(props: MessageViewProps) {
  if (props.message.role === "user") {
    return (
      <div className="rise flex justify-end">
        <p className="max-w-[85%] rounded-[18px] rounded-br-md bg-accent-soft px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap text-accent-ink">
          {props.message.text}
        </p>
      </div>
    );
  }
  return <AssistantMessage {...props} />;
});

function AssistantMessage({message, streaming, onRetry}: MessageViewProps) {
  const [openSources, setOpenSources] = useState<ReadonlySet<number>>(() => new Set());

  const toggleSource = useCallback((index: number) => {
    setOpenSources((previous) => {
      const next = new Set(previous);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  }, []);

  // Метка [n] в тексте только раскрывает источник; закрыть его можно кнопкой ниже.
  const showSource = useCallback((index: number) => {
    setOpenSources((previous) => new Set(previous).add(index));
  }, []);

  const sources = message.sources ?? [];
  // Ответ ещё не начался: показываем статус вместо пустого места.
  const waiting = streaming && !message.text;
  const finished = !streaming && (Boolean(message.text) || Boolean(message.stopped));

  return (
    <div className="rise group flex gap-3">
      <BrandMark className="mt-0.5 h-7 w-7 rounded-[0.6rem]" />
      <div className="min-w-0 flex-1">
        {message.thinking && !message.failed && (
          <ThinkingBlock text={message.thinking} live={waiting} />
        )}

        {message.failed ? (
          <Failure message={message} onRetry={onRetry} />
        ) : (
          <>
            {message.text ? (
              <div className={cn(streaming && "streaming")}>
                <Markdown text={message.text} onCitation={showSource} />
              </div>
            ) : waiting ? (
              <p className="flex items-center gap-2 text-sm text-muted">
                <LoaderCircle size={15} className="animate-spin" />
                {sources.length ? "Модель думает над ответом" : "Ищу по документам"}
                <Elapsed />
              </p>
            ) : message.stopped ? (
              <p className="text-sm text-muted">Ответ остановлен до первого слова.</p>
            ) : null}

            {finished && (
              <div className="mt-2.5 flex min-h-7 flex-wrap items-center gap-x-1 gap-y-1 text-xs text-muted">
                {message.text && (
                  <CopyButton
                    getText={() => message.text}
                    label="Копировать ответ"
                    className="icon-btn h-7 w-7 rounded-md"
                  />
                )}
                {message.stopped ? (
                  <>
                    <span>Ответ остановлен</span>
                    <RetryButton onClick={onRetry} />
                  </>
                ) : message.durationMs !== undefined ? (
                  <span className="tabular-nums">Ответ за {formatDuration(message.durationMs)}</span>
                ) : null}
              </div>
            )}
          </>
        )}

        {sources.length > 0 && !message.failed && (
          <SourceList sources={sources} open={openSources} onToggle={toggleSource} />
        )}
      </div>
    </div>
  );
}

// «Размышления» reasoning-модели. Пока ответа нет — видны вживую (последние
// строки), как только пошёл текст — сворачиваются в кнопку по желанию читателя.
function ThinkingBlock({text, live}: {text: string; live: boolean}) {
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const open = expanded ?? live;

  return (
    <div className="mb-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setExpanded(!open)}
        className="flex cursor-pointer items-center gap-1.5 rounded-md text-xs font-medium text-muted transition-colors hover:text-ink-2"
      >
        {live ? (
          <LoaderCircle size={13} className="animate-spin" />
        ) : (
          <Brain size={13} />
        )}
        {live ? (
          <>
            Размышляю
            <Elapsed />
          </>
        ) : (
          "Размышления модели"
        )}
        {!live && (
          <ChevronDown size={14} className={cn("transition-transform", open && "rotate-180")} />
        )}
      </button>
      {open && (
        <div className="rise mt-2 max-h-36 overflow-y-auto whitespace-pre-wrap rounded-lg bg-surface px-3 py-2 text-xs leading-relaxed text-muted">
          {live ? text.slice(-500) : text.trim()}
        </div>
      )}
    </div>
  );
}

// Секунды с начала ожидания: видно, что модель работает, а не зависла.
function Elapsed() {
  const [ms, setMs] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setMs(Date.now() - started), 500);
    return () => clearInterval(timer);
  }, []);

  if (ms < 3000) {
    return null;
  }
  return <span className="tabular-nums">{formatDuration(ms)}</span>;
}

function RetryButton({onClick}: {onClick: () => void}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 font-medium text-accent hover:bg-accent-soft"
    >
      <RotateCcw size={13} />
      Повторить
    </button>
  );
}

function Failure({message, onRetry}: {message: Message; onRetry: () => void}) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-3 text-sm text-danger"
    >
      <TriangleAlert size={16} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">Ответ не получен</p>
        <p className="mt-0.5 leading-relaxed">{message.text}</p>
        <button
          type="button"
          onClick={onRetry}
          className="btn btn-secondary mt-2.5 h-8 border-danger/30 text-xs text-danger hover:bg-danger-soft"
        >
          <RotateCcw size={14} />
          Повторить
        </button>
      </div>
    </div>
  );
}
