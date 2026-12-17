
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();

    await Promise.all(
      keys
        .filter(key => key.startsWith("galatico-app-"))
        .map(key => caches.delete(key))
    );

    await clients.claim();

    console.log("[SW] Activated. Application caching removed.");
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;

  if (request.method !== "GET") return;

  const url = new URL(request.url);

  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request, {
          cache: "no-store",
          redirect: "follow"
        });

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

  event.respondWith(
    fetch(request, {
      cache: "no-store"
    })
  );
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
