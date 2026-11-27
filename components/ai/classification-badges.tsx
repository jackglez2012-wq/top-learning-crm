import { Badge } from '@/components/ui'

/** Muestra una clasificación "intención, idioma, sentimiento" como badges. */
export function ClassificationBadges({ value }: { value?: string | null }) {
  const parts = (value ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)

  if (parts.length === 0) return <Badge tone="neutral">Sin clasificar</Badge>

  return (
    <div className="flex flex-wrap gap-2">
      {parts.map((part, index) => (
        <Badge key={`${part}-${index}`} tone={index === 0 ? 'blue' : index === 2 ? 'orange' : 'neutral'}>
          {part}
        </Badge>
      ))}
    </div>
  )
}
