/** 태그 필터에서 '태그 없음'을 뜻하는 값 */
export const NO_TAG = 'none'

/** 필터가 비어 있으면 전체, 아니면 고른 태그 중 하나라도 붙은 항목 */
export function matchesTagFilter(tagIds: string[], filter: string[]): boolean {
  if (filter.length === 0) return true
  if (tagIds.length === 0) return filter.includes(NO_TAG)
  return tagIds.some((id) => filter.includes(id))
}
