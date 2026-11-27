/**
 * Registro estático de los 8 adaptadores. El core solo conoce este archivo.
 * Añadir un canal = crear channels/<canal>/adapter.ts + una línea aquí.
 */
import { CHANNEL_IDS, type ChannelId } from '@/lib/constants'
import type { ChannelAdapter } from './types'
import { whatsappAdapter } from './whatsapp/adapter'
import { instagramAdapter } from './instagram/adapter'
import { messengerAdapter } from './messenger/adapter'
import { telegramAdapter } from './telegram/adapter'
import { emailAdapter } from './email/adapter'
import { smsAdapter } from './sms/adapter'
import { lineAdapter } from './line/adapter'
import { voiceAdapter } from './voice/adapter'

export const ALL_CHANNELS: readonly ChannelAdapter[] = [
  whatsappAdapter,
  instagramAdapter,
  messengerAdapter,
  telegramAdapter,
  emailAdapter,
  smsAdapter,
  lineAdapter,
  voiceAdapter,
] as const

const BY_CHANNEL = new Map<string, ChannelAdapter>(
  ALL_CHANNELS.map((adapter) => [adapter.channel, adapter]),
)

/** Devuelve undefined para canales desconocidos (no lanza). */
export function getAdapter(channel: string): ChannelAdapter | undefined {
  return BY_CHANNEL.get(channel.toUpperCase())
}

/** Canal válido según el contrato de constants.ts. */
export function isChannelId(value: string): value is ChannelId {
  return (CHANNEL_IDS as readonly string[]).includes(value.toUpperCase())
}

export default ALL_CHANNELS
