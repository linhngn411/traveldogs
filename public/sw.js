/* TravelDogs 2.0 Service Worker — An toàn, nhẹ, hỗ trợ offline fallback */

const CACHE_NAME = "traveldogs-pwa-v4";
const MEDIA_CACHE_NAME = "traveldogs-media-v1";
const PRECACHE_URLS = [
  "/offline",
  "/manifest.json",
  "/favicon.ico",
  "/apple-touch-icon.png",
  "/traveldogs_logo.png",
  "/icons/icon-mark.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME && key !== MEDIA_CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // KHÔNG bao giờ cache API riêng tư, Signed URL hóa đơn, hay Auth callback
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/auth/") ||
    url.pathname.startsWith("/invite/")
  ) {
    return;
  }

  // Trang HTML điều hướng: ưu tiên mạng (Network-first), mất mạng fallback về /offline
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request, { redirect: "manual" }).catch(async () => {
        const offline = await caches.match("/offline");
        return offline || new Response("Offline", { status: 503 });
      })
    );
    return;
  }

  // Ảnh tĩnh nội bộ (avatar cún, thumbnail/nền pixel art, icon, logo):
  // Cache-First tuyệt đối để load 1 lần duy nhất, chuyển trang/mở lại KHÔNG bao giờ tải lại
  const isImmutableMediaAsset =
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/traveldogs_logo.png" ||
    url.pathname === "/favicon.ico" ||
    url.pathname === "/apple-touch-icon.png";

  if (isImmutableMediaAsset) {
    event.respondWith(
      caches.open(MEDIA_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.ok) {
          cache.put(request, response.clone());
        }
        return response;
      })
    );
    return;
  }

  // Tài nguyên tĩnh (_next/static, manifest): Stale-While-Revalidate
  const isStaticAsset =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname === "/manifest.json";

  if (isStaticAsset) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
            }
            return response;
          })
          .catch(() => cached);

        return cached || networkFetch;
      })
    );
  }
});
