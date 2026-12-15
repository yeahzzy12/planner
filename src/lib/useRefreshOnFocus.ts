import { useEffect } from 'react'

/**
 * 다른 기기에서 바꾼 내용을 반영하려고, 앱으로 돌아오면(탭 전환·앱 복귀) 다시 불러온다.
 * 너무 자주 부르지 않도록 30초 간격을 둔다.
 */
export function useRefreshOnFocus(reload: () => void, minIntervalMs = 30_000) {
  useEffect(() => {
    let last = Date.now()
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - last < minIntervalMs) return
      last = Date.now()
      reload()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [reload, minIntervalMs])
}
