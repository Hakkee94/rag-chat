import {mkdir, readFile, writeFile} from "node:fs/promises";
import {createStore, parseStore, serializeStore, type VectorStore} from "./store";

const INDEX_DIR = ".rag-data";
const INDEX_FILE = `${INDEX_DIR}/index.json`;

// Хранилище живёт в памяти процесса и досинхронизируется с файлом на диске:
// в dev-режиме переживает перезапуск, на Vercel файловая система read-only —
// тогда индекс живёт только в памяти текущего инстанса.
const globalRef = globalThis as unknown as {
  __ragStore?: VectorStore;
  __ragStoreLoaded?: boolean;
};

export async function getStore(): Promise<VectorStore> {
  if (!globalRef.__ragStoreLoaded) {
    globalRef.__ragStoreLoaded = true;
    try {
      const restored = parseStore(await readFile(INDEX_FILE, "utf8"));
      if (restored) {
        globalRef.__ragStore = restored;
      }
    } catch {
      // файла ещё нет — начинаем с пустого индекса
    }
  }
  return (globalRef.__ragStore ??= createStore());
}

export async function replaceStore(next: VectorStore): Promise<void> {
  globalRef.__ragStore = next;
  try {
    await mkdir(INDEX_DIR, {recursive: true});
    await writeFile(INDEX_FILE, serializeStore(next), "utf8");
  } catch {
    // недоступная для записи файловая система — работаем в памяти
  }
}

// Изменения хранилища выполняются строго по очереди: пока один запрос
// считает и записывает индекс, второй ждёт своей очереди, а не работает
// с устаревшим снимком (иначе две одновременные загрузки затирают
// изменения друг друга).
let updateQueue: Promise<unknown> = Promise.resolve();

export function updateStore(
  mutate: (store: VectorStore) => Promise<VectorStore> | VectorStore,
): Promise<void> {
  const run = updateQueue.then(async () => {
    await replaceStore(await mutate(await getStore()));
  });
  // Неудачная мутация не должна застревать в очереди: ошибка уходит
  // вызвавшему коду, а следующие запросы продолжают выполняться.
  updateQueue = run.catch(() => undefined);
  return run;
}
