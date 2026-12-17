import { useEffect, useState } from 'react'
import { db, dbErrorMessage, supabaseUrl } from '../../lib/supabase'
import widgetSource from './scriptable/plannerMonthWidget.js?raw'

/** 무작위 토큰 (hex 48자) */
function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** 할일을 아이폰 캘린더(구독)로 보기 — 캘린더 위젯에 할일이 나온다 */
export default function CalendarFeedCard() {
  const [token, setToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState<'url' | 'script' | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)

  useEffect(() => {
    db()
      .from('calendar_feeds')
      .select('token')
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) setError(dbErrorMessage(error.message))
        else setToken((data?.token as string | undefined) ?? null)
        setLoading(false)
      })
  }, [])

  const feedPath = token ? `${supabaseUrl.replace(/^https?:\/\//, '')}/functions/v1/calendar-feed?token=${token}` : ''
  const webcalUrl = `webcal://${feedPath}`
  const httpsUrl = `https://${feedPath}`

  const issue = async () => {
    setBusy(true)
    setError(null)
    const t = newToken()
    const { error } = await db().from('calendar_feeds').upsert({ token: t }, { onConflict: 'user_id' })
    if (error) setError(`만들지 못했어요: ${dbErrorMessage(error.message)}`)
    else setToken(t)
    setConfirmReset(false)
    setBusy(false)
  }

  const turnOff = async () => {
    setBusy(true)
    setError(null)
    const { error } = await db().from('calendar_feeds').delete().not('user_id', 'is', null)
    if (error) setError(`끄지 못했어요: ${dbErrorMessage(error.message)}`)
    else setToken(null)
    setConfirmReset(false)
    setBusy(false)
  }

  const copy = async (what: 'url' | 'script') => {
    const value =
      what === 'url'
        ? httpsUrl
        : widgetSource
            .replace("'__FEED_URL__'", JSON.stringify(`${httpsUrl}&format=json`))
            .replace("'__APP_URL__'", JSON.stringify(window.location.origin))
    try {
      await navigator.clipboard.writeText(value)
      setCopied(what)
      setTimeout(() => setCopied(null), 2000)
    } catch {
      setError('복사하지 못했어요. 잠시 후 다시 눌러 주세요.')
    }
  }

  return (
    <section className="card notif-card">
      <div>
        <p className="notif-title">아이폰 위젯으로 할일 보기</p>
        <p className="hint">완료하지 않은 할일을 홈 화면 위젯으로 봐요. 먼저 나만의 주소(토큰)를 만들어요.</p>
      </div>

      {loading ? (
        <p className="hint">불러오는 중…</p>
      ) : !token ? (
        <button className="btn btn-primary" onClick={issue} disabled={busy}>위젯 주소 만들기</button>
      ) : (
        <>
          <div className="feed-option">
            <p className="notif-title">한 달 보기 위젯 (추천)</p>
            <p className="hint">무료 앱 Scriptable 로 달력 모양 위젯을 만들어요. 태그 색 그대로 할일이 막대로 보여요.</p>
            <button className="btn btn-primary" onClick={() => copy('script')}>{copied === 'script' ? '복사됐어요' : 'Scriptable 스크립트 복사'}</button>
            <ol className="notif-guide feed-steps">
              <li>앱스토어에서 <b>Scriptable</b>(무료)을 설치해요.</li>
              <li>위 버튼으로 스크립트를 복사하고, Scriptable 에서 오른쪽 위 <b>+</b> → 붙여넣기 → 위쪽 제목을 <b>플래너 달력</b>으로 바꾸고 <b>Done</b>.</li>
              <li>홈 화면을 길게 누르고 <b>편집 → 위젯 추가 → Scriptable</b>에서 <b>가장 큰 크기</b>를 추가해요.</li>
              <li>추가된 위젯을 길게 누르고 <b>위젯 편집 → Script</b>에서 <b>플래너 달력</b>을 골라요.</li>
            </ol>
          </div>

          <div className="feed-option">
            <p className="notif-title">아이폰 기본 캘린더에 구독</p>
            <p className="hint">아이폰 캘린더 앱과 기본 캘린더 위젯(목록형)에 "플래너 할일"로 나와요.</p>
            <div className="feed-actions">
              <a className="btn" href={webcalUrl}>아이폰 캘린더에 추가</a>
              <button className="btn" onClick={() => copy('url')}>{copied === 'url' ? '복사됐어요' : '주소 복사'}</button>
            </div>
          </div>
          <p className="hint">
            위젯은 아이폰이 정한 간격(보통 15분~1시간)으로 새로 그려져서 반영이 조금 늦을 수 있어요. 위젯에서는 보기만 되고, 완료 체크는 플래너 앱에서 해 주세요. 완료한 할일은 위젯에서 빠져요.
          </p>
          {confirmReset ? (
            <div className="feed-actions">
              <span className="hint">예전 주소로 한 구독은 더 이상 안 돼요.</span>
              <button className="btn" onClick={issue} disabled={busy}>새 주소 만들기</button>
              <button className="btn btn-danger" onClick={turnOff} disabled={busy}>구독 끄기</button>
              <button className="link" onClick={() => setConfirmReset(false)}>취소</button>
            </div>
          ) : (
            <button className="link" onClick={() => setConfirmReset(true)}>주소 바꾸기 · 끄기 (위젯·구독 모두 다시 설정해야 해요)</button>
          )}
        </>
      )}
      {error && <p className="form-error">{error}</p>}
    </section>
  )
}
