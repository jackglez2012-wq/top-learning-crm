import { describe, expect, it } from 'vitest'
import { CHANNELS } from '@/lib/constants'
import { ALL_CHANNELS, getAdapter } from '@/channels/registry'

describe('registro de canales', () => {
  it('registra los 8 canales y expone un adaptador para cada uno', () => {
    expect(CHANNELS).toHaveLength(8)
    for (const channel of CHANNELS) {
      const adapter = getAdapter(channel.id)
      expect(adapter).toBeDefined()
      expect(adapter?.channel).toBe(channel.id)
    }
    expect(ALL_CHANNELS).toHaveLength(8)
  })

  it('cada adaptador expone la información de configuración con webhook', () => {
    for (const channel of CHANNELS) {
      const adapter = getAdapter(channel.id)
      if (!adapter) throw new Error(`Falta adaptador ${channel.id}`)
      const info = adapter.getSetupInfo({ appUrl: 'https://ejemplo.com' })
      expect(info.webhookUrl).toContain(`/api/webhooks/${channel.id.toLowerCase()}`)
      expect(info.fields.length).toBeGreaterThan(0)
      expect(info.docsUrl).toMatch(/^https:\/\//)
    }
  })

  it('devuelve undefined para un canal desconocido', () => {
    expect(getAdapter('NO_EXISTE')).toBeUndefined()
  })
})
