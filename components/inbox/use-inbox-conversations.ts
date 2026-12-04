'use client'

import { useCallback, useEffect, useState } from 'react'
import { apiFetch, errorMessage } from './api'
import type { ConversationListResult, ConversationView, InboxFilters } from './types'

export interface UseInboxConversationsResult {
  conversations: ConversationView[]
  total: number
  hasMore: boolean
  loading: boolean
  error: string | null
  reload: () => Promise<void>
  loadMore: () => Promise<void>
}

function buildQuery(filters: InboxFilters): URLSearchParams {
  const params = new URLSearchParams()
  if (filters.channel) params.set('channel', filters.channel)
  if (filters.status) params.set('status', filters.status)
  if (filters.assigneeId) params.set('assigneeId', filters.assigneeId)
  if (filters.mode) params.set('mode', filters.mode)
  if (filters.teamId) params.set('teamId', filters.teamId)
  if (filters.search) params.set('search', filters.search)
  if (filters.tagId) params.set('tagId', filters.tagId)
  if (filters.unread) params.set('unread', 'true')
  return params
}

/**
 * Igual que `hooks/use-conversations`, pero con los filtros nuevos de la Fase 2
 * (modo y equipo). Vive en components/inbox para no tocar hooks/** (propiedad
 * del orquestador).
 */
export function useInboxConversations(filters: InboxFilters): UseInboxConversationsResult {
  const [conversations, setConversations] = useState<ConversationView[]>([])
  const [total, setTotal] = useState(0)
  const [nextCursor, setNextCursor] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const filterKey = JSON.stringify(filters)

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const result = await apiFetch<ConversationListResult>(
        `/api/conversations?${buildQuery(filters).toString()}`,
      )
      setConversations(result.items)
      setTotal(result.total)
      setNextCursor(result.nextCursor)
      setError(null)
    } catch (caught) {
      setError(errorMessage(caught))
      setConversations([])
      setTotal(0)
      setNextCursor(null)
    } finally {
      setLoading(false)
    }
    // filterKey cambia siempre que cambian los filtros.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey])

  useEffect(() => {
    void reload()
  }, [reload])

  const loadMore = useCallback(async () => {
    if (nextCursor === null) return
    try {
      const params = buildQuery(filters)
      params.set('cursor', String(nextCursor))
      const result = await apiFetch<ConversationListResult>(`/api/conversations?${params.toString()}`)
      setConversations((previous) => [...previous, ...result.items])
      setNextCursor(result.nextCursor)
    } catch (caught) {
      setError(errorMessage(caught))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey, nextCursor])

  return {
    conversations,
    total,
    hasMore: nextCursor !== null,
    loading,
    error,
    reload,
    loadMore,
  }
}
