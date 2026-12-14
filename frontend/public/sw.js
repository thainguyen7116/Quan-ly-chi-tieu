/**
 * ============================================================================
 * sw.js — Service Worker cho ứng dụng PWA "Sổ Chi Tiêu"
 * ============================================================================
 * Mục tiêu:
 *  - Giúp Chrome / Edge / Android / iOS nhận diện web đủ chuẩn PWA (chế độ standalone).
 *  - KHÔNG bao giờ cache API (`/api/*`) để số liệu tài chính luôn tươi mới.
 *  - Network-First cho trang HTML để mỗi lần push code mới lên Vercel người dùng mở App nhận bản mới ngay.
 *  - Cache-First cho file tĩnh đã gắn hash (`/assets/*`), icon và ảnh hướng dẫn (`/guide/*`) để mở trang cực nhanh.
 */

const CACHE_NAME = 'so-chi-tieu-pwa-v5'
const APP_SHELL = ['/', '/manifest.webmanifest', '/favicon.svg', '/apple-touch-icon.png', '/icons/icon-192.png']

// Bước 1: Khi cài Service Worker -> cache trước các tài nguyên tĩnh cơ bản và kích hoạt ngay
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
  )
  self.skipWaiting()
})

// Bước 2: Khi kích hoạt bản mới -> dọn sạch cache phiên bản cũ và tiếp quản các tab đang mở
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

// Bước 3: Xử lý fetch — bỏ qua request ngoài GET hoặc API; Network-First cho HTML; Cache-First cho static assets
self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  // Chỉ xử lý tài nguyên cùng origin (không đụng API backend trên Render)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return

  // Với điều hướng trang (HTML): luôn ưu tiên tải mới từ mạng, chỉ fallback cache khi mất mạng
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put('/', copy)).catch(() => {})
          return res
        })
        .catch(() => caches.match('/'))
    )
    return
  }

  // Với bundle JS/CSS gắn hash (`/assets/*`), icon và ảnh hướng dẫn (`/guide/*`): Cache-First để mở tức thì
  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/guide/')
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached
        return fetch(request).then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {})
          }
          return res
        })
      })
    )
    return
  }

  // Các file tĩnh khác: ưu tiên mạng, fallback cache nếu mất kết nối
  event.respondWith(fetch(request).catch(() => caches.match(request)))
})
