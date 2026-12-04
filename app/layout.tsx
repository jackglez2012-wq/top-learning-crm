import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import type { ReactNode } from 'react'
import './globals.css'

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
})

export const metadata: Metadata = {
  title: {
    default: 'Conversa',
    template: '%s · Conversa',
  },
  description: 'CRM conversacional: un inbox unificado para todos tus canales.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={inter.variable}>
      <body className="min-h-screen bg-bone font-sans text-ink antialiased">{children}</body>
    </html>
  )
}
