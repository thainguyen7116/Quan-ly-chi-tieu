/**
 * ============================================================================
 * usePwaInstall.js — Hook nhận diện môi trường & kích hoạt cài đặt App (PWA)
 * ============================================================================
 * Luồng hoạt động:
 *  - Bắt sự kiện `beforeinstallprompt` ở mức toàn cục (`window`) để không bị lỡ
 *    ngay cả khi sự kiện bắn ra trước lúc component con mount.
 *  - Nhận diện trạng thái đang mở bằng App độc lập (`isStandalone`) để tự ẩn nút cài.
 *  - Nhận diện thiết bị iOS (`isIOS`) để ưu tiên mở tab hướng dẫn Safari 3 bước.
 *  - Cung cấp `triggerInstall()` gọi hộp thoại cài đặt gốc 1 chạm trên Android / PC.
 */

import { useEffect, useState } from 'react'

// Lưu giữ sự kiện beforeinstallprompt dùng chung giữa các trang (Login, Settings...)
let deferredPromptEvent = null
const listeners = new Set()

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredPromptEvent = e
    listeners.forEach((fn) => fn(deferredPromptEvent))
  })

  window.addEventListener('appinstalled', () => {
    deferredPromptEvent = null
    listeners.forEach((fn) => fn(null))
  })
}

function detectStandalone() {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
    window.navigator?.standalone === true
  )
}

function detectIOS() {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  const isAppleMobile = /iPad|iPhone|iPod/.test(ua)
  const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
  return isAppleMobile || isIPadOS
}

export function usePwaInstall() {
  const [promptEvent, setPromptEvent] = useState(deferredPromptEvent)
  const [isStandalone, setIsStandalone] = useState(detectStandalone)
  const isIOS = detectIOS()

  useEffect(() => {
    const onPromptChange = (ev) => setPromptEvent(ev)
    listeners.add(onPromptChange)

    const mq = window.matchMedia?.('(display-mode: standalone)')
    const onDisplayChange = (e) => {
      if (e.matches) setIsStandalone(true)
    }
    mq?.addEventListener?.('change', onDisplayChange)

    return () => {
      listeners.delete(onPromptChange)
      mq?.removeEventListener?.('change', onDisplayChange)
    }
  }, [])

  const triggerInstall = async () => {
    if (!promptEvent) return 'manual'
    promptEvent.prompt()
    const choice = await promptEvent.userChoice
    if (choice?.outcome === 'accepted') {
      deferredPromptEvent = null
      setPromptEvent(null)
      setIsStandalone(true)
      return 'accepted'
    }
    return 'dismissed'
  }

  return {
    isStandalone,
    isIOS,
    canPromptInstall: Boolean(promptEvent) && !isStandalone,
    triggerInstall,
  }
}
