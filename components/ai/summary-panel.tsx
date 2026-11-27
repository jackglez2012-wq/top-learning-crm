import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui'

export function SummaryPanel({ summary, emptyLabel = 'Sin resumen disponible.' }: { summary?: string | null; emptyLabel?: string }) {
  return (
    <Card>
      <CardHeader><CardTitle>Resumen</CardTitle></CardHeader>
      <CardContent>
        {summary ? (
          <div className="whitespace-pre-wrap text-sm leading-6 text-ink-soft">{summary}</div>
        ) : (
          <p className="text-sm text-ink-muted">{emptyLabel}</p>
        )}
      </CardContent>
    </Card>
  )
}
