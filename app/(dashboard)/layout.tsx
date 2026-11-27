import type { ReactNode } from 'react'
import { DashboardShell } from '@/components/layout/dashboard-shell'
import { requireUser } from '@/lib/auth'

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const session = await requireUser()

  return (
    <DashboardShell user={{ name: session.user.name, email: session.user.email }}>
      {children}
    </DashboardShell>
  )
}
