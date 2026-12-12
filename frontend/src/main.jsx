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