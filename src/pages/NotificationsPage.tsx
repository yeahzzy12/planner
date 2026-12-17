import { useCallback, useEffect, useState } from 'react'
import Icon from '../components/Icon'
import CalendarFeedCard from '../features/plan/CalendarFeedCard'
import { db, dbErrorMessage } from '../lib/supabase'
import {
  currentSubscription,
  deviceTimezone,
  disablePush,
  enablePush,
  isIOS,
  pushSupport,
  showTestNotification,
  type PushSupport,
} from '../lib/push'

interface Settings {
  remind_enabled: boolean
  remind_minutes: number
  morning_enabled: boolean
  morning_time: string
  timezone: string
}

const DEFAULTS: Settings = {
  remind_enabled: true,
  remind_minutes: 10,
  morning_enabled: true,
  morning_time: '08:00:00',
  timezone: 'Asia/Seoul',
}

const MINUTE_CHOICES = [0, 5, 10, 15, 30, 60, 120]
const minuteLabel = (m: number) => (m === 0 ? '시작할 때' : m >= 60 ? `${m / 60}시간 전` : `${m}분 전`)

export default function NotificationsPage() {
  const [support, setSupport] = useState<PushSupport | null>(null)
  const [subscribed, setSubscribed] = useState(false)
  const [settings, setSettings] = useState<Settings>(DEFAULTS)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const load = useCallback(async () => {
    const [sup, sub, res] = await Promise.all([
      pushSupport(),
      currentSubscription().catch(() => null),
      db().from('notification_settings').select('remind_enabled, remind_minutes, morning_enabled, morning_time, timezone').maybeSingle(),
    ])
    setSupport(sup)
    setSubscribed(Boolean(sub) && Notification.permission === 'granted')
    if (res.error) setError(dbErrorMessage(res.error.message))
    else if (res.data) setSettings(res.data as Settings)
    setLoading(false)
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 최초 로드
    load()
  }, [load])

  const save = async (patch: Partial<Settings>) => {
    const next = { ...settings, ...patch, timezone: deviceTimezone() }
    setSettings(next)
    setError(null)
    const { error } = await db()
      .from('notification_settings')
      .upsert({ ...next, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    if (error) setError(`저장하지 못했어요: ${dbErrorMessage(error.message)}`)
    else if (Object.keys(patch).length > 0) setSaved(true)
  }

  const turnOn = async () => {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await enablePush()
      await save({}) // 기본 설정 행 만들기
      setSubscribed(true)
      setNotice('이 기기에서 알림을 받아요.')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
    setBusy(false)
  }

  const turnOff = async () => {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await disablePush()
      setSubscribed(false)
      setNotice('이 기기에서 알림을 껐어요.')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
    setBusy(false)
  }

  const test = async () => {
    setError(null)
    try {
      await showTestNotification()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <div className="page">
      <header className="page-header"><h1>알림</h1></header>

      {loading ? (
        <div className="empty">불러오는 중…</div>
      ) : (
        <>
          <section className="card notif-card">
            <div className="notif-device">
              <span className={`notif-icon${subscribed ? ' on' : ''}`}><Icon name="bell" size={22} /></span>
              <div>
                <p className="notif-title">이 기기</p>
                <p className="hint">{subscribed ? '알림을 받고 있어요' : '알림을 받지 않아요'}</p>
              </div>
              {support === 'ok' &&
                (subscribed ? (
                  <button className="btn" onClick={turnOff} disabled={busy}>끄기</button>
                ) : (
                  <button className="btn btn-primary" onClick={turnOn} disabled={busy}>알림 받기</button>
                ))}
            </div>

            {support === 'ios-browser' && (
              <p className="notif-guide">
                아이폰은 <b>홈 화면에 추가한 앱</b>에서만 알림을 받을 수 있어요. Safari 아래쪽 <b>공유 버튼 → 홈 화면에 추가</b>를 누르고,
                홈 화면의 플래너 아이콘으로 열어서 이 화면에 다시 와 주세요. (iOS 16.4 이상)
              </p>
            )}
            {support === 'unsupported' && (
              <p className="notif-guide">이 브라우저는 알림을 지원하지 않아요. {isIOS() ? 'iOS를 16.4 이상으로 업데이트해 주세요.' : 'Chrome 이나 Edge 로 열어 주세요.'}</p>
            )}
            {support === 'no-sw' && <p className="notif-guide">알림은 배포된 주소(또는 npm run preview)에서만 동작해요. 개발 서버에서는 꺼져 있어요.</p>}
            {support === 'no-key' && (
              <p className="notif-guide">알림 서버 설정이 아직 안 됐어요. 환경 변수 VITE_VAPID_PUBLIC_KEY 를 넣어 주세요 (README 의 알림 설정).</p>
            )}
            {subscribed && (
              <button className="link" onClick={test}>테스트 알림 보내기</button>
            )}
            {notice && <p className="hint" style={{ color: 'var(--accent)' }}>{notice}</p>}
            {error && <p className="form-error">{error}</p>}
          </section>

          <section className="card notif-card">
            <label className="notif-row">
              <div>
                <p className="notif-title">일정 시작 전 알림</p>
                <p className="hint">시간이 정해진 할일 · 습관 · 목표</p>
              </div>
              <input type="checkbox" className="switch" checked={settings.remind_enabled} onChange={(e) => save({ remind_enabled: e.target.checked })} />
            </label>
            {settings.remind_enabled && (
              <div className="notif-sub">
                <span>언제</span>
                <select value={settings.remind_minutes} onChange={(e) => save({ remind_minutes: Number(e.target.value) })}>
                  {MINUTE_CHOICES.map((m) => <option key={m} value={m}>{minuteLabel(m)}</option>)}
                </select>
              </div>
            )}
          </section>

          <section className="card notif-card">
            <label className="notif-row">
              <div>
                <p className="notif-title">아침 요약</p>
                <p className="hint">오늘 일정 수와 밀린 할일 (일정이 없는 날은 보내지 않아요)</p>
              </div>
              <input type="checkbox" className="switch" checked={settings.morning_enabled} onChange={(e) => save({ morning_enabled: e.target.checked })} />
            </label>
            {settings.morning_enabled && (
              <div className="notif-sub">
                <span>시각</span>
                <input
                  type="time"
                  value={settings.morning_time.slice(0, 5)}
                  onChange={(e) => e.target.value && save({ morning_time: `${e.target.value}:00` })}
                />
              </div>
            )}
          </section>

          {saved && <p className="saved-notice" role="status">저장됐어요. 다시 설치하거나 알림 받기를 누르지 않아도 다음 알림부터 바로 적용돼요.</p>}
          <p className="hint" style={{ textAlign: 'center' }}>
            설정은 모든 기기에 같이 적용돼요. 서버가 1분마다 설정을 다시 읽어서 알림을 보내며, 휴대폰 상태에 따라 조금 늦을 수 있어요.
          </p>

          <CalendarFeedCard />
        </>
      )}
    </div>
  )
}
