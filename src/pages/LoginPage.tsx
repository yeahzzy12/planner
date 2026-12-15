import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/authContext'

type Mode = 'signin' | 'signup'

export default function LoginPage() {
  const { signIn, signUp } = useAuth()
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setNotice(null)
    if (mode === 'signin') {
      const err = await signIn(email.trim(), password)
      if (err) setError(err)
    } else {
      const { error: err, needsConfirm } = await signUp(email.trim(), password)
      if (err) setError(err)
      else if (needsConfirm) {
        setNotice('인증 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.')
        setMode('signin')
      }
    }
    setBusy(false)
  }

  function switchMode(next: Mode) {
    setMode(next)
    setError(null)
    setNotice(null)
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={onSubmit}>
        <div className="auth-brand">
          <span className="brand-mark" aria-hidden>●</span> 플래너
        </div>
        <h1>{mode === 'signin' ? '로그인' : '회원가입'}</h1>

        <label className="field">
          <span>이메일</span>
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label className="field">
          <span>비밀번호</span>
          <input
            type="password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {mode === 'signup' && <small className="hint">6자 이상</small>}
        </label>

        {error && <p className="form-error" role="alert">{error}</p>}
        {notice && <p className="form-notice">{notice}</p>}

        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? '잠시만요…' : mode === 'signin' ? '로그인' : '가입하기'}
        </button>

        <p className="auth-switch">
          {mode === 'signin' ? (
            <>계정이 없나요? <button type="button" className="link" onClick={() => switchMode('signup')}>회원가입</button></>
          ) : (
            <>이미 계정이 있나요? <button type="button" className="link" onClick={() => switchMode('signin')}>로그인</button></>
          )}
        </p>
      </form>
    </div>
  )
}
