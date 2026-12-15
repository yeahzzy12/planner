import { db } from './supabase'

/** Web Push 공개 키 (VAPID). 비공개 키는 서버(Supabase 비밀값)에만 둔다. */
export const VAPID_PUBLIC_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim() ?? ''

export type PushSupport =
  | 'ok'
  | 'no-key' // VITE_VAPID_PUBLIC_KEY 가 없음
  | 'ios-browser' // 아이폰 Safari 탭 — 홈 화면에 추가해야 함
  | 'unsupported' // 이 브라우저는 알림 불가
  | 'no-sw' // 개발 서버 등 서비스 워커가 없음

export const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

export async function pushSupport(): Promise<PushSupport> {
  if (!VAPID_PUBLIC_KEY) return 'no-key'
  if (isIOS() && !isStandalone()) return 'ios-browser'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  const reg = await navigator.serviceWorker.getRegistration()
  return reg ? 'ok' : 'no-sw'
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4)
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

async function registration() {
  const reg = await navigator.serviceWorker.getRegistration()
  if (!reg) throw new Error('서비스 워커가 없어요. 배포된 주소에서 열어 주세요.')
  return reg
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) ?? null
}

/** 이 기기에서 알림 받기. 버튼을 누른 직후에 불러야 한다 (아이폰은 권한 창 조건) */
export async function enablePush(): Promise<void> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    throw new Error(
      permission === 'denied'
        ? '알림이 차단돼 있어요. 휴대폰 설정에서 이 앱(또는 브라우저)의 알림을 허용해 주세요.'
        : '알림 권한을 허용해야 받을 수 있어요.',
    )
  }
  const reg = await registration()
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }))
  const json = sub.toJSON()
  const { error } = await db()
    .from('push_subscriptions')
    .upsert(
      { endpoint: sub.endpoint, p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '', user_agent: navigator.userAgent.slice(0, 200) },
      { onConflict: 'endpoint' },
    )
  if (error) throw new Error(`알림 등록에 실패했어요: ${error.message}`)
  await saveTimezone()
}

/** 이 기기 알림 끄기 (로그아웃할 때도 부른다) */
export async function disablePush(): Promise<void> {
  const sub = await currentSubscription()
  if (!sub) return
  await db().from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}

export const deviceTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Seoul'

/** 알림 시각 계산에 쓰는 시간대를 이 기기 기준으로 저장 */
export async function saveTimezone(): Promise<void> {
  await db().from('notification_settings').upsert({ timezone: deviceTimezone(), updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
}

/** 서버를 거치지 않는 확인용 알림 */
export async function showTestNotification(): Promise<void> {
  const reg = await registration()
  await reg.showNotification('플래너 알림 테스트', {
    body: '이렇게 알림이 와요.',
    icon: '/pwa-192x192.png',
    badge: '/pwa-64x64.png',
    tag: 'test',
  })
}
