'use client'

import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import { CHANNELS, STATUS_LABELS } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { Button, Input, Select } from '@/components/ui'
import { MODE_LABELS } from './format'
import type { InboxFilters, TagOption, TeamOption, UserOption } from './types'

interface FiltersBarProps {
  filters: InboxFilters
  onChange: (filters: InboxFilters) => void
  agents: UserOption[]
  teams: TeamOption[]
  tags: TagOption[]
}

const controlClass = 'h-9 py-0 text-xs'

export function FiltersBar({ filters, onChange, agents, teams, tags }: FiltersBarProps) {
  const [search, setSearch] = useState(filters.search ?? '')

  useEffect(() => {
    setSearch(filters.search ?? '')
  }, [filters.search])

  // Búsqueda con debounce para no golpear la API en cada pulsación.
  useEffect(() => {
    if (search === (filters.search ?? '')) return
    const timer = setTimeout(() => {
      onChange({ ...filters, search: search.trim() || undefined })
    }, 250)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const set = (patch: Partial<InboxFilters>) => onChange({ ...filters, ...patch })

  return (
    <div className="space-y-2 border-b border-neutral-200 bg-white p-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar conversaciones…"
          aria-label="Buscar conversaciones"
          className={cn(controlClass, 'pl-9')}
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Select
          aria-label="Canal"
          value={filters.channel ?? ''}
          onChange={(event) => set({ channel: event.target.value || undefined })}
          className={controlClass}
        >
          <option value="">Todos los canales</option>
          {CHANNELS.map((channel) => (
            <option key={channel.id} value={channel.id}>
              {channel.label}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Estado"
          value={filters.status ?? ''}
          onChange={(event) => set({ status: event.target.value || undefined })}
          className={controlClass}
        >
          <option value="">Todos los estados</option>
          {['OPEN', 'PENDING', 'RESOLVED', 'CLOSED'].map((status) => (
            <option key={status} value={status}>
              {STATUS_LABELS[status] ?? status}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Modo"
          value={filters.mode ?? ''}
          onChange={(event) => set({ mode: event.target.value || undefined })}
          className={controlClass}
        >
          <option value="">Todos los modos</option>
          <option value="AUTOMATIC">{MODE_LABELS.AUTOMATIC}</option>
          <option value="HUMAN">{MODE_LABELS.HUMAN}</option>
        </Select>

        <Select
          aria-label="Equipo"
          value={filters.teamId ?? ''}
          onChange={(event) => set({ teamId: event.target.value || undefined })}
          className={controlClass}
        >
          <option value="">Todos los equipos</option>
          {teams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Agente"
          value={filters.assigneeId ?? ''}
          onChange={(event) => set({ assigneeId: event.target.value || undefined })}
          className={controlClass}
        >
          <option value="">Todos los agentes</option>
          {agents.map((agent) => (
            <option key={agent.id} value={agent.id}>
              {agent.name}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Etiqueta"
          value={filters.tagId ?? ''}
          onChange={(event) => set({ tagId: event.target.value || undefined })}
          className={controlClass}
        >
          <option value="">Todas las etiquetas</option>
          {tags.map((tag) => (
            <option key={tag.id} value={tag.id}>
              {tag.name}
            </option>
          ))}
        </Select>
      </div>

      <Button
        variant={filters.unread ? 'secondary' : 'ghost'}
        size="sm"
        onClick={() => set({ unread: !filters.unread })}
        aria-pressed={Boolean(filters.unread)}
        className={cn(
          'gap-2 border',
          filters.unread ? 'border-accent-border text-accent' : 'border-neutral-200',
        )}
      >
        <span
          className={cn('h-2 w-2 rounded-full', filters.unread ? 'bg-accent' : 'bg-neutral-300')}
        />
        Solo no leídas
      </Button>
    </div>
  )
}
