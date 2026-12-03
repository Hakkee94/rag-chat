"use client";

import {useEffect, useRef, useState} from "react";
import {ArrowDown, Info, LoaderCircle, Sparkles, TriangleAlert, Upload, X} from "lucide-react";
import {pluralRu} from "@/lib/rag/upload";
import {BrandMark} from "./brand-mark";
import {Composer} from "./composer";
import {MessageView} from "./message-view";
import type {Message, Models} from "./types";

type ChatPanelProps = {
  messages: Message[];
  busy: boolean;
  docsCount: number;
  /** Список документов получен от сервера. */
  docsReady: boolean;
  models: Models | undefined;
  question: string;
  error: string | null;
  suggestions: string[];
  onQuestionChange: (question: string) => void;
  onSend: () => void;
  onStop: () => void;
  onRetry: () => void;
  onAsk: (question: string) => void;
  onUpload: () => void;
  onLoadDemo: () => void;
  onDismissError: () => void;
};

// Расстояние от низа, ближе которого список считается «прокрученным в конец».
const BOTTOM_THRESHOLD_PX = 80;

// Правая часть: переписка и поле ввода. Ответ ассистента дополняется
// по мере генерации (стриминг), под ним — источники.
export function ChatPanel(props: ChatPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [atBottom, setAtBottom] = useState(true);

  // Автопрокрутка только пока читатель внизу: если он листает вверх
  // во время генерации, список не дёргается обратно на каждый токен.
  useEffect(() => {
    const list = scrollRef.current;
    if (list && atBottom) {
      list.scrollTop = list.scrollHeight;
    }
  }, [props.messages, props.error, props.models, atBottom]);

  function onScroll() {
    const list = scrollRef.current;
    if (!list) {
      return;
    }
    setAtBottom(list.scrollHeight - list.scrollTop - list.clientHeight < BOTTOM_THRESHOLD_PX);
  }

  function send() {
    setAtBottom(true);
    props.onSend();
  }

  const docCountText = pluralRu(props.docsCount, ["документ", "документа", "документов"]);

  return (
    <section className="relative flex h-full min-w-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        onScroll={onScroll}
        role="log"
        aria-label="Переписка"
        className="flex-1 overflow-y-auto px-4 sm:px-6"
      >
        <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-end gap-5 py-6">
          {!props.docsReady ? (
            <p
              aria-label="Загружаю базу знаний"
              className="flex flex-1 items-center justify-center text-muted"
            >
              <LoaderCircle size={20} className="animate-spin" />
            </p>
          ) : props.messages.length === 0 ? (
            <EmptyState
              docsCount={props.docsCount}
              docCountText={docCountText}
              suggestions={props.suggestions}
              onAsk={(question) => {
                setAtBottom(true);
                props.onAsk(question);
              }}
              onUpload={props.onUpload}
              onLoadDemo={props.onLoadDemo}
            />
          ) : (
            props.messages.map((message, index) => (
              <MessageView
                key={message.id}
                message={message}
                streaming={props.busy && index === props.messages.length - 1}
                onRetry={props.onRetry}
              />
            ))
          )}
        </div>
        {!atBottom && props.messages.length > 0 ? (
          <div className="sticky bottom-3 flex justify-center">
            <button
              type="button"
              aria-label="Прокрутить к последнему сообщению"
              title="Вниз"
              onClick={() => {
                setAtBottom(true);
                const list = scrollRef.current;
                if (list) {
                  list.scrollTop = list.scrollHeight;
                }
              }}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-line bg-canvas text-ink-2 shadow-md transition hover:text-ink"
            >
              <ArrowDown size={16} />
            </button>
          </div>
        ) : null}
      </div>

      <div className="shrink-0 px-4 pb-3 sm:px-6">
        <div className="mx-auto max-w-3xl">
          {props.models === null && (
            <div
              role="alert"
              className="mb-3 flex items-start gap-2.5 rounded-xl border border-accent/30 bg-accent-soft px-3.5 py-2.5 text-sm leading-relaxed text-accent-ink"
            >
              <Info size={16} className="mt-0.5 shrink-0" />
              <p>
                AI не настроен. Создайте в папке проекта файл <code>.env.local</code> с
                переменными <code>LLM_MODEL</code> и <code>EMBED_MODEL</code> и перезапустите
                сервер.
              </p>
            </div>
          )}

          {props.error && (
            <div
              role="alert"
              className="rise mb-3 flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
            >
              <TriangleAlert size={16} className="mt-0.5 shrink-0" />
              <p className="min-w-0 flex-1 leading-relaxed">{props.error}</p>
              <button
                type="button"
                aria-label="Закрыть сообщение"
                className="icon-btn -mr-1 h-7 w-7 text-danger"
                onClick={props.onDismissError}
              >
                <X size={15} />
              </button>
            </div>
          )}

          <Composer
            value={props.question}
            busy={props.busy}
            disabled={props.docsCount === 0}
            placeholder={
              props.docsCount === 0
                ? "Сначала добавьте документы"
                : "Задайте вопрос по документам…"
            }
            onChange={props.onQuestionChange}
            onSend={send}
            onStop={props.onStop}
            onAttach={props.onUpload}
          />
          <p className="mt-2 text-center text-xs leading-5 text-muted">
            Ответ строит модель по найденным фрагментам — проверяйте факты по источникам.
          </p>
        </div>
      </div>
    </section>
  );
}

// Экран до первого вопроса: с документами — подсказки, без них — с чего начать.
function EmptyState({
  docsCount,
  docCountText,
  suggestions,
  onAsk,
  onUpload,
  onLoadDemo,
}: {
  docsCount: number;
  docCountText: string;
  suggestions: string[];
  onAsk: (question: string) => void;
  onUpload: () => void;
  onLoadDemo: () => void;
}) {
  if (docsCount === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
        <HeroMark size="h-16 w-16 rounded-[1.5rem]" />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">
          Спросите свою базу знаний
        </h1>
        <p className="mt-3 max-w-md text-[15px] leading-relaxed text-ink-2">
          Добавьте документы — приложение найдёт в них ответ по смыслу и покажет, из какого
          фрагмента он взят.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button type="button" className="btn btn-primary" onClick={onUpload}>
            <Upload size={16} />
            Загрузить документы
          </button>
          <button type="button" className="btn btn-secondary" onClick={onLoadDemo}>
            <Sparkles size={16} />
            Загрузить примеры
          </button>
        </div>
        <p className="mt-4 text-xs text-muted">
          .txt и .md · можно перетащить файлы в любое место окна
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
      <HeroMark size="h-14 w-14 rounded-[1.3rem]" />
      <h1 className="mt-5 text-2xl font-semibold tracking-tight text-ink sm:text-[26px]">
        Спросите свою базу знаний
      </h1>
      <p className="mt-3 max-w-md text-[15px] leading-relaxed text-ink-2">
        В базе {docCountText}. Ответ придёт сразу по словам — со ссылками на фрагменты, из
        которых он собран.
      </p>
      <ul className="mx-auto mt-7 grid w-full max-w-2xl gap-2 sm:grid-cols-2">
        {suggestions.map((suggestion) => (
          <li key={suggestion}>
            <button
              type="button"
              onClick={() => onAsk(suggestion)}
              className="group flex h-full w-full cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-canvas px-3.5 py-3 text-left transition hover:border-line-strong hover:bg-surface"
            >
              <Sparkles
                size={15}
                className="mt-0.5 shrink-0 text-muted transition-colors group-hover:text-accent"
              />
              <span className="text-sm leading-5 text-ink-2 transition-colors group-hover:text-ink">
                {suggestion}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Знак приложения с мягким свечением — для пустого экрана.
function HeroMark({size}: {size: string}) {
  return (
    <div className="relative">
      <div
        aria-hidden="true"
        className="absolute -inset-5 rounded-full bg-accent/25 blur-2xl dark:bg-accent/30"
      />
      <BrandMark className={size} />
    </div>
  );
}
