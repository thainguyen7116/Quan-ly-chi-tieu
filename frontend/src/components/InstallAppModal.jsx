/**
 * ============================================================================
 * InstallAppModal.jsx — Hộp thoại cài đặt web thành App trên điện thoại & máy tính
 * ============================================================================
 * - Trên Android / Chrome / Edge (khi trình duyệt hỗ trợ `beforeinstallprompt`):
 *   hiển thị nút "Cài đặt ngay (1 chạm)" gọi trực tiếp popup cài App gốc.
 * - Đồng thời cung cấp tab hướng dẫn trực quan cho cả "iPhone / iPad (Safari)"
 *   và "Android / Máy tính" (tự chọn sẵn tab khớp thiết bị người dùng đang dùng).
 */

import { useState } from 'react'
import toast from 'react-hot-toast'
import { Download, MoreVertical, PlusSquare, Share, Smartphone } from 'lucide-react'
import Modal from './ui/Modal'
import BrandMark from './ui/BrandMark'
import { usePwaInstall } from '../hooks/usePwaInstall'

export default function InstallAppModal({ isOpen, onClose }) {
  const { isIOS, canPromptInstall, triggerInstall } = usePwaInstall()
  const [tab, setTab] = useState(isIOS ? 'ios' : 'android')
  const [installing, setInstalling] = useState(false)

  const handleOneTapInstall = async () => {
    setInstalling(true)
    try {
      const outcome = await triggerInstall()
      if (outcome === 'accepted') {
        toast.success('Đã cài đặt Sổ Chi Tiêu lên màn hình chính!')
        onClose?.()
      }
    } finally {
      setInstalling(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Cài đặt ứng dụng" maxWidthClass="sm:max-w-md">
      <div className="space-y-4">
        {/* Giới thiệu nhanh dạng thẻ App */}
        <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-[#F4F9F6] dark:bg-[#192622] border border-[#DCECE3] dark:border-[#253630]">
          <BrandMark size={44} />
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#182920] dark:text-[#E7F0EC]">Sổ Chi Tiêu</p>
            <p className="text-xs text-[#5E746C] dark:text-[#93ABA1] mt-0.5 leading-snug">
              Thêm ra màn hình chính để mở toàn màn hình như ứng dụng thật, không tốn dung lượng.
            </p>
          </div>
        </div>

        {/* Nút cài trực tiếp 1 chạm (hiện khi Chrome/Edge/Android cho phép) */}
        {canPromptInstall && (
          <button
            type="button"
            disabled={installing}
            onClick={handleOneTapInstall}
            className="w-full py-3 px-4 rounded-xl bg-[#2D7A63] hover:bg-[#236350] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            {installing ? 'Đang cài đặt...' : 'Cài đặt ứng dụng ngay'}
          </button>
        )}

        {/* Bộ chuyển tab iPhone vs Android / Máy tính */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#EAEFEC] dark:bg-[#101815] border border-[#DCE7E2] dark:border-[#253630]">
          <button
            type="button"
            onClick={() => setTab('ios')}
            className={`py-2 rounded-lg text-xs font-bold transition ${
              tab === 'ios'
                ? 'bg-white dark:bg-[#21352E] text-[#182920] dark:text-[#E7F0EC] shadow-xs'
                : 'text-[#5E746C] dark:text-[#8CA49A]'
            }`}
          >
            iPhone / iPad (Safari)
          </button>
          <button
            type="button"
            onClick={() => setTab('android')}
            className={`py-2 rounded-lg text-xs font-bold transition ${
              tab === 'android'
                ? 'bg-white dark:bg-[#21352E] text-[#182920] dark:text-[#E7F0EC] shadow-xs'
                : 'text-[#5E746C] dark:text-[#8CA49A]'
            }`}
          >
            Android / Máy tính
          </button>
        </div>

        {/* Nội dung hướng dẫn từng bước theo hệ điều hành */}
        {tab === 'ios' ? (
          <ol className="space-y-3 text-sm text-[#1F2E29] dark:text-[#D9E8E2]">
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <p className="leading-relaxed">
                Mở đường link web này bằng trình duyệt <strong>Safari</strong> trên iPhone/iPad.
              </p>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <p className="leading-relaxed">
                Bấm nút{' '}
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7] font-semibold text-xs align-middle">
                  <Share className="w-3.5 h-3.5" />
                  Chia sẻ
                </span>{' '}
                ở chính giữa thanh dưới màn hình.
              </p>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                3
              </span>
              <p className="leading-relaxed">
                Cuộn xuống chọn{' '}
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7] font-semibold text-xs align-middle">
                  <PlusSquare className="w-3.5 h-3.5" />
                  Thêm vào Màn hình chính
                </span>{' '}
                rồi bấm <strong>Thêm</strong> ở góc trên bên phải.
              </p>
            </li>
          </ol>
        ) : (
          <ol className="space-y-3 text-sm text-[#1F2E29] dark:text-[#D9E8E2]">
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <p className="leading-relaxed">
                Mở web bằng trình duyệt <strong>Chrome</strong> hoặc <strong>Edge</strong>.
              </p>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <p className="leading-relaxed">
                Trên điện thoại: bấm nút{' '}
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7] font-semibold text-xs align-middle">
                  <MoreVertical className="w-3.5 h-3.5" />
                </span>{' '}
                góc trên bên phải → chọn <strong>Cài đặt ứng dụng</strong> (hoặc <em>Thêm vào màn hình chính</em>).
              </p>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                3
              </span>
              <p className="leading-relaxed">
                Trên máy tính: bấm biểu tượng{' '}
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#EAF3F0] dark:bg-[#183028] text-[#236350] dark:text-[#6EE7B7] font-semibold text-xs align-middle">
                  <Smartphone className="w-3.5 h-3.5" />
                  Cài đặt
                </span>{' '}
                ở cuối thanh địa chỉ web → bấm <strong>Cài đặt</strong>.
              </p>
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl border border-[#DCE7E2] dark:border-[#253630] bg-white dark:bg-[#101815] text-sm font-semibold text-[#1F2E29] dark:text-[#E7F0EC] hover:bg-[#F4F9F6] dark:hover:bg-[#1B2823] transition"
        >
          Đã hiểu
        </button>
      </div>
    </Modal>
  )
}
