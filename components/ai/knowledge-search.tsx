'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Button, Card, CardContent, CardHeader, CardTitle, Input } from '@/components/ui'

interface SearchChunk {
  id: string
  articleId: string
  articleTitle: string
  articleSlug: string
  chunkIndex: number
  content: string
  score: number
}

interface SearchResponse {
  chunks: SearchChunk[]
  answer: string
  provider: string
  enabled: boolean
}

export function KnowledgeSearch() {
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<SearchResponse | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function search(formData: FormData) {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/ai/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: String(formData.get('query') ?? '') }),
      })
      const payload = (await response.json()) as { data?: SearchResponse; error?: { message?: string } }
      if (!response.ok || !payload.data) throw new Error(payload.error?.message ?? 'No se pudo buscar')
      setResult(payload.data)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Error inesperado')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader><CardTitle>Probar el centro de conocimiento</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <form action={search} className="flex gap-2">
          <Input name="query" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="¿Qué quieres saber?" required />
          <Button type="submit" disabled={busy}>Buscar</Button>
        </form>
        {error && <p className="text-sm text-red-600">{error}</p>}
        {result && (
          <div className="space-y-3">
            <div className="rounded-lg bg-neutral-100 p-3 text-sm text-ink-soft">
              <p className="mb-1 text-xs uppercase tracking-wide text-ink-muted">Respuesta sugerida · {result.provider}</p>
              <p className="whitespace-pre-wrap">{result.answer}</p>
            </div>
            {result.chunks.length === 0 ? (
              <p className="text-sm text-ink-muted">No se encontraron fragmentos relevantes.</p>
            ) : (
              <ul className="divide-y divide-neutral-200">
                {result.chunks.map((chunk) => (
                  <li key={chunk.id} className="py-2">
                    <Link href={`/help/articles/${chunk.articleId}`} className="text-sm font-medium text-ink hover:text-accent">
                      {chunk.articleTitle}
                    </Link>
                    <p className="line-clamp-2 text-xs text-ink-muted">{chunk.content}</p>
                    <p className="text-xs text-accent">Relevancia {chunk.score}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
