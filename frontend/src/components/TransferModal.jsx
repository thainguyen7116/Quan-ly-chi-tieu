import { useEffect, useState, useRef } from 'react'
import toast from 'react-hot-toast'
import { Calendar, ArrowRight } from 'lucide-react'
import Modal from './ui/Modal'
import CurrencyInput from './ui/CurrencyInput'
import { formatVND, getTodayISO } from '../utils/format'
import { walletService } from '../services/walletService'

const formatDisplayDate = (isoDate) => {
  if (!isoDate) return ''
  const [y, m, d] = isoDate.split('-')
  return `${d}/${m}/${y}`
}

export default function TransferModal({ isOpen, onClose, wallets, onSuccess }) {
  const [fromWalletId, setFromWalletId] = useState('')
  const [toWalletId, setToWalletId] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(getTodayISO())
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const dateInputRef = useRef(null)

  useEffect(() => {
    if (!isOpen || wallets.length < 2) return
    setFromWalletId(wallets[0].id)
    setToWalletId(wallets[1].id)
    setAmount('')
    setDate(getTodayISO())
    setNote('')
  }, [isOpen, wallets])

  const handleOpenDatePicker = () => {
    if (dateInputRef.current?.showPicker) {
      dateInputRef.current.showPicker()
    } else {
      dateInputRef.current?.focus()
      dateInputRef.current?.click()
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (Number(fromWalletId) === Number(toWalletId)) {
      return toast.error('Ví nguồn và ví đích phải khác nhau')
    }
    if (!amount || Number(amount) <= 0) {
      return toast.error('Vui lòng nhập số tiền lớn hơn 0')
    }

    setSubmitting(true)
    try {
      await walletService.transfer({
        from_wallet_id: Number(fromWalletId),
        to_wallet_id: Number(toWalletId),
        amount: Number(amount),
        transaction_date: date,
        note,
      })
      toast.success('Đã chuyển tiền giữa các ví')
      onSuccess?.()
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Chuyển tiền thất bại')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Chuyển tiền giữa các ví">
      <form onSubmit={handleSubmit} className="space-y-5">
        <CurrencyInput value={amount} onChange={setAmount} type="income" />

        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Từ ví</label>
            <select
              value={fromWalletId}
              onChange={(e) => setFromWalletId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({formatVND(w.balance)})
                </option>
              ))}
            </select>
          </div>

          <div className="pb-2.5 text-slate-400">
            <ArrowRight className="w-4 h-4" />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Đến ví</label>
            <select
              value={toWalletId}
              onChange={(e) => setToWalletId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({formatVND(w.balance)})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Ngày chuyển</label>
            <div
              onClick={handleOpenDatePicker}
              className="relative flex items-center justify-between w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800 bg-white cursor-pointer hover:border-teal-600 tabular-nums"
            >
              <span>{formatDisplayDate(date)}</span>
              <Calendar className="w-4 h-4 text-slate-400" />
              <input
                ref={dateInputRef}
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="sr-only"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-1">Ghi chú</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm transition disabled:opacity-50"
        >
          {submitting ? 'Đang xử lý...' : 'Xác nhận chuyển tiền'}
        </button>
      </form>
    </Modal>
  )
}