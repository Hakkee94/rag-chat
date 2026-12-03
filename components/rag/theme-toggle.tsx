"use client";

import {useLayoutEffect, useSyncExternalStore} from "react";
import {Moon, Sun} from "lucide-react";
import {THEME_STORAGE_KEY} from "@/lib/theme";

export type Theme = "light" | "dark";

const CHANGE_EVENT = "rag-chat-theme-change";

function storedTheme(): Theme | null {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

/** Сохранённая тема, а если её нет — системная. */
export function currentTheme(): Theme {
  const stored = storedTheme();
  if (stored) {
    return stored;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}

export function setTheme(theme: Theme): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // хранилище недоступно — тема действует до перезагрузки
  }
  applyTheme(theme);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function subscribeTheme(listener: () => void): () => void {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  window.addEventListener("storage", listener);
  window.addEventListener(CHANGE_EVENT, listener);
  media.addEventListener("change", listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(CHANGE_EVENT, listener);
    media.removeEventListener("change", listener);
  };
}

// Кнопка переключения темы. Inline-скрипт в layout применяет сохранённую
// тему до первой отрисовки; здесь она же читается, чтобы показать верный значок.
export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribeTheme, currentTheme, () => "light" as Theme);

  // В режиме разработки React перемонтирует дерево и сбрасывает атрибут,
  // который выставил inline-скрипт, — возвращаем его до отрисовки.
  useLayoutEffect(() => {
    applyTheme(currentTheme());
  }, []);

  const next = theme === "dark" ? "light" : "dark";
  const label = next === "dark" ? "Включить тёмную тему" : "Включить светлую тему";

  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={label}
      title={label}
      onClick={() => setTheme(next)}
    >
      {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  );
}
