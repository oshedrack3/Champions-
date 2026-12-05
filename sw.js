
const CACHE_VERSION = "galatico-app-v1.2";
const APP_SHELL = [
  "/index.html",
  "/manifest.json",
  "/styles.css",
  "/UI.css",
  "/league.css",
  "/storage.js",
  "/league.js",
  "/helper.js",
  "/knockout.js",
  "/test.js",
  "/api.js",
  "/auth.js",
  "/galaticoLogo1.png",
  "/icon-192.png",
  "/icon-512.png",
  "/apple-touch-icon.png"
];


self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);

    await cache.addAll(APP_SHELL);

    console.log("[SW] New application version cached.");

    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();

    await Promise.all(
      keys
        .filter(key =>
          key.startsWith("galatico-app-") &&
          key !== CACHE_VERSION
        )
        .map(key => caches.delete(key))
    );

    await clients.claim();

    console.log("[SW] New application version activated.");
  })());
});


self.addEventListener("fetch", (event) => {
  const request = event.request;

  if (request.method !== "GET") return;

  const url = new URL(request.url);

  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_VERSION);
      const cached = await cache.match("/index.html");

      if (cached && cached.status === 200) {
        const headers = new Headers(cached.headers);
        headers.delete("location");

        return new Response(cached.body, {
          status: 200,
          statusText: "OK",
          headers
        });
      }

      try {
        const response = await fetch(request);

        if (!response.ok) return response;

        const headers = new Headers(response.headers);
        headers.delete("location");

        return new Response(response.body, {
          status: 200,
          statusText: "OK",
          headers
        });

      } catch (error) {
        return new Response("Galatico is currently offline.", {
          status: 503,
          headers: {
            "Content-Type": "text/plain"
          }
        });
      }
    })());

    return;
  }

  const cachedAssets = APP_SHELL.map(path =>
    new URL(path, self.location.origin).pathname
  );

  if (!cachedAssets.includes(url.pathname)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_VERSION);
    const cached = await cache.match(request);

    if (cached) return cached;

    try {
      const response = await fetch(request);

      if (response.ok && !response.redirected) {
        await cache.put(request, response.clone());
      }

      return response;

    } catch (error) {
      console.error("[SW] Asset unavailable:", url.pathname);
      throw error;
    }
  })());
});


self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    try {
      console.log("[Push] Event received.");

      let data = {};

      if (event.data) {
        const text = event.data.text();

        try {
          data = JSON.parse(text);
        } catch (error) {
          console.error("[Push] JSON parsing failed:", error.message);
          data = {
            title: "New Notification",
            body: text
          };
        }
      }

      const options = {
        body: data.body || "",
        icon: data.icon || "/icon.png",
        badge: data.badge || "/badge.png",
        data: {
          url: data.url || "/"
        }
      };

      await self.registration.showNotification(
        data.title || "Notification",
        options
      );

      console.log("[Push] Notification displayed successfully.");
    } catch (error) {
      console.error("[Push] FAILED:", {
        name: error.name,
        message: error.message,
        stack: error.stack
      });

      throw error;
    }
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  event.waitUntil((async () => {
    try {
      const url = new URL(
        event.notification.data?.url || "/",
        self.location.origin
      );

      if (url.origin !== self.location.origin) {
        throw new Error("Notification URL must belong to this website.");
      }

      console.log("[Push] Notification clicked:", url.href);

      await clients.openWindow(url.href);
    } catch (error) {
      console.error("[Push] Click failed:", {
        name: error.name,
        message: error.message
      });

      throw error;
    }
  })());
});
