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
