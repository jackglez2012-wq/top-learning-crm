import {
  BarChart3,
  Briefcase,
  Building2,
  HelpCircle,
  ListTodo,
  Inbox,
  Plug,
  Settings,
  Sparkles,
  Users,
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
      { href: '/inbox', label: 'Bandeja', icon: Inbox },
      { href: '/contacts', label: 'Contactos', icon: Users },
      { href: '/companies', label: 'Empresas', icon: Building2 },
      { href: '/deals', label: 'Negocios', icon: Briefcase },
      { href: '/tasks', label: 'Tareas', icon: ListTodo },
    ],
  },
  {
    label: 'Herramientas',
    items: [
      { href: '/integrations', label: 'Integraciones', icon: Plug },
      { href: '/help', label: 'Centro de ayuda', icon: HelpCircle },
      { href: '/reports', label: 'Reportes', icon: BarChart3 },
    ],
  },
  {
    label: 'Preferencias',
    items: [
      { href: '/settings', label: 'Configuración', icon: Settings },
      { href: '/settings/ai', label: 'Asistente IA', icon: Sparkles },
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

export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === '/settings') return pathname === '/settings'
  return pathname === href || pathname.startsWith(`${href}/`)
}
