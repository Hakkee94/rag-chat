// Склеивает имена классов, пропуская пустые.
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

/** «12 с», «1 мин 05 с». */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  if (minutes === 0) {
    return `${seconds} с`;
  }
  return `${minutes} мин ${String(seconds).padStart(2, "0")} с`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(timestamp: number): number {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

/** «сегодня», «вчера» или «3 дек» — для списка документов. */
export function formatDate(timestamp: number, now: number = Date.now()): string {
  const daysAgo = Math.round((startOfDay(now) - startOfDay(timestamp)) / DAY_MS);
  if (daysAgo <= 0) {
    return "сегодня";
  }
  if (daysAgo === 1) {
    return "вчера";
  }
  return new Intl.DateTimeFormat("ru-RU", {day: "numeric", month: "short"}).format(timestamp);
}
