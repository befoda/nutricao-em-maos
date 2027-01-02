const CACHE = "nutrios-v106";
const VERSION = "nutrios-v106";
const ASSETS = [
  "./",
  "./index.html",
  "./css/styles.css?v=" + VERSION,
  "./css/dash.css?v=" + VERSION,
  "./js/config.js?v=" + VERSION,
  "./js/data.js?v=" + VERSION,
  "./js/suplementos.js?v=" + VERSION,
  "./js/cloud.js?v=" + VERSION,
  "./js/exercicios-movekit.js?v=" + VERSION,
  "./js/treino-simples.js?v=" + VERSION,
  "./js/app.js?v=" + VERSION,
  "./js/motion.js?v=" + VERSION,
  "./js/dash.js?v=" + VERSION,
  "./manifest.webmanifest?v=" + VERSION,
  "./icons/nutrios-icon-v105.svg?v=" + VERSION,
  "./icons/nutrios-icon-192-v105.png?v=" + VERSION,
  "./icons/nutrios-icon-512-v105.png?v=" + VERSION,
  "./assets/albert-sans-latin.woff2",
  "./assets/albert-sans-latin-ext.woff2",
  "./assets/scene-desktop.jpg",
  "./assets/scene-mobile.jpg",
  "./assets/sky-light.webp"
];

self.addEventListener("message", function (event) {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("install", function (event) {
  // v93: não deixar imagem/fonte lenta segurar a versão nova no "waiting".
  // skipWaiting já; precache com teto de tempo e sempre furando HTTP cache.
  var precache = caches.open(CACHE).then(function (cache) {
    return Promise.allSettled(ASSETS.map(function (a) {
      return cache.add(new Request(a, { cache: "reload" }));
    }));
  });
  var teto = new Promise(function (resolve) { setTimeout(resolve, 2500); });
  event.waitUntil(Promise.race([precache, teto]).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (event) {
  // claim em paralelo com a limpeza: a página aberta passa a ser controlada
  // pela versão nova na hora (controllerchange), sem esperar apagar cache.
  event.waitUntil(Promise.all([
    self.clients.claim(),
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (key) { return key !== CACHE && key.indexOf("nutrios-") === 0; })
        .map(function (key) { return caches.delete(key); }));
    })
  ]).then(function () {
    return self.clients.matchAll({ type: "window", includeUncontrolled: true });
  }).then(function (clients) {
    clients.forEach(function (client) {
      client.postMessage({ type: "NUTRIOS_SW_ACTIVATED", version: VERSION });
    });
  }));
});

function isCodeRequest(request, url) {
  return request.mode === "navigate" ||
    ["document", "script", "style", "worker", "manifest"].indexOf(request.destination) >= 0 ||
    /\.(?:html|js|css|webmanifest)$/.test(url.pathname);
}

self.addEventListener("fetch", function (event) { if (event.request.method !== 'GET') return; { const u = new URL(event.request.url); if (u.origin !== self.location.origin) return; if ([...u.searchParams.keys()].some((k) => /token|code|invite|password|apikey/i.test(k))) return; if (event.request.headers.has('authorization') || event.request.headers.has('apikey')) return; }
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  if (isCodeRequest(event.request, url)) {
    // Código nunca fica preso numa versão antiga quando há rede.
    event.respondWith(
      fetch(event.request, { cache: "no-store" }).then(function (response) {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then(function (cache) { cache.put(event.request, copy); });
        }
        return response;
      }).catch(function () {
        return caches.match(event.request, { ignoreSearch: true })
          .then(function (hit) { return hit || caches.match("./index.html"); });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then(function (hit) {
      return hit || fetch(event.request).then(function (response) {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then(function (cache) { cache.put(event.request, copy); });
        }
        return response;
      });
    })
  );
});
