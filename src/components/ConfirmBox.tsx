interface Props {
  message: string
  confirmLabel?: string
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** 다이얼로그 안에서 쓰는 삭제 확인 상자 */
export default function ConfirmBox({ message, confirmLabel = '삭제', busy, onConfirm, onCancel }: Props) {
  return (
    <div className="form-error" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <span>{message}</span>
      <div className="dialog-actions">
        <span className="spacer" />
        <button type="button" className="btn" onClick={onCancel} disabled={busy}>취소</button>
        <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={busy}>{confirmLabel}</button>
      </div>
    </div>
  )
}
