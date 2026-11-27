'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Select, Textarea } from '@/components/ui'
import { STATUS_LABELS } from '@/lib/constants'
import { formatDate } from '@/lib/utils'
import type { ArticleView, CollectionView } from '@/services/help'

function toneFor(status: string): 'green' | 'neutral' | 'red' {
  if (status === 'PUBLISHED') return 'green'
  if (status === 'ARCHIVED') return 'red'
  return 'neutral'
}

export function HelpManager({ articles, collections }: { articles: ArticleView[]; collections: CollectionView[] }) {
  const router = useRouter()
  const [creating, setCreating] = useState<'article' | 'collection' | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function send(url: string, method: 'POST' | 'PATCH' | 'DELETE', body?: Record<string, unknown>) {
    const response = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
    const payload = (await response.json()) as { error?: { message?: string } }
    if (!response.ok) throw new Error(payload.error?.message ?? 'No se pudo completar la acción')
  }

  async function createArticle(formData: FormData) {
    setBusy(true)
    setError('')
    try {
      await send('/api/articles', 'POST', {
        title: String(formData.get('title') ?? ''),
        body: String(formData.get('body') ?? ''),
        excerpt: String(formData.get('excerpt') ?? '') || null,
        collectionId: String(formData.get('collectionId') ?? '') || null,
      })
      setCreating(null)
      router.refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Error inesperado')
    } finally {
      setBusy(false)
    }
  }

  async function createCollection(formData: FormData) {
    setBusy(true)
    setError('')
    try {
      await send('/api/collections', 'POST', {
        name: String(formData.get('name') ?? ''),
        description: String(formData.get('description') ?? '') || null,
        parentId: String(formData.get('parentId') ?? '') || null,
      })
      setCreating(null)
      router.refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Error inesperado')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setCreating(creating === 'article' ? null : 'article')}>Nuevo artículo</Button>
        <Button variant="secondary" onClick={() => setCreating(creating === 'collection' ? null : 'collection')}>
          Nueva colección
        </Button>
      </div>

      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {creating === 'article' && (
        <Card>
          <CardHeader><CardTitle>Nuevo artículo</CardTitle></CardHeader>
          <CardContent>
            <form action={createArticle} className="grid gap-3">
              <Input name="title" placeholder="Título" required />
              <Input name="excerpt" placeholder="Resumen (opcional)" />
              <Select name="collectionId" defaultValue="">
                <option value="">Sin colección</option>
                {collections.map((collection) => (
                  <option key={collection.id} value={collection.id}>{collection.name}</option>
                ))}
              </Select>
              <Textarea name="body" placeholder="Contenido en Markdown" rows={8} required />
              <div className="flex gap-2">
                <Button type="submit" disabled={busy}>Crear borrador</Button>
                <Button type="button" variant="ghost" onClick={() => setCreating(null)}>Cancelar</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {creating === 'collection' && (
        <Card>
          <CardHeader><CardTitle>Nueva colección</CardTitle></CardHeader>
          <CardContent>
            <form action={createCollection} className="grid gap-3">
              <Input name="name" placeholder="Nombre de la colección" required />
              <Input name="description" placeholder="Descripción (opcional)" />
              <Select name="parentId" defaultValue="">
                <option value="">Colección raíz</option>
                {collections.map((collection) => (
                  <option key={collection.id} value={collection.id}>{collection.name}</option>
                ))}
              </Select>
              <div className="flex gap-2">
                <Button type="submit" disabled={busy}>Crear colección</Button>
                <Button type="button" variant="ghost" onClick={() => setCreating(null)}>Cancelar</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader><CardTitle>Colecciones</CardTitle></CardHeader>
          <CardContent>
            {collections.length === 0 ? (
              <p className="text-sm text-ink-muted">Todavía no hay colecciones.</p>
            ) : (
              <ul className="divide-y divide-neutral-200">
                {collections.map((collection) => (
                  <li key={collection.id} className="py-2">
                    <Link href={`/help/collections/${collection.id}`} className="text-sm font-medium text-ink hover:text-accent">
                      {collection.name}
                    </Link>
                    <p className="text-xs text-ink-muted">{collection.articleCount} artículos</p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Artículos</CardTitle></CardHeader>
          <CardContent>
            {articles.length === 0 ? (
              <p className="text-sm text-ink-muted">Todavía no hay artículos.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-neutral-200 text-xs uppercase tracking-wide text-ink-muted">
                    <tr>
                      <th className="py-2 pr-3">Título</th>
                      <th className="py-2 pr-3">Estado</th>
                      <th className="py-2 pr-3">Colección</th>
                      <th className="py-2">Actualizado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {articles.map((article) => (
                      <tr key={article.id}>
                        <td className="py-2 pr-3">
                          <Link href={`/help/articles/${article.id}`} className="font-medium text-ink hover:text-accent">
                            {article.title}
                          </Link>
                        </td>
                        <td className="py-2 pr-3"><Badge tone={toneFor(article.status)}>{STATUS_LABELS[article.status] ?? article.status}</Badge></td>
                        <td className="py-2 pr-3 text-ink-muted">{article.collectionName ?? '—'}</td>
                        <td className="py-2 text-ink-muted">{formatDate(article.updatedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
