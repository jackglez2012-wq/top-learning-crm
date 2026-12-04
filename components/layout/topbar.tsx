'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import { LogOut, Menu } from 'lucide-react'
import { Button } from '@/components/ui'
import { initials } from '@/lib/utils'
import { findNavGroup, findNavItem } from './nav-items'

export interface TopbarUser {
  name: string
  email: string
}

export interface TopbarProps {
  user: TopbarUser
  onMenuClick: () => void
}

export function Topbar({ user, onMenuClick }: TopbarProps) {
  const pathname = usePathname()
  const [loggingOut, setLoggingOut] = useState(false)
  const item = findNavItem(pathname)
  const group = findNavGroup(pathname)
  const title = item?.label ?? 'Conversa'

  async function handleLogout() {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
    } finally {
      window.location.href = '/login'
    }
  }

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-line bg-white px-4 sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Abrir menú"
          className="rounded-lg p-2 text-ink-soft transition-colors duration-150 hover:bg-bone hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          {group && (
            <p className="truncate text-[11px] font-medium uppercase tracking-wide text-ink-muted">
              {group.label}
            </p>
          )}
          <h2 className="truncate text-sm font-semibold text-navy">{title}</h2>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <div className="hidden text-right md:block">
          <p className="text-sm font-medium leading-tight text-ink">{user.name}</p>
          <p className="text-xs leading-tight text-ink-muted">{user.email}</p>
        </div>
        <div
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-xs font-semibold text-deep"
          aria-hidden="true"
        >
          {initials(user.name)}
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleLogout}
          disabled={loggingOut}
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
        >
          <LogOut className="h-4 w-4" />
          <span className="hidden sm:inline">{loggingOut ? 'Saliendo…' : 'Salir'}</span>
        </Button>
      </div>
    </header>
  )
}
