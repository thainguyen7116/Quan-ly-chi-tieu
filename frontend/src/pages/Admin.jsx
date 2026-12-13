/**
 * ============================================================================
 * Admin.jsx — Bảng điều khiển Quản trị hệ thống (Route `/admin`, chỉ Admin)
 * ============================================================================
 * Được bảo vệ 2 lớp: `AdminRoute` (UI) và middleware `requireAdmin` (API).
 *
 * Cấu trúc chức năng:
 *  - 4 thẻ thống kê nhanh (`overview`): tổng user, đang hoạt động, bị khóa, tổng giao dịch.
 *  - Tab "Tài khoản": tìm kiếm (debounce 250ms), lọc theo vai trò/trạng thái, sắp xếp,
 *    phân trang và xuất danh sách ra file `.csv` (có BOM UTF-8 để Excel hiển thị đúng tiếng Việt).
 *  - Modal "Chi tiết tài khoản": xem thống kê cá nhân và thực hiện các thao tác quản trị:
 *    đổi vai trò (`user` <-> `admin`), khóa/mở khóa, buộc đăng xuất phiên cũ, đặt lại
 *    mật khẩu tạm (ngẫu nhiên hoặc tự nhập) và xóa vĩnh viễn (tự ẩn thao tác tự phá với chính mình).
 *  - Tab "Nhật ký": tra cứu 50 thao tác quản trị gần nhất (`admin_audit_logs`).
 */

import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import {
  Copy,
  Download,
  KeyRound,
  Lock,
  LogOut,
  Search,
  Shield,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { adminService } from '../services/adminService'
import { useDebounce } from '../hooks/useDebounce'
import UserAvatar from '../components/ui/UserAvatar'
import Modal from '../components/ui/Modal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import Skeleton from '../components/ui/Skeleton'
import AdminRankingsTab from '../components/admin/AdminRankingsTab'
import AdminFeedbacksTab from '../components/admin/AdminFeedbacksTab'
import AdminAnnouncementsTab from '../components/admin/AdminAnnouncementsTab'

// ============================================================================
// HÀM TIỆN ÍCH ĐỊNH DẠNG THỜI GIAN, METADATA NHẬT KÝ & XUẤT CSV
// ============================================================================

// Định dạng chuỗi thời gian SQLite/ISO thành "DD/MM/YYYY HH:mm" theo múi giờ người dùng (vi-VN)
function formatDateTime(raw) {
  if (!raw) return '—'
  // Chuỗi từ SQLite ("YYYY-MM-DD HH:mm:ss") không có ký tự 'T' và 'Z' -> chuẩn hóa về UTC ISO trước khi parse
  const normalized = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`
  const date = new Date(normalized)
  if (Number.isNaN(date.getTime())) return raw
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

// Định dạng chỉ lấy phần ngày "DD/MM/YYYY" (tránh lệch múi giờ khi chuỗi đầu vào đã là YYYY-MM-DD)
function formatDateOnly(raw) {
  if (!raw) return '—'
  // Nếu đúng mẫu ngày thuần YYYY-MM-DD thì đảo trực tiếp mà không qua Date()
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-')
    return `${d}/${m}/${y}`
  }
  const normalized = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`
  const date = new Date(normalized)
  if (Number.isNaN(date.getTime())) return raw
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
}

// Ánh xạ mã hành động quản trị (admin_audit_logs.action) sang nhãn tiếng Việt và màu badge
const ACTION_META = {
  change_role: { label: 'Phân quyền', cls: 'bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7]' },
  lock_user: { label: 'Khóa tài khoản', cls: 'bg-red-50 dark:bg-red-950/50 text-[#C93B3B] dark:text-[#F06A6A]' },
  unlock_user: { label: 'Mở khóa', cls: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300' },
  force_logout: { label: 'Đăng xuất phiên', cls: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300' },
  reset_password: { label: 'Đặt lại mật khẩu', cls: 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300' },
  delete_user: { label: 'Xóa tài khoản', cls: 'bg-red-50 dark:bg-red-950/50 text-[#C93B3B] dark:text-[#F06A6A]' },
  reply_feedback: { label: 'Phản hồi góp ý', cls: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300' },
  publish_announcement: { label: 'Đăng thông báo', cls: 'bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7]' },
  delete_announcement: { label: 'Xóa thông báo', cls: 'bg-red-50 dark:bg-red-950/50 text-[#C93B3B] dark:text-[#F06A6A]' },
}

// Xuất danh sách tài khoản hiện tại ra file CSV kèm tiền tố BOM (\uFEFF) để Excel đọc chuẩn UTF-8 tiếng Việt
function exportUsersCsv(users) {
  // 1) Dòng tiêu đề cột
  const headers = ['ID', 'Họ tên', 'Email', 'Vai trò', 'Trạng thái', 'Số ví', 'Số giao dịch', 'Ngày tạo', 'Đăng nhập cuối']
  // 2) Hàm bọc dấu ngoặc kép và escape dấu " thành "" đúng chuẩn RFC 4180
  const escape = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`
  // 3) Chuyển từng bản ghi user thành một mảng giá trị cột tương ứng
  const rows = users.map((u) => [
    u.id,
    u.full_name,
    u.email,
    u.role,
    u.status === 'locked' ? 'Đã khóa' : 'Hoạt động',
    u.wallet_count,
    u.transaction_count,
    formatDateTime(u.created_at),
    formatDateTime(u.last_login_at),
  ])
  // 4) Ghép thành chuỗi CSV có tiền tố UTF-8 BOM để Excel trên Windows không bị lỗi dấu tiếng Việt
  const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(escape).join(',')).join('\n')
  // 5) Tạo Blob + thẻ <a> ẩn để kích hoạt tải file xuống và thu hồi Object URL ngay sau đó
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `danh-sach-tai-khoan-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

export default function Admin() {
  // ==========================================================================
  // CONTEXT & STATE QUẢN TRỊ
  // ==========================================================================

  // Lấy thông tin quản trị viên hiện tại để đánh dấu "Bạn" và ẩn các hành động tự khóa/tự xóa
  const { user: currentUser } = useAuth()

  // Tab đang xem ('users' | 'rankings' | 'feedbacks' | 'announcements' | 'logs')
  const [activeTab, setActiveTab] = useState('users')
  const [overview, setOverview] = useState(null)
  const [users, setUsers] = useState([])
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 })
  const [logs, setLogs] = useState([])

  // Dữ liệu cho 3 tab mới: Xếp hạng (Rank), Góp ý & Đánh giá sao, Thông báo cập nhật
  const [rankings, setRankings] = useState([])
  const [loadingRankings, setLoadingRankings] = useState(false)
  const [feedbackData, setFeedbackData] = useState(null)
  const [loadingFeedbacks, setLoadingFeedbacks] = useState(false)
  const [fbStatusFilter, setFbStatusFilter] = useState('')
  const [fbRatingFilter, setFbRatingFilter] = useState('')
  const [announcementData, setAnnouncementData] = useState(null)
  const [loadingAnnouncements, setLoadingAnnouncements] = useState(false)

  // Nhóm state tìm kiếm (debounce 250ms), lọc vai trò/trạng thái, sắp xếp và phân trang
  const [searchInput, setSearchInput] = useState('')
  const debouncedSearch = useDebounce(searchInput, 250)
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [sortBy, setSortBy] = useState('newest')
  const [page, setPage] = useState(1)

  // Cờ loading riêng cho bảng tài khoản và tab nhật ký
  const [loadingUsers, setLoadingUsers] = useState(true)
  const [loadingLogs, setLoadingLogs] = useState(false)

  // Modal chi tiết & thao tác user (busyAction khóa tất cả nút khi đang gọi API quản trị)
  const [selectedUserId, setSelectedUserId] = useState(null)
  const [detailData, setDetailData] = useState(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [busyAction, setBusyAction] = useState(false)

  // Khu vực đặt lại mật khẩu tạm ngay bên trong modal chi tiết
  const [showResetBox, setShowResetBox] = useState(false)
  const [customPassword, setCustomPassword] = useState('')
  const [generatedPassword, setGeneratedPassword] = useState('')

  // Tài khoản đang chờ xác nhận xóa vĩnh viễn qua ConfirmDialog
  const [deletingUser, setDeletingUser] = useState(null)

  // ==========================================================================
  // HÀM TẢI DỮ LIỆU & EFFECT ĐỒNG BỘ
  // ==========================================================================

  // Tải 4 chỉ số thống kê tổng quan hệ thống
  const loadOverview = useCallback(() => {
    adminService
      .getOverview()
      .then(setOverview)
      .catch(() => {})
  }, [])

  // Tải danh sách tài khoản theo bộ lọc, sắp xếp và số trang hiện tại (15 bản ghi/trang)
  const loadUsers = useCallback(
    (targetPage = page) => {
      setLoadingUsers(true)
      adminService
        .getUsers({
          search: debouncedSearch || undefined,
          role: roleFilter || undefined,
          status: statusFilter || undefined,
          sort: sortBy,
          page: targetPage,
          limit: 15,
        })
        .then((res) => {
          setUsers(res.users)
          setPagination(res.pagination)
        })
        .catch(() => toast.error('Không tải được danh sách tài khoản'))
        .finally(() => setLoadingUsers(false))
    },
    [debouncedSearch, roleFilter, statusFilter, sortBy, page]
  )

  // Tải 50 bản ghi nhật ký thao tác quản trị gần nhất
  const loadLogs = useCallback(() => {
    setLoadingLogs(true)
    adminService
      .getAuditLogs(50)
      .then(setLogs)
      .catch(() => toast.error('Không tải được nhật ký'))
      .finally(() => setLoadingLogs(false))
  }, [])

  // Tải bảng xếp hạng mức độ sử dụng của người dùng
  const loadRankings = useCallback(() => {
    setLoadingRankings(true)
    adminService
      .getRankings()
      .then(setRankings)
      .catch(() => toast.error('Không tải được bảng xếp hạng'))
      .finally(() => setLoadingRankings(false))
  }, [])

  // Tải danh sách góp ý & thống kê đánh giá sao theo bộ lọc
  const loadFeedbacks = useCallback(() => {
    setLoadingFeedbacks(true)
    adminService
      .getFeedbacks({
        status: fbStatusFilter || undefined,
        rating: fbRatingFilter || undefined,
      })
      .then(setFeedbackData)
      .catch(() => toast.error('Không tải được danh sách góp ý'))
      .finally(() => setLoadingFeedbacks(false))
  }, [fbStatusFilter, fbRatingFilter])

  // Tải danh sách thông báo cập nhật đã đăng
  const loadAnnouncements = useCallback(() => {
    setLoadingAnnouncements(true)
    adminService
      .getAnnouncements()
      .then(setAnnouncementData)
      .catch(() => toast.error('Không tải được danh sách thông báo'))
      .finally(() => setLoadingAnnouncements(false))
  }, [])

  // Tải thông tin chi tiết + thống kê + lịch sử tác động của 1 tài khoản cụ thể
  const loadDetail = useCallback((id) => {
    setLoadingDetail(true)
    adminService
      .getUserDetail(id)
      .then(setDetailData)
      .catch(() => {
        toast.error('Không tải được thông tin tài khoản')
        setSelectedUserId(null)
      })
      .finally(() => setLoadingDetail(false))
  }, [])

  // Tải số liệu tổng quan ngay khi vào trang quản trị
  useEffect(() => {
    loadOverview()
  }, [loadOverview])

  // Tải lại bảng tài khoản mỗi khi điều kiện lọc/sắp xếp hoặc trang thay đổi
  useEffect(() => {
    loadUsers(page)
  }, [loadUsers, page])

  // Chỉ gọi API theo đúng tab người dùng đang mở để tránh tải dư thừa
  useEffect(() => {
    if (activeTab === 'logs') loadLogs()
    else if (activeTab === 'rankings') loadRankings()
    else if (activeTab === 'feedbacks') loadFeedbacks()
    else if (activeTab === 'announcements') loadAnnouncements()
  }, [activeTab, loadLogs, loadRankings, loadFeedbacks, loadAnnouncements])

  // ==========================================================================
  // HÀM XỬ LÝ MODAL & CÁC THAO TÁC QUẢN TRỊ
  // ==========================================================================

  // Mở modal chi tiết cho một user và đặt lại trạng thái khung đổi mật khẩu
  const openUserDetail = (userId) => {
    setSelectedUserId(userId)
    setShowResetBox(false)
    setCustomPassword('')
    setGeneratedPassword('')
    loadDetail(userId)
  }

  // Đóng modal chi tiết và dọn sạch toàn bộ dữ liệu tạm của user trước đó
  const closeUserDetail = () => {
    setSelectedUserId(null)
    setDetailData(null)
    setShowResetBox(false)
    setCustomPassword('')
    setGeneratedPassword('')
  }

  // Sau mỗi thao tác quản trị (khóa, đổi quyền, reset mật khẩu, xóa...), đồng bộ lại
  // thẻ tổng quan, bảng user, nhật ký (nếu đang mở) và chi tiết user (nếu modal vẫn mở)
  const refreshAll = (reopenId) => {
    loadOverview()
    loadUsers(page)
    if (activeTab === 'logs') loadLogs()
    if (reopenId) loadDetail(reopenId)
  }

  // Chuyển đổi trạng thái hoạt động <-> bị khóa của một tài khoản
  const handleToggleStatus = async (targetUser) => {
    const nextStatus = targetUser.status === 'locked' ? 'active' : 'locked'
    setBusyAction(true)
    try {
      const res = await adminService.updateStatus(targetUser.id, nextStatus)
      toast.success(res.message)
      // Nếu modal chi tiết đang mở đúng user này thì tải lại cả chi tiết
      refreshAll(selectedUserId === targetUser.id ? targetUser.id : null)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Thao tác thất bại')
    } finally {
      setBusyAction(false)
    }
  }

  // Nâng hoặc hạ vai trò giữa 'user' và 'admin'
  const handleChangeRole = async (targetUser, nextRole) => {
    if (targetUser.role === nextRole) return
    setBusyAction(true)
    try {
      const res = await adminService.updateRole(targetUser.id, nextRole)
      toast.success(res.message)
      refreshAll(selectedUserId === targetUser.id ? targetUser.id : null)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không đổi được vai trò')
    } finally {
      setBusyAction(false)
    }
  }

  // Buộc đăng xuất toàn bộ thiết bị đang đăng nhập của tài khoản mục tiêu
  const handleForceLogout = async (targetUser) => {
    setBusyAction(true)
    try {
      const res = await adminService.forceLogout(targetUser.id)
      toast.success(res.message)
      refreshAll(selectedUserId === targetUser.id ? targetUser.id : null)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Thao tác thất bại')
    } finally {
      setBusyAction(false)
    }
  }

  // Đặt lại mật khẩu: dùng mật khẩu admin tự nhập hoặc để trống để backend sinh ngẫu nhiên
  const handleResetPassword = async (e) => {
    e.preventDefault()
    if (!detailData?.user) return
    // Nếu có nhập mật khẩu tùy chỉnh thì kiểm tra tối thiểu 6 ký tự
    if (customPassword && customPassword.length < 6) {
      return toast.error('Mật khẩu phải có ít nhất 6 ký tự')
    }
    setBusyAction(true)
    try {
      const payload = customPassword.trim() ? { new_password: customPassword.trim() } : {}
      const res = await adminService.resetPassword(detailData.user.id, payload)
      // Hiển thị mật khẩu tạm vừa tạo để admin sao chép gửi lại cho người dùng
      setGeneratedPassword(res.data?.temporary_password || '')
      setCustomPassword('')
      toast.success('Đã đặt lại mật khẩu')
      refreshAll(detailData.user.id)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Đặt lại mật khẩu thất bại')
    } finally {
      setBusyAction(false)
    }
  }

  // Sao chép mật khẩu tạm vừa cấp vào clipboard trình duyệt
  const handleCopyPassword = async () => {
    if (!generatedPassword) return
    try {
      await navigator.clipboard.writeText(generatedPassword)
      toast.success('Đã sao chép mật khẩu')
    } catch {
      toast.error('Không sao chép được')
    }
  }

  // Xác nhận xóa vĩnh viễn tài khoản người dùng cùng toàn bộ dữ liệu liên quan
  const handleConfirmDelete = async () => {
    if (!deletingUser) return
    setBusyAction(true)
    try {
      const res = await adminService.deleteUser(deletingUser.id)
      toast.success(res.message)
      const wasSelected = selectedUserId === deletingUser.id
      setDeletingUser(null)
      // Nếu đang mở modal chi tiết của chính user vừa xóa thì đóng modal lại
      if (wasSelected) closeUserDetail()
      refreshAll(null)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể xóa tài khoản')
    } finally {
      setBusyAction(false)
    }
  }

  // ==========================================================================
  // DỮ LIỆU TÍNH TOÁN CHO MODAL CHI TIẾT
  // ==========================================================================

  const detailUser = detailData?.user
  // Cờ nhận biết modal đang xem chính tài khoản admin đang đăng nhập (để ẩn các nút tự thao tác nguy hiểm)
  const isSelfDetail = detailUser?.id === currentUser?.id

  // ==========================================================================
  // GIAO DIỆN JSX
  // ==========================================================================

  return (
    <div className="space-y-6">
      {/* Header + Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="text-2xl font-bold text-[#1F2E29] dark:text-[#E7F0EC]">Quản trị</h2>
          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7]">
            Admin
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center gap-0.5 p-1 rounded-xl bg-[#EAEFEC] dark:bg-[#141E1B] border border-[#DCE7E2] dark:border-[#253630]">
            {[
              { id: 'users', label: 'Tài khoản' },
              { id: 'rankings', label: 'Xếp hạng' },
              { id: 'feedbacks', label: 'Góp ý', badge: overview?.unreadFeedbacks || 0 },
              { id: 'announcements', label: 'Thông báo' },
              { id: 'logs', label: 'Nhật ký' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  activeTab === t.id
                    ? 'bg-white dark:bg-[#21352E] text-[#1F2E29] dark:text-[#E7F0EC] shadow-xs'
                    : 'text-[#5E746C] dark:text-[#8CA49A] hover:text-[#1F2E29] dark:hover:text-[#E7F0EC]'
                }`}
              >
                {t.label}
                {t.badge > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#D93838] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {t.badge > 9 ? '9+' : t.badge}
                  </span>
                )}
              </button>
            ))}
          </div>

          {activeTab === 'users' && users.length > 0 && (
            <button
              type="button"
              onClick={() => exportUsersCsv(users)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#DCE7E2] dark:border-[#253630] bg-white dark:bg-[#141E1B] hover:bg-[#F4F9F6] dark:hover:bg-[#1B2823] text-xs font-semibold text-[#1F2E29] dark:text-[#E7F0EC] transition"
            >
              <Download className="w-3.5 h-3.5" />
              Xuất CSV
            </button>
          )}
        </div>
      </div>

      {/* 4 Thẻ thống kê nhanh */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="ledger-card p-4 rounded-2xl">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B8279] dark:text-[#93ABA1]">
            <span>Tổng tài khoản</span>
            <Users className="w-4 h-4 text-[#2D7A63] dark:text-[#5CC9A7]" />
          </div>
          <p className="text-2xl font-bold text-[#1F2E29] dark:text-[#E7F0EC] mt-2 tabular-nums">
            {overview?.totalUsers ?? '—'}
          </p>
          <p className="text-[11px] text-[#2D7A63] dark:text-[#5CC9A7] font-semibold mt-1">
            +{overview?.newUsers7d ?? 0} trong 7 ngày
          </p>
        </div>

        <div className="ledger-card p-4 rounded-2xl">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B8279] dark:text-[#93ABA1]">
            <span>Đang hoạt động</span>
            <Shield className="w-4 h-4 text-[#2D7A63] dark:text-[#5CC9A7]" />
          </div>
          <p className="text-2xl font-bold text-[#1F2E29] dark:text-[#E7F0EC] mt-2 tabular-nums">
            {overview?.activeUsers ?? '—'}
          </p>
          <p className="text-[11px] text-[#6B8279] dark:text-[#93ABA1] mt-1">
            {overview?.adminUsers ?? 0} quản trị viên
          </p>
        </div>

        <div className="ledger-card p-4 rounded-2xl">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B8279] dark:text-[#93ABA1]">
            <span>Đang bị khóa</span>
            <Lock className="w-4 h-4 text-[#C93B3B] dark:text-[#F06A6A]" />
          </div>
          <p className="text-2xl font-bold text-[#1F2E29] dark:text-[#E7F0EC] mt-2 tabular-nums">
            {overview?.lockedUsers ?? '—'}
          </p>
          <p className="text-[11px] text-[#6B8279] dark:text-[#93ABA1] mt-1">
            {overview?.activeLast7d ?? 0} đăng nhập tuần qua
          </p>
        </div>

        <div className="ledger-card p-4 rounded-2xl">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6B8279] dark:text-[#93ABA1]">
            <span>Tổng giao dịch</span>
          </div>
          <p className="text-2xl font-bold text-[#1F2E29] dark:text-[#E7F0EC] mt-2 tabular-nums">
            {overview?.totalTransactions ?? '—'}
          </p>
          <p className="text-[11px] text-[#6B8279] dark:text-[#93ABA1] mt-1 tabular-nums">
            {overview?.totalWallets ?? 0} ví · {overview?.totalBudgets ?? 0} ngân sách
          </p>
        </div>
      </div>

      {/* Nội dung chính theo tab đang chọn: Tab Tài khoản vs Tab Nhật ký */}
      {activeTab === 'users' ? (
        <>
          {/* Thanh tìm kiếm theo tên/email + 3 dropdown lọc Vai trò, Trạng thái, Sắp xếp */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#6B8279] dark:text-[#8CA49A] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value)
                  setPage(1)
                }}
                placeholder="Tìm theo tên hoặc email..."
                className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-white dark:bg-[#141E1B] border border-[#DCE7E2] dark:border-[#253630] text-sm text-[#1F2E29] dark:text-[#E7F0EC] placeholder:text-[#7E968C] focus:outline-none focus:border-[#2D7A63]"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('')
                    setPage(1)
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B8279] hover:text-[#1F2E29] dark:hover:text-[#E7F0EC]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 sm:flex gap-2">
              <select
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value)
                  setPage(1)
                }}
                className="px-3 py-2.5 rounded-xl bg-white dark:bg-[#141E1B] border border-[#DCE7E2] dark:border-[#253630] text-xs font-semibold text-[#1F2E29] dark:text-[#E7F0EC] focus:outline-none focus:border-[#2D7A63]"
              >
                <option value="">Tất cả vai trò</option>
                <option value="admin">Admin</option>
                <option value="user">User</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value)
                  setPage(1)
                }}
                className="px-3 py-2.5 rounded-xl bg-white dark:bg-[#141E1B] border border-[#DCE7E2] dark:border-[#253630] text-xs font-semibold text-[#1F2E29] dark:text-[#E7F0EC] focus:outline-none focus:border-[#2D7A63]"
              >
                <option value="">Tất cả trạng thái</option>
                <option value="active">Hoạt động</option>
                <option value="locked">Đã khóa</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value)
                  setPage(1)
                }}
                className="px-3 py-2.5 rounded-xl bg-white dark:bg-[#141E1B] border border-[#DCE7E2] dark:border-[#253630] text-xs font-semibold text-[#1F2E29] dark:text-[#E7F0EC] focus:outline-none focus:border-[#2D7A63]"
              >
                <option value="newest">Mới đăng ký</option>
                <option value="last_login">Đăng nhập gần đây</option>
                <option value="most_active">Nhiều giao dịch</option>
                <option value="oldest">Cũ nhất</option>
              </select>
            </div>
          </div>

          {/* Danh sách tài khoản */}
          {loadingUsers ? (
            <Skeleton rows={4} />
          ) : users.length === 0 ? (
            <div className="ledger-card rounded-2xl py-12 text-center text-sm text-[#6B8279] dark:text-[#93ABA1]">
              Không tìm thấy tài khoản phù hợp
            </div>
          ) : (
            <div className="ledger-card rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F6F8F7] dark:bg-[#192622] border-b border-[#E4ECE8] dark:border-[#253630] text-[11px] font-bold uppercase tracking-wider text-[#5E746C] dark:text-[#93ABA1]">
                      <th className="px-4 py-3">Tài khoản</th>
                      <th className="px-4 py-3">Vai trò</th>
                      <th className="px-4 py-3">Trạng thái</th>
                      <th className="px-4 py-3 hidden md:table-cell">Dữ liệu</th>
                      <th className="px-4 py-3 hidden lg:table-cell">Đăng ký</th>
                      <th className="px-4 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECF2EF] dark:divide-[#1E2D28] text-sm">
                    {users.map((u) => {
                      // Phân biệt chính tài khoản admin hiện tại và trạng thái khóa để điều chỉnh nút thao tác
                      const isSelf = u.id === currentUser?.id
                      const isLocked = u.status === 'locked'
                      return (
                        <tr
                          key={u.id}
                          className="hover:bg-[#F8FAF9] dark:hover:bg-[#192622] transition"
                        >
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => openUserDetail(u.id)}
                              className="flex items-center gap-3 text-left min-w-0 group"
                            >
                              <UserAvatar user={u} size="sm" />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-[#1F2E29] dark:text-[#E7F0EC] group-hover:text-[#2D7A63] dark:group-hover:text-[#5CC9A7] truncate max-w-[180px] sm:max-w-[220px]">
                                    {u.full_name}
                                  </span>
                                  {isSelf && (
                                    <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-[#22322C] text-[#5E746C] dark:text-[#93ABA1]">
                                      Bạn
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-[#6B8279] dark:text-[#93ABA1] truncate max-w-[190px] sm:max-w-[240px]">
                                  {u.email}
                                </p>
                              </div>
                            </button>
                          </td>

                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold ${
                                u.role === 'admin'
                                  ? 'bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7]'
                                  : 'bg-slate-100 dark:bg-[#1D2C27] text-slate-600 dark:text-[#9BB2A8]'
                              }`}
                            >
                              {u.role === 'admin' ? 'Admin' : 'User'}
                            </span>
                          </td>

                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  isLocked ? 'bg-[#C93B3B] dark:bg-[#F06A6A]' : 'bg-[#2D7A63] dark:bg-[#5CC9A7]'
                                }`}
                              />
                              <span
                                className={
                                  isLocked
                                    ? 'text-[#C93B3B] dark:text-[#F06A6A]'
                                    : 'text-[#1F2E29] dark:text-[#E7F0EC]'
                                }
                              >
                                {isLocked ? 'Đã khóa' : 'Hoạt động'}
                              </span>
                            </span>
                          </td>

                          <td className="px-4 py-3 hidden md:table-cell whitespace-nowrap text-xs text-[#5E746C] dark:text-[#93ABA1] tabular-nums">
                            {u.transaction_count} giao dịch · {u.wallet_count} ví
                          </td>

                          <td className="px-4 py-3 hidden lg:table-cell whitespace-nowrap text-xs text-[#6B8279] dark:text-[#93ABA1] tabular-nums">
                            {formatDateOnly(u.created_at)}
                          </td>

                          <td className="px-4 py-3 whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openUserDetail(u.id)}
                                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#236350] dark:text-[#6EE7B7] hover:bg-[#EAF3F0] dark:hover:bg-[#1B332B] transition"
                              >
                                Quản lý
                              </button>
                              {!isSelf && (
                                <button
                                  type="button"
                                  disabled={busyAction}
                                  onClick={() => handleToggleStatus(u)}
                                  title={isLocked ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}
                                  className={`p-1.5 rounded-lg transition disabled:opacity-40 ${
                                    isLocked
                                      ? 'text-[#2D7A63] dark:text-[#5CC9A7] hover:bg-[#EAF3F0] dark:hover:bg-[#1B332B]'
                                      : 'text-[#6B8279] dark:text-[#93ABA1] hover:text-[#C93B3B] dark:hover:text-[#F06A6A] hover:bg-red-50 dark:hover:bg-red-950/40'
                                  }`}
                                >
                                  {isLocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {/* Phân trang bảng tài khoản */}
              {pagination.totalPages > 1 && (
                <div className="px-4 py-3 border-t border-[#ECF2EF] dark:border-[#1E2D28] flex items-center justify-between text-xs">
                  <span className="text-[#6B8279] dark:text-[#93ABA1] tabular-nums">
                    {pagination.total} tài khoản
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => p - 1)}
                      className="px-3 py-1.5 rounded-lg border border-[#DCE7E2] dark:border-[#253630] font-semibold text-[#1F2E29] dark:text-[#E7F0EC] disabled:opacity-40 hover:bg-[#F4F9F6] dark:hover:bg-[#1B2823]"
                    >
                      Trước
                    </button>
                    <span className="font-semibold text-[#5E746C] dark:text-[#93ABA1] tabular-nums">
                      {pagination.page} / {pagination.totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={page >= pagination.totalPages}
                      onClick={() => setPage((p) => p + 1)}
                      className="px-3 py-1.5 rounded-lg border border-[#DCE7E2] dark:border-[#253630] font-semibold text-[#1F2E29] dark:text-[#E7F0EC] disabled:opacity-40 hover:bg-[#F4F9F6] dark:hover:bg-[#1B2823]"
                    >
                      Sau
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      ) : activeTab === 'rankings' ? (
        <AdminRankingsTab
          rankings={rankings}
          loading={loadingRankings}
          onOpenUser={openUserDetail}
        />
      ) : activeTab === 'feedbacks' ? (
        <AdminFeedbacksTab
          feedbackData={feedbackData}
          loading={loadingFeedbacks}
          statusFilter={fbStatusFilter}
          ratingFilter={fbRatingFilter}
          onChangeStatusFilter={setFbStatusFilter}
          onChangeRatingFilter={setFbRatingFilter}
          onRefresh={() => {
            loadOverview()
            loadFeedbacks()
          }}
        />
      ) : activeTab === 'announcements' ? (
        <AdminAnnouncementsTab
          announcementData={announcementData}
          loading={loadingAnnouncements}
          onRefresh={() => {
            loadOverview()
            loadAnnouncements()
          }}
        />
      ) : (
        /* Tab Nhật ký thao tác */
        <div className="ledger-card rounded-2xl overflow-hidden">
          {loadingLogs ? (
            <div className="p-4">
              <Skeleton rows={4} />
            </div>
          ) : logs.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#6B8279] dark:text-[#93ABA1]">
              Chưa có thao tác quản trị nào
            </div>
          ) : (
            <div className="divide-y divide-[#ECF2EF] dark:divide-[#1E2D28]">
              {logs.map((log) => {
                const meta = ACTION_META[log.action] || {
                  label: log.action,
                  cls: 'bg-slate-100 dark:bg-[#1D2C27] text-slate-600 dark:text-[#9BB2A8]',
                }
                return (
                  <div
                    key={log.id}
                    className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                      <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold shrink-0 ${meta.cls}`}>
                        {meta.label}
                      </span>
                      <span className="font-semibold text-[#1F2E29] dark:text-[#E7F0EC] truncate">
                        {log.target_email || '—'}
                      </span>
                      {log.detail && (
                        <span className="text-xs text-[#6B8279] dark:text-[#93ABA1]">
                          · {log.detail}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#6B8279] dark:text-[#93ABA1] tabular-nums shrink-0">
                      {log.admin_name || 'Admin'} · {formatDateTime(log.created_at)}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal quản lý chi tiết tài khoản */}
      <Modal
        isOpen={Boolean(selectedUserId)}
        onClose={closeUserDetail}
        title="Chi tiết tài khoản"
        maxWidthClass="sm:max-w-lg"
      >
        {loadingDetail || !detailUser ? (
          <Skeleton rows={3} />
        ) : (
          <div className="space-y-5">
            {/* Thông tin cơ bản */}
            <div className="flex items-center gap-3.5">
              <UserAvatar user={detailUser} size="lg" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-base font-bold text-[#1F2E29] dark:text-[#E7F0EC] truncate">
                    {detailUser.full_name}
                  </p>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                      detailUser.role === 'admin'
                        ? 'bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7]'
                        : 'bg-slate-100 dark:bg-[#1D2C27] text-slate-600 dark:text-[#9BB2A8]'
                    }`}
                  >
                    {detailUser.role === 'admin' ? 'Admin' : 'User'}
                  </span>
                  {detailUser.status === 'locked' && (
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-red-50 dark:bg-red-950/50 text-[#C93B3B] dark:text-[#F06A6A]">
                      Đã khóa
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#6B8279] dark:text-[#93ABA1] truncate mt-0.5">
                  {detailUser.email}
                </p>
              </div>
            </div>

            {/* Thống kê hoạt động */}
            <div className="grid grid-cols-4 gap-2">
              {[
                { label: 'Ví', val: detailUser.wallet_count },
                { label: 'Giao dịch', val: detailUser.transaction_count },
                { label: 'Ngân sách', val: detailUser.budget_count },
                { label: 'Danh mục', val: detailUser.custom_category_count },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="p-2.5 rounded-xl bg-[#F6F8F7] dark:bg-[#192622] border border-[#E4ECE8] dark:border-[#253630] text-center"
                >
                  <p className="text-lg font-bold text-[#1F2E29] dark:text-[#E7F0EC] tabular-nums">
                    {stat.val ?? 0}
                  </p>
                  <p className="text-[11px] text-[#6B8279] dark:text-[#93ABA1]">{stat.label}</p>
                </div>
              ))}
            </div>

            {/* Mốc thời gian */}
            <div className="grid grid-cols-2 gap-3 text-xs bg-[#F6F8F7] dark:bg-[#192622] p-3.5 rounded-xl border border-[#E4ECE8] dark:border-[#253630]">
              <div>
                <p className="text-[#6B8279] dark:text-[#93ABA1]">Ngày đăng ký</p>
                <p className="font-semibold text-[#1F2E29] dark:text-[#E7F0EC] mt-0.5 tabular-nums">
                  {formatDateTime(detailUser.created_at)}
                </p>
              </div>
              <div>
                <p className="text-[#6B8279] dark:text-[#93ABA1]">Đăng nhập cuối</p>
                <p className="font-semibold text-[#1F2E29] dark:text-[#E7F0EC] mt-0.5 tabular-nums">
                  {formatDateTime(detailUser.last_login_at)}
                </p>
              </div>
            </div>

            {/* Phân quyền & Nhóm 4 thao tác quản trị (ẩn với chính tài khoản admin đang đăng nhập) */}
            {!isSelfDetail && (
              <div className="space-y-3 pt-1 border-t border-[#ECF2EF] dark:border-[#1E2D28]">
                {/* Chuyển đổi vai trò User <-> Admin */}
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#5E746C] dark:text-[#93ABA1]">
                    Vai trò
                  </span>
                  <div className="inline-flex p-1 rounded-xl bg-[#EAEFEC] dark:bg-[#101815] border border-[#DCE7E2] dark:border-[#253630]">
                    {['user', 'admin'].map((r) => (
                      <button
                        key={r}
                        type="button"
                        disabled={busyAction}
                        onClick={() => handleChangeRole(detailUser, r)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                          detailUser.role === r
                            ? 'bg-white dark:bg-[#21352E] text-[#1F2E29] dark:text-[#E7F0EC] shadow-xs'
                            : 'text-[#5E746C] dark:text-[#8CA49A]'
                        }`}
                      >
                        {r === 'admin' ? 'Admin' : 'User'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Lưới 4 nút thao tác nhanh: Khóa/Mở khóa, Đăng xuất thiết bị, Đặt lại mật khẩu, Xóa tài khoản */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleToggleStatus(detailUser)}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition disabled:opacity-50 ${
                      detailUser.status === 'locked'
                        ? 'border-[#2D7A63] text-[#2D7A63] dark:text-[#5CC9A7] hover:bg-[#EAF3F0] dark:hover:bg-[#183028]'
                        : 'border-amber-200 dark:border-amber-900/60 text-amber-700 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100/70 dark:hover:bg-amber-950/50'
                    }`}
                  >
                    {detailUser.status === 'locked' ? (
                      <>
                        <Unlock className="w-3.5 h-3.5" />
                        Mở khóa
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        Khóa tài khoản
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleForceLogout(detailUser)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-[#DCE7E2] dark:border-[#253630] bg-white dark:bg-[#101815] text-[#1F2E29] dark:text-[#E7F0EC] hover:bg-[#F4F9F6] dark:hover:bg-[#1B2823] transition disabled:opacity-50"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Đăng xuất thiết bị
                  </button>

                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => {
                      setShowResetBox((v) => !v)
                      setGeneratedPassword('')
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-[#DCE7E2] dark:border-[#253630] bg-white dark:bg-[#101815] text-[#1F2E29] dark:text-[#E7F0EC] hover:bg-[#F4F9F6] dark:hover:bg-[#1B2823] transition disabled:opacity-50"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Đặt lại mật khẩu
                  </button>

                  <button
                    type="button"
                    disabled={busyAction || detailUser.role === 'admin'}
                    title={detailUser.role === 'admin' ? 'Hạ về User trước khi xóa' : 'Xóa tài khoản'}
                    onClick={() => setDeletingUser(detailUser)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-[#C93B3B] dark:text-[#F06A6A] hover:bg-red-100/70 dark:hover:bg-red-950/50 transition disabled:opacity-40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Xóa tài khoản
                  </button>
                </div>

                {/* Khung form đặt lại mật khẩu tạm (tự nhập hoặc sinh ngẫu nhiên + nút sao chép kết quả) */}
                {showResetBox && (
                  <form
                    onSubmit={handleResetPassword}
                    className="p-3 rounded-xl bg-[#F6F8F7] dark:bg-[#192622] border border-[#DCE7E2] dark:border-[#253630] space-y-2.5"
                  >
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={customPassword}
                        onChange={(e) => setCustomPassword(e.target.value)}
                        placeholder="Nhập mật khẩu mới hoặc để trống để tạo ngẫu nhiên"
                        className="flex-1 px-3 py-2 rounded-lg border border-[#DCE7E2] dark:border-[#2B3E37] bg-white dark:bg-[#101815] text-xs dark:text-[#E7F0EC] focus:outline-none focus:border-[#2D7A63]"
                      />
                      <button
                        type="submit"
                        disabled={busyAction}
                        className="px-3.5 py-2 rounded-lg bg-[#2D7A63] hover:bg-[#236350] text-white text-xs font-bold shrink-0 disabled:opacity-50"
                      >
                        Đặt lại
                      </button>
                    </div>

                    {generatedPassword && (
                      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#EAF3F0] dark:bg-[#183028] text-xs">
                        <span className="font-mono font-bold text-[#236350] dark:text-[#6EE7B7] select-all">
                          {generatedPassword}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyPassword}
                          className="inline-flex items-center gap-1 font-semibold text-[#236350] dark:text-[#6EE7B7] hover:underline"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Sao chép
                        </button>
                      </div>
                    )}
                  </form>
                )}
              </div>
            )}

            {/* Lịch sử tác động gần đây trên user này */}
            {detailData?.recentLogs?.length > 0 && (
              <div className="pt-2 border-t border-[#ECF2EF] dark:border-[#1E2D28] space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B8279] dark:text-[#93ABA1]">
                  Lịch sử gần đây
                </p>
                <div className="space-y-1.5 max-h-32 overflow-y-auto">
                  {detailData.recentLogs.map((item) => {
                    const meta = ACTION_META[item.action] || { label: item.action, cls: '' }
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 text-xs text-[#5E746C] dark:text-[#93ABA1]"
                      >
                        <span className="truncate">
                          <strong className="text-[#1F2E29] dark:text-[#E7F0EC]">{meta.label}</strong>
                          {item.detail ? ` · ${item.detail}` : ''}
                        </span>
                        <span className="shrink-0 tabular-nums">{formatDateTime(item.created_at)}</span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Hộp thoại xác nhận trước khi xóa vĩnh viễn tài khoản người dùng */}
      <ConfirmDialog
        isOpen={Boolean(deletingUser)}
        onClose={() => setDeletingUser(null)}
        onConfirm={handleConfirmDelete}
        loading={busyAction}
        title="Xóa tài khoản?"
        message={`Xóa vĩnh viễn tài khoản "${deletingUser?.full_name}" (${deletingUser?.email}) cùng toàn bộ ví, giao dịch và ngân sách?`}
      />
    </div>
  )
}
