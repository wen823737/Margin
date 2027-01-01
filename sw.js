/* 页边 · Margin — Service Worker：应用外壳离线缓存（同源静态资源；/api/ 与跨域请求直接放行） */
'use strict';

var VERSION = 'margin-shell-v8';
var AUDIO_CACHE = 'margin-audio-v1';
var SHELL = [
  'index.html',
  'styles.css',
  'styles-app.css',
  'data-core.js',
  'data-videos-1.js',
  'data-videos-2.js',
  'data-videos-3.js',
  'data-articles-1.js',
  'data-articles-2.js',
  'data-articles-3.js',
  'data-news-1.js',
  'data-news-2.js',
  'data-listening-1.js',
  'data-listening-2.js',
  'data-listening-mid.js',
  'data-listening-3.js',
  'data-live.js',
  'core.js',
  'ocr.js',
  'sync.js',
  'pwa.js',
  'coach.js',
  'coach-ui.js',
  'views-media.js',
  'views-reader.js',
  'views-listen.js',
  'views-notebook.js',
  'boot.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'assets/margin.ico'
];

function abs(path) {
  return new URL(path, self.registration.scope).href;
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(VERSION).then(function (cache) {
      return Promise.all(SHELL.map(function (p) {
        var url = abs(p);
        return fetch(new Request(url, { cache: 'reload' })).then(function (res) {
          if (res && res.ok) return cache.put(url, res);
        }).catch(function () { /* 单个资源失败不阻塞安装 */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k !== VERSION && k.indexOf('margin-shell-') === 0) return caches.delete(k);
        return null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  if (/\/api\//.test(url.pathname) || /\/live-cache\.json$/.test(url.pathname)) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(VERSION).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match(req).then(function (hit) {
          return hit || caches.match(abs('index.html'));
        });
      })
    );
    return;
  }

  /* 听力音频：单独放一个不会被版本升级清掉的缓存；首次联网播放时整段缓存，之后离线可听 */
  if (/\/audio\/[^/]+\.mp3$/.test(url.pathname)) {
    event.respondWith(
      caches.open(AUDIO_CACHE).then(function (cache) {
        return cache.match(req).then(function (hit) {
          if (hit) return hit;
          return fetch(req).then(function (res) {
            if (res && res.ok && res.status === 200) {
              var copy = res.clone();
              cache.put(req, copy);
            }
            return res;
          });
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(function (cached) {
      if (cached) return cached;
      return fetch(req).then(function (res) {
        if (res && res.ok && res.type === 'basic') {
          var copy = res.clone();
          caches.open(VERSION).then(function (c) { c.put(req, copy); });
        }
        return res;
      });
    })
  );
});
