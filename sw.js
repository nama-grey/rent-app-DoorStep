/* =====================================================================
   sw.js - SERVICE WORKER (makes the app installable and fast offline)
   =====================================================================
   A service worker is a script the browser keeps running in the
   background. It sits between the app and the internet:
     - App files (HTML, CSS, JS, icons): served from the phone's cache
       first = instant loading even on 2G, and works offline.
     - Supabase data: always fetched fresh from the internet (we never
       cache landlord data here, so nobody sees stale balances).

   ⚠️ COMMON MISTAKE: after you change any file, the phone may keep
   showing the OLD version from the cache. Fix: change CACHE_VERSION
   below (e.g. v1 -> v2). The new service worker then deletes the old
   cache. While developing, tick "Update on reload" in
   Chrome DevTools > Application > Service Workers.
   ===================================================================== */

const CACHE_VERSION = "rentapp-v3";   // v3: "Rent to Zambia" rent-book design

// Every file the app needs to open without internet
const APP_FILES = [
  "./", "index.html", "login.html", "add-property.html", "add-tenant.html", "units.html",
  "record-payment.html", "receipt.html", "payments.html", "tenants.html", "tenant.html",
  "leases.html", "announcement.html", "reports.html", "repairs.html", "add-repair.html", "more.html",
  "css/style.css",
  "js/config.js", "js/ledger.js", "js/db.js", "js/common.js",
  "js/pages/login.js", "js/pages/home.js", "js/pages/add-property.js", "js/pages/add-tenant.js",
  "js/pages/units.js", "js/pages/record-payment.js", "js/pages/receipt.js", "js/pages/payments.js",
  "js/pages/tenants.js", "js/pages/tenant.js", "js/pages/leases.js", "js/pages/announcement.js",
  "js/pages/reports.js", "js/pages/repairs.js", "js/pages/add-repair.js", "js/pages/more.js",
  "manifest.json", "icons/icon-192.png", "icons/icon-512.png",
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2",
];

// 1) INSTALL: download and store all app files
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_VERSION).then((cache) => cache.addAll(APP_FILES)));
  self.skipWaiting();   // use the new version straight away
});

// 2) ACTIVATE: delete caches from older versions
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

// 3) FETCH: decide where each request is answered from
self.addEventListener("fetch", (event) => {
  const request = event.request;
  // Only cache simple downloads (GET). Saving data (POST etc.) always goes online.
  if (request.method !== "GET") return;
  // Supabase API/login/photos: never cache, always go to the internet
  if (request.url.includes(".supabase.co")) return;

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      // "Stale-while-revalidate": answer from the cache now, and quietly
      // fetch a fresh copy for next time (when there is internet).
      const fresh = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            // Store "receipt.html?id=123" simply as "receipt.html" (one copy per page)
            caches.open(CACHE_VERSION).then((cache) => cache.put(request.url.split("?")[0], copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || fresh;
    })
  );
});
