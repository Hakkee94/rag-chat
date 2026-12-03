import type {StreamSource} from "@/lib/rag/chat-client";

/** Найденный фрагмент, на который опирается ответ. */
export type Source = StreamSource & {text?: string};

export type Message = {
  id: string;
  role: "user" | "assistant";
  text: string;
  /** Фрагменты в том же порядке, что номера [1], [2]… в тексте ответа. */
  sources?: Source[];
  /** «Размышления» reasoning-модели: приходят потоком до основного текста. */
  thinking?: string;
  /** Сколько длилась генерация — заполняется, когда ответ получен целиком. */
  durationMs?: number;
  /** Ответ не получен, в text — причина. */
  failed?: boolean;
  /** Генерация прервана: кнопкой «Стоп» или сбоем после начала ответа. */
  stopped?: boolean;
};

/** Имена моделей из настроек сервера; null — AI не настроен; undefined — ещё грузится. */
export type Models = {llm: string; embed: string} | null;

/** Документ в процессе индексации или с ошибкой. */
export type UploadItem = {
  id: string;
  name: string;
  error?: string;
};
