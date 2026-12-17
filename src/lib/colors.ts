import type { CSSProperties } from 'react'

/** 태그 색상 기본 팔레트 (선명도·명도를 맞춘 12색) */
export const TAG_PALETTE = [
  '#E5484D', '#F76B15', '#F5B400', '#46A758', '#12A594', '#00A2C7',
  '#3E63DD', '#6E56CF', '#AB4ABA', '#D6409F', '#8D6E63', '#6B7280',
]

export function isHexColor(v: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(v)
}

/** 태그 칩: 연한 배경 + 진한 점 */
export function chipStyle(color: string): CSSProperties {
  return { background: `${color}1f`, color: 'var(--text)' }
}

/** 배경색 위에 읽기 좋은 글자색 (밝은 배경 → 검정, 어두운 배경 → 흰색) */
export function textOn(color: string): string {
  if (!isHexColor(color)) return '#fff'
  const n = parseInt(color.slice(1), 16)
  const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)
  return lum > 160 ? '#1c1c1e' : '#fff'
}
