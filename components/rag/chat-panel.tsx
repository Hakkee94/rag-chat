"use client";

import {useEffect, useRef} from "react";
import {Loader2, Send} from "lucide-react";

export type Source = {
  docName: string;
  score: number;
};

export type Message = {
  role: "user" | "assistant";
  text: string;
  sources?: Source[];
  thinking?: string;
  failed?: boolean;
};

type ChatPanelProps = {
  messages: Message[];
  question: string;
  busy: boolean;
  disabled: boolean;
  error: string;
  onQuestion: (question: string) => void;
  onSend: () => void;
};

// Правая часть: переписка и поле ввода. Ответ ассистента дополняется
// по мере генерации (стриминг), под ним — источники.
export function ChatPanel(props: ChatPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = scrollRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [props.messages]);

  function onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      props.onSend();
    }
  }

  return (
    <section className="flex h-full min-w-0 flex-1 flex-col">
      <div ref={scrollRef} role="log" aria-label="Переписка" className="flex-1 overflow-auto px-4 py-4">
        {!props.messages.length ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <h1 className="max-w-md text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              Спросите свою базу знаний
            </h1>
            <p className="max-w-md text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              Загрузите документы слева и задайте вопрос. Ответ строится по смыслу
              найденных фрагментов, с указанием источников.
            </p>
          </div>
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-3">
            {props.messages.map((message, index) => (
              <div key={index}>
                {message.role === "user" ? (
                  <div className="flex justify-end">
                    <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-blue-600 px-4 py-2.5 text-sm leading-6 text-white">
                      {message.text}
                    </p>
                  </div>
                ) : (
                  <div className="flex justify-start">
                    <div
                      className={`max-w-[85%] rounded-2xl rounded-bl-sm border px-4 py-2.5 text-sm leading-6 ${
                        message.failed
                          ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
                          : "border-zinc-200 bg-white text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                      }`}
                    >
                      {message.text ? (
                        <p className="whitespace-pre-wrap">{message.text}</p>
                      ) : (
                        <p className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400">
                          <Loader2 size={14} className="animate-spin" />
                          {message.thinking ? "Размышляю…" : "Думаю…"}
                        </p>
                      )}
                      {!message.text && message.thinking && (
                        <p className="mt-2 max-h-20 overflow-hidden text-xs leading-5 text-zinc-400 dark:text-zinc-500">
                          {message.thinking.slice(-160)}
                        </p>
                      )}
                      {message.sources && message.sources.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {message.sources.map((source, sourceIndex) => (
                            <span
                              key={sourceIndex}
                              className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                              title={`Схожесть ${Math.round(source.score * 100)}%`}
                            >
                              {source.docName} · {Math.round(source.score * 100)}%
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {props.error && (
        <p className="mx-auto mb-2 w-full max-w-3xl rounded-lg bg-red-50 px-3 py-2 text-xs leading-5 text-red-700 dark:bg-red-950 dark:text-red-300">
          {props.error}
        </p>
      )}

      <div className="border-t border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <div className="mx-auto flex max-w-3xl items-end gap-2">
          <textarea
            aria-label="Вопрос"
            placeholder={props.disabled ? "Загрузите документы, чтобы начать" : "Спросите что-нибудь по документам…"}
            rows={1}
            value={props.question}
            disabled={props.disabled}
            onChange={(event) => props.onQuestion(event.target.value)}
            onKeyDown={onKeyDown}
            className="max-h-40 min-h-11 flex-1 resize-none rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm leading-6 outline-none focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
          <button
            aria-label="Отправить вопрос"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white transition hover:bg-blue-500 disabled:opacity-50"
            disabled={props.busy || props.disabled || !props.question.trim()}
            onClick={props.onSend}
          >
            {props.busy ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} />}
          </button>
        </div>
      </div>
    </section>
  );
}
