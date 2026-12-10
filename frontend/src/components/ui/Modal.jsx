import { X } from 'lucide-react'

export default function Modal({ isOpen, onClose, title, children, maxWidthClass = 'sm:max-w-md' }) {
  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 dark:bg-black/65 backdrop-blur-[2px] p-0 sm:p-4">
      <div className={`bg-white dark:bg-[#141E1B] w-full ${maxWidthClass} rounded-t-2xl sm:rounded-2xl border border-[#DCECE3] dark:border-[#253630] shadow-2xl max-h-[92vh] flex flex-col`}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#ECF4EF] dark:border-[#1E2D28]">
          <h3 className="text-lg font-bold text-[#182920] dark:text-[#E7F0EC]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1D2C27] hover:text-slate-600 dark:hover:text-[#E7F0EC]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  )
}