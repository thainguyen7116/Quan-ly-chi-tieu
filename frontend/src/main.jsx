/**
 * ĐIỂM KHỞI CHẠY FRONTEND (React Entry Point)
 * Gắn toàn bộ cây component `<App />` vào thẻ `#root` trong `index.html`.
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Nạp stylesheet toàn cục (Tailwind CSS + cấu hình biến giao diện Light/Dark)
import './index.css'
import App from './App.jsx'

// Tạo React root tại phần tử DOM `#root` và bọc `<App />` trong `StrictMode`
// để phát hiện sớm side-effect hoặc API lỗi thời trong quá trình phát triển
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
)

// Chặn thao tác chụm tay thu phóng (pinch-to-zoom) trên iOS Safari / PWA để ứng dụng mượt và chắc tay như app gốc
if (typeof window !== 'undefined') {
  const preventGestureZoom = (e) => e.preventDefault()
  document.addEventListener('gesturestart', preventGestureZoom, { passive: false })
  document.addEventListener('gesturechange', preventGestureZoom, { passive: false })
  document.addEventListener('gestureend', preventGestureZoom, { passive: false })
}

// Đăng ký Service Worker ở bản production để hỗ trợ cài đặt ứng dụng PWA (standalone) trên điện thoại & máy tính
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}