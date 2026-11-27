import { type TagDto } from './types'

export function TagBadge({ tag }: { tag: TagDto }) {
  return (
    <span
      className="inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium"
      style={{ color: tag.color, borderColor: tag.color }}
    >
      {tag.name}
    </span>
  )
}
