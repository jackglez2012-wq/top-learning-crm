import {
  BarChart3,
  Bot,
  Briefcase,
  Inbox,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  Plug,
  Settings,
  Sparkles,
  Tags,
  Users,
  UsersRound,
  Workflow,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Espacio de trabajo',
    items: [
      { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { href: '/inbox', label: 'Bandeja', icon: Inbox },
      { href: '/contacts', label: 'Contactos', icon: Users },
      { href: '/deals', label: 'Pipeline comercial', icon: Briefcase },
      { href: '/teams', label: 'Equipos', icon: UsersRound },
      { href: '/tags', label: 'Etiquetas', icon: Tags },
      { href: '/automations', label: 'Automatizaciones', icon: Workflow },
    ],
  },
  {
    label: 'Herramientas',
    items: [
      { href: '/integrations', label: 'Integraciones', icon: Plug },
      { href: '/help', label: 'Centro de ayuda', icon: LifeBuoy },
      { href: '/reports', label: 'Reportes', icon: BarChart3 },
      { href: '/assistant', label: 'Chatbot IA', icon: Bot },
    ],
  },
  {
    label: 'Preferencias',
    items: [
      { href: '/settings', label: 'Configuración', icon: Settings },
      { href: '/settings/ai', label: 'Asistente IA', icon: Sparkles },
      { href: '/settings/api-keys', label: 'Claves API', icon: KeyRound },
    ],
  },
]

export const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items)

/** La ruta más específica gana (p. ej. /settings/ai sobre /settings). */
export function findNavItem(pathname: string): NavItem | undefined {
  return [...ALL_NAV_ITEMS]
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
}

export function findNavGroup(pathname: string): NavGroup | undefined {
  return NAV_GROUPS.find((group) => group.items.some((item) => isNavItemActive(pathname, item.href)))
}

export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === '/settings') return pathname === '/settings'
  return pathname === href || pathname.startsWith(`${href}/`)
}
