'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Select, Textarea } from '@/components/ui'
import { formatDate } from '@/lib/utils'
import type { ArticleView, CollectionView } from '@/services/help'

export function CollectionManager({
  collection,
  articles,
  collections,
}: {
  collection: CollectionView
  articles: ArticleView[]
  collections: CollectionView[]
}) {
  const router = useRouter()
  const [name, setName] = useState(collection.name)
  const [description, setDescription] = useState(collection.description ?? '')
  const [parentId, setParentId] = useState(collection.parentId ?? '')
  const [position, setPosition] = useState(collection.position)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch(`/api/collections/${collection.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          description: description || null,
          parentId: parentId || null,
          position,
        }),
      })
      const payload = (await response.json()) as { error?: { message?: string } }
      if (!response.ok) throw new Error(payload.error?.message ?? 'No se pudo guardar')
      setMessage('Colección actualizada.')
      router.refresh()
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Error inesperado')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!window.confirm('¿Eliminar esta colección? Los artículos quedarán sin colección.')) return
    setBusy(true)
    try {
      const response = await fetch(`/api/collections/${collection.id}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('No se pudo eliminar la colección')
      router.push('/help')
      router.refresh()
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Error inesperado')
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Datos de la colección</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
            Nombre
            <Input value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
            Descripción
            <Textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={3} />
          </label>
          <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
            Colección padre
            <Select value={parentId} onChange={(event) => setParentId(event.target.value)}>
              <option value="">Colección raíz</option>
              {collections
                .filter((item) => item.id !== collection.id)
                .map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
            </Select>
          </label>
          <label className="block text-xs font-medium uppercase tracking-wide text-ink-muted">
            Posición
            <Input type="number" min={0} value={position} onChange={(event) => setPosition(Number(event.target.value))} />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button onClick={save} disabled={busy}>Guardar</Button>
            <Button variant="danger" onClick={remove} disabled={busy}>Eliminar</Button>
          </div>
          {message && <p className="text-sm text-ink-soft">{message}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Artículos de esta colección</CardTitle></CardHeader>
        <CardContent>
          {articles.length === 0 ? (
            <p className="text-sm text-ink-muted">No hay artículos en esta colección.</p>
          ) : (
            <ul className="divide-y divide-neutral-200">
              {articles.map((article) => (
                <li key={article.id} className="flex items-center justify-between gap-3 py-2">
                  <Link href={`/help/articles/${article.id}`} className="text-sm font-medium text-ink hover:text-accent">
                    {article.title}
                  </Link>
                  <span className="text-xs text-ink-muted">{formatDate(article.updatedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
