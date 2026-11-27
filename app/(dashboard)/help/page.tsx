import { requireUser } from '@/lib/auth'
import { HelpManager } from '@/components/help/help-manager'
import { listArticles, listCollections, toArticleView, toCollectionView } from '@/services/help'

export default async function HelpAdminPage() {
  const session = await requireUser()
  const [articles, collections] = await Promise.all([
    listArticles(session.workspaceId),
    listCollections(session.workspaceId),
  ])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Centro de ayuda</h1>
        <p className="mt-1 text-sm text-ink-muted">Administra colecciones y artículos. Los artículos publicados aparecen en /help.</p>
      </div>
      <HelpManager
        articles={articles.map(toArticleView)}
        collections={collections.map(toCollectionView)}
      />
    </div>
  )
}
