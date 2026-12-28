const CACHE_NAME = 'realestate-app-v5';

const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './icon.png',
  './libs/bootstrap.rtl.min.css',
  './libs/bootstrap-icons.min.css',
  './libs/bootstrap.bundle.min.js',
  './libs/fonts/bootstrap-icons.woff',
  './libs/fonts/bootstrap-icons.woff2',
  './css/theme.css',
  './libs/sql-wasm.js',
  './libs/sql-wasm.wasm',
  './js/logic.js',
  './js/db.js',
  './js/ui.js',
  './js/app.js'
];



// تثبيت Service Worker وتخزين جميع ملفات التطبيق محلياً
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE))
  );
  self.skipWaiting();
});

// تفعيل النسخة الجديدة وحذف النسخ القديمة من الكاش عند التحديث
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// جلب الملفات من الكاش أولاً لضمان العمل السريع دون إنترنت
self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});