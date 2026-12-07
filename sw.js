/* Cook Better Co. service worker.
   Makes the site installable and lets the app open without a connection.
   - Pages: network first, fall back to the last copy we saw.
   - /assets: show the cached copy right away and refresh it in the background.
   - /api and other sites: never cached, so accounts, recipes and the Kroger cart are always live. */
var VERSION = "cb-app-20261207-1";
var SHELL = [
  "/",
  "/manifest.webmanifest",
  "/assets/main-logo.png",
  "/assets/app/icon-192.png",
  "/assets/app.css?v=20261207-1",
  "/assets/app.js?v=20261207-1"
];

self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf("/api/") === 0 || url.pathname === "/api") return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res.ok && url.pathname === "/") { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put("/", copy); }); }
        return res;
      }).catch(function () { return caches.match("/"); })
    );
    return;
  }

  if (url.pathname.indexOf("/assets/") === 0 || url.pathname === "/manifest.webmanifest") {
    event.respondWith(
      caches.open(VERSION).then(function (c) {
        return c.match(req).then(function (hit) {
          var fresh = fetch(req).then(function (res) { if (res.ok) c.put(req, res.clone()); return res; }).catch(function () { return hit; });
          return hit || fresh;
        });
      })
    );
  }
});
