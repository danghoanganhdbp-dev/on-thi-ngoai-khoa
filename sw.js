const CACHE_NAME = "ngoai-khoa-v4";
const CORE_SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./quiz_engine.js",
  "./manifest.webmanifest",
  "./data/questions.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./assets/B1_image1_cb6c627d18.png",
  "./assets/B1_image2_b7abc4f1a8.png",
  "./assets/B1_image3_d9828ad74f.png",
  "./assets/B1_1_image1_25607e1b29.jpeg",
  "./assets/BM1_image1_7ed66785e2.jpeg",
  "./assets/BM1_image2_f200749f5d.jpeg",
  "./assets/TN_B5_image1_216253ec1c.jpg",
  "./assets/B9_p18_xray.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Cache-first for clinical image assets so offline image viewing is instant.
  if (url.pathname.includes("/assets/")) {
    event.respondWith(
      caches
        .match(request)
        .then(
          (cached) =>
            cached ||
            fetch(request).then((response) => {
              if (response && response.ok) {
                const copy = response.clone();
                caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
              }
              return response;
            })
        )
        .catch(() => new Response("", { status: 503, statusText: "Offline" }))
    );
    return;
  }

  // Network-first with cache fallback for app shell and dataset.
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((cached) => {
          if (cached) return cached;
          if (request.mode === "navigate") return caches.match("./index.html");
          return new Response("Offline", { status: 503, statusText: "Offline" });
        })
      )
  );
});
