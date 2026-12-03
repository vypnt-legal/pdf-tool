/* Lưu app trên máy để dùng được khi không có mạng (service worker).
   - Lần đầu mở: lưu toàn bộ file của app (danh sách FILES).
   - Bộ nhận dạng chữ (vendor/tesseract, ~12 MB) chỉ lưu khi dùng OCR lần đầu.
   - Mỗi lần phát hành bản mới, VERSION đổi → trình duyệt tải bản mới ở nền, app hiện nút "Cập nhật".
   VERSION và FILES được cập nhật bằng tools/update-sw.ps1, không sửa tay. */
'use strict';

const VERSION = '2026-12-03-1721';
const APP_CACHE = 'tlg-app-' + VERSION;
const OCR_CACHE = 'tlg-ocr-v1';

// FILES-START
const FILES = [
  './',
  'css/fonts.css',
  'css/style.css',
  'favicon.svg',
  'fonts/be-vietnam-pro-400-latin.woff2',
  'fonts/be-vietnam-pro-400-latin-ext.woff2',
  'fonts/be-vietnam-pro-400-vietnamese.woff2',
  'fonts/be-vietnam-pro-500-latin.woff2',
  'fonts/be-vietnam-pro-500-latin-ext.woff2',
  'fonts/be-vietnam-pro-500-vietnamese.woff2',
  'fonts/be-vietnam-pro-600-latin.woff2',
  'fonts/be-vietnam-pro-600-latin-ext.woff2',
  'fonts/be-vietnam-pro-600-vietnamese.woff2',
  'fonts/be-vietnam-pro-700-latin.woff2',
  'fonts/be-vietnam-pro-700-latin-ext.woff2',
  'fonts/be-vietnam-pro-700-vietnamese.woff2',
  'fonts/lora-500-latin.woff2',
  'fonts/lora-500-latin-ext.woff2',
  'fonts/lora-500-vietnamese.woff2',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'index.html',
  'js/app.js',
  'js/help.js',
  'js/icons.js',
  'js/lib/file-drop.js',
  'js/lib/image.js',
  'js/lib/image-list.js',
  'js/lib/ocr.js',
  'js/lib/page-grid.js',
  'js/lib/scan.js',
  'js/lib/scan-edit.js',
  'js/lib/util.js',
  'js/tools.js',
  'js/tools/anh-chup-pdf.js',
  'js/tools/anh-pdf.js',
  'js/tools/doi-kich-thuoc.js',
  'js/tools/ghep-anh.js',
  'js/tools/gop-pdf.js',
  'js/tools/tach-pdf.js',
  'js/tools/xu-ly-pdf.js',
  'manifest.webmanifest',
  'vendor/jszip.min.js',
  'vendor/pdfjs/pdf.min.js',
  'vendor/pdfjs/pdf.worker.min.js',
  'vendor/pdf-lib.min.js'
];
// FILES-END

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(APP_CACHE).then(function (c) {
    return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('tlg-app-') === 0 && k !== APP_CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('message', function (e) {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Mở trang: luôn dùng index.html đã lưu (cùng phiên bản với các file JS/CSS đã lưu)
  if (req.mode === 'navigate') {
    e.respondWith(caches.open(APP_CACHE).then(function (c) {
      return c.match('./').then(function (hit) { return hit || fetch(req); });
    }).catch(function () { return fetch(req); }));
    return;
  }

  // Bộ nhận dạng chữ: lưu lần đầu dùng
  if (url.pathname.indexOf('/vendor/tesseract/') !== -1) {
    e.respondWith(caches.open(OCR_CACHE).then(function (c) {
      return c.match(req, { ignoreSearch: true }).then(function (hit) {
        return hit || fetch(req).then(function (res) {
          if (res.ok) c.put(req, res.clone());
          return res;
        });
      });
    }));
    return;
  }

  e.respondWith(caches.match(req, { ignoreSearch: true }).then(function (hit) {
    return hit || fetch(req);
  }));
});
