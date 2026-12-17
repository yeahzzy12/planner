import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Project URL 은 https://xxxx.supabase.co 까지만. 실수로 붙인 /rest/v1 같은 경로는 잘라낸다.
const rawUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const url = rawUrl?.trim().replace(/\/(rest|auth)\/v1\/?$/, '').replace(/\/+$/, '')
// Publishable key 권장. 예전 방식의 anon key(VITE_SUPABASE_ANON_KEY)도 동작한다.
const anonKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY) as
  | string
  | undefined

export const isSupabaseConfigured = Boolean(url && anonKey)

/** 환경 변수가 없으면 null — 앱은 설정 안내 화면을 보여준다. */
/** https://xxxx.supabase.co (끝 / 없음) */
export const supabaseUrl = url ?? ''

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url!, anonKey!)
  : null

export function db(): SupabaseClient {
  if (!supabase) throw new Error('Supabase가 설정되지 않았습니다.')
  return supabase
}

/** 자주 겪는 DB 오류를 알아보기 쉬운 안내로 바꾼다 */
export function dbErrorMessage(message: string): string {
  if (/permission denied for (table|schema)/i.test(message)) {
    return 'DB 권한이 없어요. Supabase SQL Editor 에서 supabase/migrations/0003_grants.sql 을 실행해 주세요.'
  }
  if (/relation .* does not exist|Could not find the table/i.test(message)) {
    return 'DB 테이블이 없어요. supabase/migrations 의 SQL 을 번호 순서대로 실행해 주세요.'
  }
  return message
}
