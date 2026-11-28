// Проверка Origin для серверных маршрутов.
//
// Один и тот же механизм во всех маршрутах: чужие сайты блокируются,
// а запросы с loopback-адресов (127.0.0.1, localhost) пропускаются даже
// при несовпадении порта или хоста — так работают локальные инструменты,
// браузерный прокси и автотесты.

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);

export function originAllowed(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    return true;
  }

  try {
    const originUrl = new URL(origin);
    const requestUrl = new URL(request.url);
    if (originUrl.origin === requestUrl.origin) {
      return true;
    }
    return LOOPBACK_HOSTS.has(originUrl.hostname) && LOOPBACK_HOSTS.has(requestUrl.hostname);
  } catch {
    return false;
  }
}
