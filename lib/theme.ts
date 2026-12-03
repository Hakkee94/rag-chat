// Общие константы темы: storage-ключ и скрипт, который применяет тему
// до первой отрисовки страницы (иначе при тёмной теме она успевает мигнуть
// светлой, пока загрузится React).

export const THEME_STORAGE_KEY = "rag-chat-theme";

export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t?t==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches){document.documentElement.setAttribute("data-theme","dark")}}catch(e){}})()`;
