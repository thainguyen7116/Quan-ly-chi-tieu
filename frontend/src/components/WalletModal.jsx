import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import Modal from './ui/Modal'
import { walletService } from '../services/walletService'

const WALLET_TYPES = [
  { value: 'cash', label: 'Tiền mặt' },
  { value: 'bank', label: 'Ngân hàng' },
  { value: 'ewallet', label: 'Ví điện tử' },
]

const WALLET_COLORS = ['#0D9488', '#2563EB', '#7C3AED', '#EA580C', '#16A34A', '#475569']

export default function WalletModal({ isOpen, onClose, editingWallet, onSuccess }) {
  const [name, setName] = useState('')
  const [type, setType] = useState('bank')
  const [balance, setBalance] = useState('')
  const [color, setColor] = useState('#0D9488')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    if (editingWallet) {
      setName(editingWallet.name)
      setType(editingWallet.type)
      setBalance(editingWallet.balance)
      setColor(editingWallet.color || '#0D9488')
    } else {
      setName('')
      setType('bank')
      setBalance('')
      setColor('#0D9488')
    }
  }, [isOpen, editingWallet])

  const formattedBalance =
    balance !== '' ? new Intl.NumberFormat('vi-VN').format(Number(balance)) : ''

  const handleBalanceChange = (e) => {
    const raw = e.target.value.replace(/\D/g, '')
    setBalance(raw ? Number(raw) : '')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!name.trim()) {
      return toast.error('Vui lòng nhập tên ví')
    }

    setSubmitting(true)
    try {
      const payload = {
        name: name.trim(),
        type,
        balance: balance === '' ? 0 : Number(balance),
        color,
      }

      if (editingWallet) {
        await walletService.update(editingWallet.id, payload)
        toast.success('Đã cập nhật ví')
      } else {
        await walletService.create(payload)
        toast.success('Đã tạo ví mới')
      }
      onSuccess?.()
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Có lỗi xảy ra')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={editingWallet ? 'Sửa thông tin ví' : 'Thêm ví mới'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Tên ví</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
            autoFocus
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Loại nguồn tiền</label>
          <div className="grid grid-cols-3 gap-2">
            {WALLET_TYPES.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setType(item.value)}
                className={`py-2 px-3 rounded-xl border text-xs font-semibold transition ${
                  type === item.value
                    ? 'border-teal-600 bg-teal-50 text-teal-700'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">
            {editingWallet ? 'Số dư hiện tại' : 'Số dư ban đầu'}
          </label>
          <div className="relative">
            <input
              type="text"
              inputMode="numeric"
              value={formattedBalance}
              onChange={handleBalanceChange}
              placeholder="0"
              className="w-full px-3 py-2.5 pr-8 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 focus:outline-none focus:border-teal-600 tabular-nums"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">đ</span>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-500 uppercase mb-2">Màu nhận diện</label>
          <div className="flex gap-3">
            {WALLET_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`w-8 h-8 rounded-full transition ${
                  color === c ? 'ring-2 ring-offset-2 ring-slate-800 scale-110' : ''
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm transition disabled:opacity-50 mt-2"
        >
          {submitting ? 'Đang lưu...' : editingWallet ? 'Lưu thay đổi' : 'Tạo ví'}
        </button>
      </form>
    </Modal>
  )
}