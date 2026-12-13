/**
 * CÂY ĐỊNH TUYẾN & PROVIDER GỐC CỦA ỨNG DỤNG
 * ------------------------------------------------------------
 * Cấu trúc bọc ngoài -> trong:
 *   AuthProvider (quản lý user & JWT)
 *     -> ThemeProvider (quản lý Chế độ sáng / tối, đồng bộ với user.theme)
 *       -> BrowserRouter (điều hướng SPA không tải lại trang)
 *         -> Routes:
 *            - Công khai: /login, /register, /forgot-password, /reset-password
 *            - Cần đăng nhập (<ProtectedRoute> + <AppLayout>):
 *                /, /transactions, /wallets, /budgets, /categories, /settings
 *            - Chỉ Admin (<AdminRoute>): /admin
 * Các trang đều dùng `lazy()` để chia nhỏ bundle và tải nhanh hơn.
 */
import { Suspense, lazy } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import ProtectedRoute from './components/ProtectedRoute'
import AdminRoute from './components/AdminRoute'
import AppLayout from './components/AppLayout'

// Tải lười (code-splitting) nhóm trang công khai (xác thực + hướng dẫn sử dụng)
const Login = lazy(() => import('./pages/Login'))
const Register = lazy(() => import('./pages/Register'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const Guide = lazy(() => import('./pages/Guide'))

// Tải lười nhóm trang nghiệp vụ chính (chỉ tải chunk khi người dùng điều hướng tới)
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Transactions = lazy(() => import('./pages/Transactions'))
const Wallets = lazy(() => import('./pages/Wallets'))
const Budgets = lazy(() => import('./pages/Budgets'))
const Categories = lazy(() => import('./pages/Categories'))
const Settings = lazy(() => import('./pages/Settings'))

// Tải lười trang quản trị dành riêng cho tài khoản Admin
const Admin = lazy(() => import('./pages/Admin'))

// Giao diện vòng xoay chờ hiển thị tạm trong lúc `Suspense` đang tải chunk của trang lazy
function PageFallback() {
  return (
    <div className="min-h-[45vh] flex items-center justify-center">
      {/* Vòng tròn loading tự đổi màu theo chế độ Sáng/Tối */}
      <div className="w-6 h-6 rounded-full border-2 border-stone-300 dark:border-[#2C423A] border-t-[#14181F] dark:border-t-[#5CC9A7] animate-spin" />
    </div>
  )
}

export default function App() {
  return (
    // Tầng 1: Cung cấp trạng thái người dùng & các hàm xác thực cho toàn app
    <AuthProvider>
      {/* Tầng 2: Quản lý Light/Dark mode (nằm trong AuthProvider để đọc được `user.theme`) */}
      <ThemeProvider>
        {/* Tầng 3: Kích hoạt định tuyến SPA bằng HTML5 History API */}
        <BrowserRouter>
          {/* Khung hiển thị thông báo nổi (toast) dùng chung trên đầu màn hình */}
          <Toaster
            position="top-center"
            toastOptions={{
              duration: 3000,
              style: {
                borderRadius: '12px',
                background: '#236350',
                color: '#FFFFFF',
                fontSize: '13px',
              },
            }}
          />

          {/* Bọc toàn bộ bảng định tuyến trong Suspense để xử lý trạng thái chờ của các trang lazy */}
          <Suspense fallback={<PageFallback />}>
            <Routes>
              {/* Nhóm route công khai: không yêu cầu đăng nhập */}
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/guide" element={<Guide />} />

              {/* Nhóm route bảo vệ: bắt buộc đã đăng nhập qua ProtectedRoute */}
              <Route element={<ProtectedRoute />}>
                {/* Bố cục chính gồm Sidebar/BottomNav dùng chung cho các trang bên trong */}
                <Route element={<AppLayout />}>
                  <Route path="/" element={<Dashboard />} />
                  <Route path="/transactions" element={<Transactions />} />
                  <Route path="/wallets" element={<Wallets />} />
                  <Route path="/budgets" element={<Budgets />} />
                  <Route path="/categories" element={<Categories />} />
                  <Route path="/settings" element={<Settings />} />

                  {/* Nhóm route quản trị: kiểm tra thêm quyền `role === 'admin'` qua AdminRoute */}
                  <Route element={<AdminRoute />}>
                    <Route path="/admin" element={<Admin />} />
                  </Route>
                </Route>
              </Route>

              {/* Mọi đường dẫn không khớp đều tự động chuyển hướng về trang Tổng quan */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </ThemeProvider>
    </AuthProvider>
  )
}
