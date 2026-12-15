import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icon'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
}

/** 열린 다이얼로그 순서 — Esc 는 맨 위 것만 닫는다 (다이얼로그 위에 다이얼로그를 띄울 때) */
const stack: symbol[] = []

export default function Dialog({ title, onClose, children }: Props) {
  const id = useRef(Symbol('dialog'))
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const me = id.current
    stack.push(me)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stack[stack.length - 1] === me) closeRef.current()
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      stack.splice(stack.indexOf(me), 1)
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [])

  // body 로 포털 — 다이얼로그 안의 다이얼로그가 바깥 <form> 안에 중첩되지 않도록
  return createPortal(
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={title}>
        <div className="dialog-header">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label="닫기" onClick={onClose}><Icon name="close" /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}
