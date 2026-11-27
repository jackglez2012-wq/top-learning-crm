'use client'

import { usePathname } from 'next/navigation'
import { LogOut, Menu } from 'lucide-react'
import { Button } from '@/components/ui'
import { initials } from '@/lib/utils'
import { findNavItem } from './nav-items'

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
  const title = findNavItem(pathname)?.label ?? 'Conversa'

  async function handleLogout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
    } finally {
      window.location.href = '/login'
    }
  }

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-neutral-200 bg-white px-4 sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Abrir menú"
          className="rounded-lg p-2 text-ink-soft hover:bg-neutral-100 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h2 className="truncate text-base font-semibold text-ink">{title}</h2>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <div className="hidden text-right sm:block">
          <p className="text-sm font-medium leading-tight text-ink">{user.name}</p>
          <p className="text-xs leading-tight text-ink-muted">{user.email}</p>
        </div>
        <div
          className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral-100 text-xs font-semibold text-ink-soft"
          aria-hidden="true"
        >
          {initials(user.name)}
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleLogout}
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
        >
          <LogOut className="h-4 w-4" />
          <span className="hidden md:inline">Salir</span>
        </Button>
      </div>
    </header>
  )
}
