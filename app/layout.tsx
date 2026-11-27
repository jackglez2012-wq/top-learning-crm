import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import './globals.css'

export const metadata: Metadata = {
  title: {
    default: 'Conversa',
    template: '%s · Conversa',
  },
  description: 'CRM conversacional: un inbox unificado para todos tus canales.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-screen bg-neutral-100 text-ink antialiased">{children}</body>
    </html>
  )
}
