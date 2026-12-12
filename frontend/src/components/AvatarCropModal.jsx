/**
 * ============================================================================
 * AvatarCropModal.jsx — Modal Cắt & Phóng to ảnh đại diện (hình tròn)
 * ============================================================================
 * Cơ chế hoạt động & công thức tọa độ:
 *  - Khung hiển thị (`STAGE_SIZE = 300px`) chứa vòng tròn cắt ở giữa (`CROP_SIZE = 248px`).
 *  - `baseScale`: tỉ lệ phóng tối thiểu sao cho cả chiều rộng & chiều cao ảnh đều phủ kín
 *    vòng tròn 248x248 (kiểu `object-fit: cover`).
 *  - `zoom` (1x -> 3x) nhân với `baseScale` ra kích thước ảnh đang hiển thị (`dispW`, `dispH`).
 *  - `clampOffset`: giới hạn độ dịch chuyển (kéo chuột/chạm tay) để mép ảnh không bao giờ
 *    kéo hở vào bên trong vòng tròn cắt.
 *  - Khi bấm "Lưu ảnh": quy đổi tọa độ từ hệ quy chiếu `CROP_SIZE` (248px) sang canvas
 *    `OUTPUT_SIZE` (320x320px), xuất ra chuỗi data URL `image/jpeg` chất lượng 0.88
 *    rồi trả về cho `Settings.jsx` gửi lên API `PUT /api/auth/avatar`.
 */

import { useEffect, useRef, useState } from 'react'
import { ZoomIn, ZoomOut } from 'lucide-react'
import Modal from './ui/Modal'

// ==================== HẰNG SỐ & HÀM PHỤ ====================

const STAGE_SIZE = 300                      // Kích thước vùng thao tác hình vuông (300x300px)
const CROP_SIZE = 248                       // Đường kính vòng tròn cắt ảnh nằm chính giữa khung (248x248px)
const PAD = (STAGE_SIZE - CROP_SIZE) / 2    // Khoảng đệm từ mép khung stage tới mép vòng tròn cắt (26px mỗi bên)
const OUTPUT_SIZE = 320                     // Độ phân giải ảnh vuông đầu ra sau khi vẽ lên canvas (320x320px)
const MIN_ZOOM = 1                          // Mức phóng tối thiểu (vừa khít vòng tròn cắt)
const MAX_ZOOM = 3                          // Mức phóng tối đa (3x)

// Hàm kẹp một số `val` nằm trong đoạn `[min, max]`
function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val))
}

export default function AvatarCropModal({ isOpen, imageSrc, saving, onClose, onConfirm }) {
  // ==================== STATE & REF ====================
  const imgRef = useRef(null)  // Ref tới thẻ `<img>` thực tế để đọc dữ liệu pixel vẽ lên `<canvas>`
  const dragRef = useRef(null) // Lưu tọa độ bắt đầu kéo chuột/ngón tay (`startX/Y`) và vị trí gốc (`originX/Y`); `null` khi không kéo

  const [naturalSize, setNaturalSize] = useState({ w: 0, h: 0 }) // Kích thước gốc (px) của ảnh người dùng chọn
  const [zoom, setZoom] = useState(1)                            // Hệ số phóng to hiện tại (1.0 -> 3.0)
  const [offset, setOffset] = useState({ x: 0, y: 0 })           // Độ lệch tâm ảnh (px) so với tâm vòng tròn cắt

  // ==================== EFFECT ====================
  // Kích hoạt mỗi khi mở modal hoặc người dùng chọn một tệp ảnh mới (`imageSrc`):
  // đưa toàn bộ zoom, độ lệch kéo và kích thước ảnh gốc về trạng thái ban đầu
  useEffect(() => {
    if (!isOpen) return
    setZoom(1)
    setOffset({ x: 0, y: 0 })
    setNaturalSize({ w: 0, h: 0 })
  }, [isOpen, imageSrc])

  // ==================== TÍNH TOÁN DẪN XUẤT (TỈ LỆ & GIỚI HẠN KÉO) ====================
  // Công thức `baseScale`:
  // Chọn tỉ lệ lớn hơn giữa `CROP_SIZE / naturalW` và `CROP_SIZE / naturalH`
  // để cạnh ngắn hơn của ảnh khớp đúng 248px -> đảm bảo ở mức `zoom = 1`, ảnh luôn phủ kín vòng tròn cắt (cover)
  const baseScale =
    naturalSize.w > 0 && naturalSize.h > 0
      ? Math.max(CROP_SIZE / naturalSize.w, CROP_SIZE / naturalSize.h)
      : 1

  // Tỉ lệ hiển thị thực tế = tỉ lệ cơ sở × hệ số zoom hiện tại
  const scale = baseScale * zoom
  // Chiều rộng và chiều cao hiển thị của ảnh (px) sau khi áp dụng `scale`
  const dispW = naturalSize.w * scale
  const dispH = naturalSize.h * scale

  // Công thức `clampOffset`:
  // Phần ảnh thừa ra khỏi vòng tròn 248px ở mỗi chiều là `(w - CROP_SIZE)` và `(h - CROP_SIZE)`.
  // Vì ảnh căn giữa nên mỗi phía trái/phải chỉ được kéo tối đa một nửa phần thừa đó: `maxX = (w - CROP_SIZE) / 2`, `maxY = (h - CROP_SIZE) / 2`.
  // Kẹp `nextX` trong `[-maxX, maxX]` và `nextY` trong `[-maxY, maxY]` để mép ảnh không bao giờ hở vào vòng tròn cắt.
  const clampOffset = (nextX, nextY, nextZoom = zoom) => {
    if (!naturalSize.w || !naturalSize.h) return { x: 0, y: 0 }
    const nextScale = baseScale * nextZoom
    const w = naturalSize.w * nextScale
    const h = naturalSize.h * nextScale
    const maxX = Math.max(0, (w - CROP_SIZE) / 2)
    const maxY = Math.max(0, (h - CROP_SIZE) / 2)
    return {
      x: clamp(nextX, -maxX, maxX),
      y: clamp(nextY, -maxY, maxY),
    }
  }

  // ==================== HÀM XỬ LÝ SỰ KIỆN ====================

  // Thay đổi mức phóng to từ thanh trượt, nút +/- hoặc con lăn chuột:
  // Bước 1: Kẹp giá trị zoom trong đoạn `[MIN_ZOOM, MAX_ZOOM]`.
  // Bước 2: Kẹp lại `offset` theo mức zoom mới (khi thu nhỏ lại, vùng kéo hợp lệ thu hẹp nên phải kéo ảnh về trong biên).
  const handleZoomChange = (nextVal) => {
    const clampedZoom = clamp(Number(nextVal), MIN_ZOOM, MAX_ZOOM)
    setZoom(clampedZoom)
    setOffset((prev) => clampOffset(prev.x, prev.y, clampedZoom))
  }

  // Bắt đầu kéo ảnh (hỗ trợ cả chuột lẫn cảm ứng thông qua Pointer Events):
  // Bước 1: Gọi `setPointerCapture` để tiếp tục nhận sự kiện di chuyển ngay cả khi con trỏ đi ra ngoài khung 300px.
  // Bước 2: Lưu tọa độ con trỏ lúc bấm và `offset` hiện tại làm mốc tính độ dời `dx`, `dy`.
  const handlePointerDown = (e) => {
    if (!naturalSize.w) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    }
  }

  // Trong khi đang giữ và kéo ảnh:
  // tính độ dịch chuyển `dx, dy` so với điểm bấm ban đầu, cộng vào `originX/Y` rồi kẹp qua `clampOffset`
  const handlePointerMove = (e) => {
    if (!dragRef.current) return
    const dx = e.clientX - dragRef.current.startX
    const dy = e.clientY - dragRef.current.startY
    setOffset(clampOffset(dragRef.current.originX + dx, dragRef.current.originY + dy))
  }

  // Kết thúc thao tác kéo (thả chuột/ngón tay hoặc bị hệ thống hủy pointer):
  // giải phóng pointer capture và xóa mốc kéo `dragRef.current`
  const handlePointerUp = (e) => {
    if (dragRef.current) {
      e.currentTarget.releasePointerCapture?.(e.pointerId)
      dragRef.current = null
    }
  }

  // Phóng to / thu nhỏ nhanh bằng con lăn chuột trên vùng xem trước:
  // chặn cuộn trang mặc định, lăn lên (`deltaY < 0`) cộng 0.12, lăn xuống trừ 0.12
  const handleWheel = (e) => {
    if (!naturalSize.w) return
    e.preventDefault()
    const delta = e.deltaY < 0 ? 0.12 : -0.12
    handleZoomChange(zoom + delta)
  }

  // Cắt ảnh và xuất ra chuỗi Data URL JPEG 320x320px khi người dùng bấm "Lưu ảnh":
  // Bước 1: Tạo canvas ẩn kích thước `OUTPUT_SIZE x OUTPUT_SIZE` (320x320).
  // Bước 2: Tính tọa độ góc trên-trái của ảnh trong hệ tọa độ vòng tròn cắt 248x248:
  //         `leftInCrop = (CROP_SIZE - dispW) / 2 + offset.x` (tương tự cho `topInCrop`).
  // Bước 3: Tính tỉ lệ quy đổi `ratio = OUTPUT_SIZE / CROP_SIZE` (= 320 / 248) để phóng toàn bộ
  //         tọa độ và kích thước ảnh (`leftInCrop * ratio`, `topInCrop * ratio`, `dispW * ratio`, `dispH * ratio`)
  //         khớp chính xác từ khung xem trước lên canvas đầu ra.
  // Bước 4: Tô nền trắng trước (tránh nền đen khi nén ảnh PNG trong suốt sang JPEG), bật làm mịn ảnh chất lượng cao,
  //         gọi `ctx.drawImage(...)` rồi xuất `canvas.toDataURL('image/jpeg', 0.88)` trả về cho `onConfirm`.
  const handleSave = () => {
    const img = imgRef.current
    if (!img || !naturalSize.w || !naturalSize.h) return

    const canvas = document.createElement('canvas')
    canvas.width = OUTPUT_SIZE
    canvas.height = OUTPUT_SIZE
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Vị trí góc trên-trái của ảnh so với khung cắt 248x248, nhân `ratio` để khớp 320x320
    const leftInCrop = (CROP_SIZE - dispW) / 2 + offset.x
    const topInCrop = (CROP_SIZE - dispH) / 2 + offset.y
    const ratio = OUTPUT_SIZE / CROP_SIZE

    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(
      img,
      leftInCrop * ratio,
      topInCrop * ratio,
      dispW * ratio,
      dispH * ratio
    )

    const dataUrl = canvas.toDataURL('image/jpeg', 0.88)
    onConfirm?.(dataUrl)
  }

  // ==================== TÍNH TOÁN TỌA ĐỘ HIỂN THỊ TRÊN KHUNG STAGE ====================
  // Cộng thêm phần đệm `PAD` (26px) vào tọa độ trong khung cắt để đặt đúng vị trí `<img>` trên sân khấu 300x300px
  const leftInStage = PAD + (CROP_SIZE - dispW) / 2 + offset.x
  const topInStage = PAD + (CROP_SIZE - dispH) / 2 + offset.y

  // ==================== GIAO DIỆN JSX ====================
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Căn chỉnh ảnh" maxWidthClass="sm:max-w-sm">
      <div className="space-y-4">
        {/* Khối 1: Vùng sân khấu tương tác (300x300px) hỗ trợ kéo chuột/cảm ứng và cuộn để zoom */}
        <div className="flex justify-center">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            style={{ width: STAGE_SIZE, height: STAGE_SIZE }}
            className="relative rounded-2xl overflow-hidden bg-[#101815] select-none touch-none cursor-grab active:cursor-grabbing"
          >
            {/* Ảnh gốc hiển thị theo tọa độ tuyệt đối (`leftInStage`, `topInStage`, `dispW`, `dispH`) */}
            {imageSrc && (
              <img
                ref={imgRef}
                src={imageSrc}
                alt="Xem trước ảnh cắt"
                draggable={false}
                onLoad={(e) => {
                  // Khi trình duyệt tải xong ảnh -> đọc kích thước tự nhiên để tính `baseScale` và căn giữa ảnh
                  const w = e.currentTarget.naturalWidth
                  const h = e.currentTarget.naturalHeight
                  setNaturalSize({ w, h })
                  setZoom(1)
                  setOffset({ x: 0, y: 0 })
                }}
                style={
                  naturalSize.w > 0
                    ? {
                        position: 'absolute',
                        left: `${leftInStage}px`,
                        top: `${topInStage}px`,
                        width: `${dispW}px`,
                        height: `${dispH}px`,
                        maxWidth: 'none',
                      }
                    : { opacity: 0 }
                }
              />
            )}

            {/* Lớp phủ vòng tròn cắt 248x248: dùng `boxShadow: 0 0 0 9999px` để làm mờ tối toàn bộ vùng bên ngoài vòng tròn */}
            <div
              className="pointer-events-none absolute rounded-full border-2 border-white/90"
              style={{
                width: CROP_SIZE,
                height: CROP_SIZE,
                left: PAD,
                top: PAD,
                boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.55)',
              }}
            />
          </div>
        </div>

        {/* Khối 2: Thanh điều khiển phóng to / thu nhỏ (nút `-`, thanh trượt range, nút `+`) */}
        <div className="flex items-center gap-3 px-1">
          <button
            type="button"
            onClick={() => handleZoomChange(zoom - 0.15)}
            disabled={zoom <= MIN_ZOOM}
            className="p-1.5 rounded-lg text-[#5E746C] dark:text-[#93ABA1] hover:bg-[#EAF3F0] dark:hover:bg-[#1B2823] disabled:opacity-35 transition"
            aria-label="Thu nhỏ"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <input
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step="0.02"
            value={zoom}
            onChange={(e) => handleZoomChange(e.target.value)}
            aria-label="Mức phóng to"
            className="flex-1 accent-[#2D7A63] cursor-pointer"
          />
          <button
            type="button"
            onClick={() => handleZoomChange(zoom + 0.15)}
            disabled={zoom >= MAX_ZOOM}
            className="p-1.5 rounded-lg text-[#5E746C] dark:text-[#93ABA1] hover:bg-[#EAF3F0] dark:hover:bg-[#1B2823] disabled:opacity-35 transition"
            aria-label="Phóng to"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>

        {/* Gợi ý thao tác ngắn gọn cho người dùng */}
        <p className="text-[11px] text-center text-[#6B8279] dark:text-[#93ABA1]">
          Kéo để di chuyển · Cuộn hoặc kéo thanh trượt để phóng to
        </p>

        {/* Khối 3: Cụm nút hành động Hủy và Lưu ảnh (khóa khi đang tải lên hoặc ảnh chưa load xong) */}
        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="flex-1 py-2.5 rounded-xl border border-[#DCE7E2] dark:border-[#253630] bg-white dark:bg-[#101815] text-sm font-semibold text-[#1F2E29] dark:text-[#E7F0EC] hover:bg-[#F4F9F6] dark:hover:bg-[#1B2823] transition disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !naturalSize.w}
            className="flex-1 py-2.5 rounded-xl bg-[#2D7A63] hover:bg-[#236350] text-white text-sm font-bold transition disabled:opacity-50"
          >
            {saving ? 'Đang lưu...' : 'Lưu ảnh'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
