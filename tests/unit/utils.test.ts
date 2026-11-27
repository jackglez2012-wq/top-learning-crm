import { describe, expect, it } from 'vitest'
import { cn, formatMoney, initials, slugify } from '@/lib/utils'

describe('utilidades', () => {
  it('genera slugs sin acentos ni caracteres especiales', () => {
    expect(slugify('¡Hola, Mundo Ágil!')).toBe('hola-mundo-agil')
  })

  it('formatea dinero desde centavos', () => {
    const result = formatMoney(1234500, 'MXN')
    expect(result).toContain('12,345')
  })

  it('obtiene las iniciales del nombre', () => {
    expect(initials('Ana María García')).toBe('AM')
  })

  it('fusiona clases de Tailwind sin duplicarlas', () => {
    expect(cn('px-2', 'px-4', 'text-ink')).toBe('px-4 text-ink')
  })
})
