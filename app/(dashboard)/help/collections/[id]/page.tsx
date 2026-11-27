import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireUser } from '@/lib/auth'
import { CollectionManager } from '@/components/help/collection-manager'
import { getCollection, listArticles, listCollections, toArticleView, toCollectionView } from '@/services/help'

export default async function CollectionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireUser()
  const { id } = await params
  const collection = await getCollection(session.workspaceId, id)
  if (!collection) notFound()

  const [articles, collections] = await Promise.all([
    listArticles(session.workspaceId, { collectionId: id }),
    listCollections(session.workspaceId),
  ])

  return (
    <div className="space-y-6">
      <div>
        <Link href="/help" className="text-sm text-ink-muted hover:text-accent">← Centro de ayuda</Link>
        <h1 className="mt-2 text-2xl font-semibold text-ink">{collection.name}</h1>
        <p className="mt-1 text-sm text-ink-muted">Slug: {collection.slug}</p>
      </div>
      <CollectionManager
        collection={toCollectionView(collection)}
        articles={articles.map(toArticleView)}
        collections={collections.map(toCollectionView)}
      />
    </div>
  )
}
