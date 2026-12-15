import { useState, type FormEvent } from 'react'
import Dialog from '../../components/Dialog'
import TagChip from '../../components/TagChip'
import Icon from '../../components/Icon'
import ConfirmBox from '../../components/ConfirmBox'
import { TAG_PALETTE, isHexColor } from '../../lib/colors'
import type { Tag } from '../../lib/types'
import { useTags } from './tagsContext'

interface Props {
  tag: Tag | null // null = 새 태그
  onSave: (name: string, color: string) => Promise<string | null>
  onDelete?: () => Promise<string | null>
  onClose: () => void
}

export default function TagEditor({ tag, onSave, onDelete, onClose }: Props) {
  const [name, setName] = useState(tag?.name ?? '')
  const { tags } = useTags()
  // 새 태그는 아직 안 쓴 색부터 골라 둔다
  const [color, setColor] = useState(
    () => tag?.color ?? TAG_PALETTE.find((c) => !tags.some((t) => t.color.toUpperCase() === c)) ?? TAG_PALETTE[6],
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const isCustom = !TAG_PALETTE.includes(color.toUpperCase())

  async function submit(e: FormEvent) {
    e.preventDefault()
    e.stopPropagation() // 포털이어도 React 이벤트는 바깥 폼으로 전파되므로 막는다
    const trimmed = name.trim()
    if (!trimmed) return setError('태그 이름을 입력해 주세요.')
    if (!isHexColor(color)) return setError('색상을 골라 주세요.')
    setBusy(true)
    const err = await onSave(trimmed, color.toUpperCase())
    setBusy(false)
    if (err) setError(err)
    else onClose()
  }

  async function remove() {
    if (!onDelete) return
    setBusy(true)
    const err = await onDelete()
    setBusy(false)
    if (err) setError(err)
    else onClose()
  }

  return (
    <Dialog title={tag ? '태그 수정' : '새 태그'} onClose={onClose}>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <label className="field">
          <span>이름</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} autoFocus placeholder="예: 공부, 운동, 회사" />
        </label>

        <div className="field">
          <span>색상</span>
          <div className="swatches" role="group" aria-label="색상 선택">
            {TAG_PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                className="swatch"
                style={{ background: c }}
                aria-label={c}
                aria-pressed={color.toUpperCase() === c}
                onClick={() => setColor(c)}
              />
            ))}
            <label className="swatch swatch-custom" aria-pressed={isCustom} title="직접 고르기"
              style={isCustom ? { background: color } : undefined}>
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="직접 고르기" />
            </label>
          </div>
        </div>

        <div className="field">
          <span>미리보기</span>
          <div className="tag-preview"><TagChip name={name.trim() || '태그 이름'} color={color} /></div>
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}

        {confirmDelete ? (
          <ConfirmBox
            message="이 태그를 삭제할까요? 항목에서도 태그가 빠지고, 되돌릴 수 없어요."
            busy={busy}
            onConfirm={remove}
            onCancel={() => setConfirmDelete(false)}
          />
        ) : (
          <div className="dialog-actions">
            {onDelete && (
              <button type="button" className="btn btn-danger btn-ghost" onClick={() => setConfirmDelete(true)} disabled={busy}>
                <Icon name="trash" size={18} /> 삭제
              </button>
            )}
            <span className="spacer" />
            <button type="button" className="btn" onClick={onClose} disabled={busy}>취소</button>
            <button className="btn btn-primary" disabled={busy}>{busy ? '저장 중…' : '저장'}</button>
          </div>
        )}
      </form>
    </Dialog>
  )
}
