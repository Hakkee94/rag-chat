"use client";

import {useCallback, useMemo, useSyncExternalStore} from "react";

type Listener = () => void;
type Update<T> = T | ((previous: T) => T);

type StoredState<T> = {
  get: () => T;
  set: (update: Update<T>) => void;
  subscribe: (listener: Listener) => () => void;
};

// Как долго копить изменения перед записью в localStorage: при стриминге
// ответ обновляется десятки раз в секунду, писать каждый раз незачем.
const FLUSH_DELAY_MS = 400;

// Состояние, которое переживает перезагрузку страницы: значение лежит
// в localStorage, а в памяти — его кэш. get() обязан возвращать один и тот
// же объект между вызовами, иначе useSyncExternalStore зациклится.
function createStoredState<T>(
  key: string,
  initial: T,
  sanitize: (value: unknown) => T,
): StoredState<T> {
  let snapshot: T | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<Listener>();

  const get = () => {
    if (snapshot === undefined) {
      try {
        const raw = window.localStorage.getItem(key);
        snapshot = raw ? sanitize(JSON.parse(raw)) : initial;
      } catch {
        // хранилище недоступно или данные битые — начинаем с исходного значения
        snapshot = initial;
      }
    }
    return snapshot;
  };

  const flush = () => {
    timer = undefined;
    try {
      window.localStorage.setItem(key, JSON.stringify(snapshot));
    } catch {
      // квота хранилища — приложение продолжит работать в памяти
    }
  };

  const set = (update: Update<T>) => {
    snapshot = typeof update === "function" ? (update as (previous: T) => T)(get()) : update;
    if (timer === undefined) {
      timer = setTimeout(flush, FLUSH_DELAY_MS);
    }
    for (const listener of listeners) {
      listener();
    }
  };

  const onPageHide = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      flush();
    }
  };

  const subscribe = (listener: Listener) => {
    listeners.add(listener);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("pagehide", onPageHide);
    };
  };

  return {get, set, subscribe};
}

/** useState, который сохраняет значение в localStorage и восстанавливает его после перезагрузки. */
export function useStoredState<T>(
  key: string,
  initial: T,
  sanitize: (value: unknown) => T,
): readonly [T, (update: Update<T>) => void, () => T] {
  const store = useMemo(() => createStoredState(key, initial, sanitize), [key, initial, sanitize]);
  const value = useSyncExternalStore(store.subscribe, store.get, () => initial);
  const set = useCallback((update: Update<T>) => store.set(update), [store]);
  return [value, set, store.get] as const;
}
