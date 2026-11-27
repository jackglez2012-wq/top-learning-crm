import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui'
import { Markdown } from '@/components/help/markdown'
import { getSession } from '@/lib/auth'
import { formatDate } from '@/lib/utils'
import { getPublicArticle, getPublicCollection, getPublicWorkspace } from '@/services/help'

type Props = {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ workspace?: string }>
}

export default async function PublicHelpSlugPage({ params, searchParams }: Props) {
  const { slug } = await params
  const query = await searchParams
  const session = await getSession()
  const workspace = await getPublicWorkspace({
    workspaceSlug: query.workspace,
    sessionWorkspaceId: session?.workspaceId,
  })

  const article = await getPublicArticle(workspace.id, slug)
  if (article) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <Link href="/help" className="text-sm text-ink-muted hover:text-accent">← Centro de ayuda</Link>
        <article className="mt-5">
          <p className="text-xs uppercase tracking-wide text-accent">{article.collection?.name ?? 'General'}</p>
          <h1 className="mt-2 text-3xl font-semibold text-ink">{article.title}</h1>
          <p className="mt-2 text-xs text-ink-muted">Actualizado el {formatDate(article.publishedAt ?? article.updatedAt)}</p>
          <div className="mt-8 rounded-lg border border-neutral-200 bg-white p-6">
            <Markdown content={article.body} />
          </div>
        </article>
      </main>
    )
  }

  const collection = await getPublicCollection(workspace.id, slug)
  if (collection) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <Link href="/help" className="text-sm text-ink-muted hover:text-accent">← Centro de ayuda</Link>
        <h1 className="mt-5 text-3xl font-semibold text-ink">{collection.name}</h1>
        {collection.description && <p className="mt-2 text-sm text-ink-muted">{collection.description}</p>}
        <Card className="mt-6">
          <CardHeader><CardTitle>Artículos en esta colección</CardTitle></CardHeader>
          <CardContent>
            {collection.articles.length === 0 ? (
              <p className="text-sm text-ink-muted">No hay artículos publicados en esta colección.</p>
            ) : (
              <ul className="divide-y divide-neutral-200">
                {collection.articles.map((item) => (
                  <li key={item.id} className="py-3">
                    <Link href={`/help/${item.slug}`} className="text-sm font-medium text-ink hover:text-accent">
                      {item.title}
                    </Link>
                    {item.excerpt && <p className="mt-1 text-xs text-ink-muted">{item.excerpt}</p>}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </main>
    )
  }

  notFound()
}
