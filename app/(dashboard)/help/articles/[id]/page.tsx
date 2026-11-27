import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireUser } from '@/lib/auth'
import { ArticleEditor } from '@/components/help/article-editor'
import { getArticle, listCollections, toArticleView } from '@/services/help'

export default async function ArticleEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireUser()
  const { id } = await params
  const article = await getArticle(session.workspaceId, id)
  if (!article) notFound()

  const collections = await listCollections(session.workspaceId)

  return (
    <div className="space-y-6">
      <div>
        <Link href="/help" className="text-sm text-ink-muted hover:text-accent">← Centro de ayuda</Link>
        <h1 className="mt-2 text-2xl font-semibold text-ink">Editar artículo</h1>
      </div>
      <ArticleEditor
        article={toArticleView(article)}
        collections={collections.map((collection) => ({ id: collection.id, name: collection.name }))}
      />
    </div>
  )
}
