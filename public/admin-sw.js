/* 다다철거 관리자 알림 전용 서비스워커. 페이지 요청(fetch)은 건드리지 않는다. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = { title: "다다철거", body: "새 소식이 있습니다.", url: "/admin/leads" };
  try { if (event.data) data = Object.assign(data, event.data.json()); } catch { /* 형식이 다른 알림은 기본 문구로 */ }
  event.waitUntil(self.registration.showNotification(data.title, {
    body: data.body,
    tag: data.tag,
    renotify: Boolean(data.tag),
    icon: "/icon.png",
    badge: "/icon.png",
    data: { url: data.url },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/admin/leads", self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of wins) {
      if (w.url.startsWith(self.location.origin + "/admin")) { await w.focus(); return w.navigate(url); }
    }
    return self.clients.openWindow(url);
  })());
});
