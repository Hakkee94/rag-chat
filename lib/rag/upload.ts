// Общие для клиента и сервера правила загрузки документов и мелкие
// помощники вывода. Без зависимостей, чтобы их можно было проверять тестами.

/** Лимит документа в символах. Сервер проверяет его в /api/index, клиент — заранее, до отправки. */
export const MAX_DOC_CHARS = 200000;

export const SUPPORTED_EXTENSIONS = [".txt", ".md", ".markdown"];

/** Расширение файла со точкой в нижнем регистре; для имени без расширения — пустая строка. */
export function fileExtension(name: string): string {
  const match = /\.([a-z0-9]+)$/i.exec(name.trim());
  return match ? `.${match[1].toLowerCase()}` : "";
}

export function isSupportedFile(name: string): boolean {
  return SUPPORTED_EXTENSIONS.includes(fileExtension(name));
}

/** Делит выбранные файлы на поддерживаемые и остальные — до чтения содержимого. */
export function partitionBySupport<T extends {name: string}>(
  files: readonly T[],
): {accepted: T[]; rejected: T[]} {
  const accepted: T[] = [];
  const rejected: T[] = [];
  for (const file of files) {
    (isSupportedFile(file.name) ? accepted : rejected).push(file);
  }
  return {accepted, rejected};
}

/** Русское склонение: pluralRu(3, ["фрагмент", "фрагмента", "фрагментов"]) → "3 фрагмента". */
export function pluralRu(count: number, forms: readonly [string, string, string]): string {
  const hundreds = Math.abs(count) % 100;
  const ones = hundreds % 10;
  if (hundreds >= 11 && hundreds <= 14) {
    return `${count} ${forms[2]}`;
  }
  if (ones === 1) {
    return `${count} ${forms[0]}`;
  }
  if (ones >= 2 && ones <= 4) {
    return `${count} ${forms[1]}`;
  }
  return `${count} ${forms[2]}`;
}
