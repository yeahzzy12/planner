import { chipStyle } from '../lib/colors'

export default function TagChip({ name, color }: { name: string; color: string }) {
  return (
    <span className="tag-chip" style={chipStyle(color)}>
      <span className="tag-dot" style={{ background: color }} />
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
    </span>
  )
}
