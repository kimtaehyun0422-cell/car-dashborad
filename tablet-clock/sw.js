/* 인천 효성동 대시보드 서비스 워커 — 같은 출처의 앱 파일만 캐시 (stale-while-revalidate) */
var CACHE = 'ttd-v10';
var ASSETS = [
  './',
  './index.html',
  './app.js',
  './manifest.json',
  './GmarketSansMedium.woff',
  './GmarketSansBold.woff',
  './icon.svg',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      // HTTP 캐시를 건너뛰고 네트워크에서 최신 파일을 받아 새 버전을 보장
      return c.addAll(ASSETS.map(function (u) { return new Request(u, { cache: 'reload' }); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
      .then(function () {
        // 이미 열려 있는 대시보드 창도 새 버전으로 새로고침
        // (구버전 캐시의 app.js에는 controllerchange 핸들러가 없어서 여기서도 갱신해 준다)
        // activate 완료를 막지 않도록 navigate 결과는 기다리지 않는다
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
          setTimeout(function () {
            list.forEach(function (c) { c.navigate(c.url).catch(function () {}); });
          }, 150);
        }).catch(function () {});
      })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 외부 API(날씨 등)는 네트워크로 직접
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (cached) {
      var network = fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () { return cached; });
      return cached || network;
    })
  );
});
