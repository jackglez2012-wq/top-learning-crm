'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Select, Textarea } from '@/components/ui'
import { ARTICLE_STATUSES, STATUS_LABELS } from '@/lib/constants'
import { Markdown } from '@/components/help/markdown'
import type { ArticleView } from '@/services/help'

export function ArticleEditor({ article, collections }: { article: ArticleView; collections: Array<{ id: string; name: string }> }) {
  const router = useRouter()
  const [title, setTitle] = useState(article.title)
  const [slug, setSlug] = useState(article.slug)
  const [excerpt, setExcerpt] = useState(article.excerpt ?? '')
  const [body, setBody] = useState(article.body)
  const [status, setStatus] = useState(article.status)
  const [locale, setLocale] = useState(article.locale)
  const [collectionId, setCollectionId] = useState(article.collectionId ?? '')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function save(nextStatus?: string) {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch(`/api/articles/${article.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          slug,
          excerpt: excerpt || null,
          body,
          status: nextStatus ?? status,
          locale,
          collectionId: collectionId || null,
        }),
      })
      const payload = (await response.json()) as { error?: { message?: string } }
      if (!response.ok) throw new Error(payload.error?.message ?? 'No se pudo guardar')
      if (nextStatus) setStatus(nextStatus)
      setMessage('Cambios guardados correctamente.')
      router.refresh()
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Error inesperado')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!window.confirm('¿Eliminar este artículo? Esta acción no se puede deshacer.')) return
    setBusy(true)
    try {
      const response = await fetch(`/api/articles/${article.id}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('No se pudo eliminar el artículo')
      router.push('/help')
      router.refresh()
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Error inesperado')
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => save()} disabled={busy}>Guardar</Button>
        <Button variant="secondary" onClick={() => save('PUBLISHED')} disabled={busy}>Publicar</Button>
        <Button variant="ghost" onClick={() => save('DRAFT')} disabled={busy}>Pasar a borrador</Button>
        <Button variant="danger" onClick={remove} disabled={busy}>Eliminar</Button>
        <Badge tone={status === 'PUBLISHED' ? 'green' : status === 'ARCHIVED' ? 'red' : 'neutral'}>
          {STATUS_LABELS[status] ?? status}
        </Badge>
      </div>

      {message && <p className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-ink-soft">{message}</p>}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Contenido</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
              Título
              <Input value={title} onChange={(event) => setTitle(event.target.value)} />
            </label>
            <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
              Slug
              <Input value={slug} onChange={(event) => setSlug(event.target.value)} />
            </label>
            <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
              Resumen
              <Input value={excerpt} onChange={(event) => setExcerpt(event.target.value)} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
                Colección
                <Select value={collectionId} onChange={(event) => setCollectionId(event.target.value)}>
                  <option value="">Sin colección</option>
                  {collections.map((collection) => (
                    <option key={collection.id} value={collection.id}>{collection.name}</option>
                  ))}
                </Select>
              </label>
              <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
                Estado
                <Select value={status} onChange={(event) => setStatus(event.target.value)}>
                  {ARTICLE_STATUSES.map((value) => (
                    <option key={value} value={value}>{STATUS_LABELS[value]}</option>
                  ))}
                </Select>
              </label>
            </div>
            <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
              Idioma
              <Input value={locale} onChange={(event) => setLocale(event.target.value)} maxLength={10} />
            </label>
            <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
              Cuerpo (Markdown)
              <Textarea value={body} onChange={(event) => setBody(event.target.value)} rows={18} className="font-mono" />
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Vista previa</CardTitle></CardHeader>
          <CardContent>
            <Markdown content={body} />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
