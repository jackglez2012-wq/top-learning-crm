/**
 * Renderizador Markdown mínimo y seguro: convierte encabezados, negritas,
 * código inline, listas y párrafos a React. Nunca usa dangerouslySetInnerHTML.
 */
import { Fragment, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean)
  return parts.map((part, index) => {
    const key = `${keyPrefix}-${index}`
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={key} className="font-semibold text-ink">{part.slice(2, -2)}</strong>
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return <code key={key} className="rounded bg-neutral-100 px-1 py-0.5 text-[0.85em] text-ink">{part.slice(1, -1)}</code>
    }
    return <Fragment key={key}>{part}</Fragment>
  })
}

/** Parser puro: devuelve nodos de React, jamás HTML crudo. */
export function parseMarkdown(markdown: string): ReactNode[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  const nodes: ReactNode[] = []
  let paragraph: string[] = []
  let key = 0

  const flush = () => {
    if (paragraph.length === 0) return
    const text = paragraph.join(' ')
    paragraph = []
    nodes.push(<p key={`p-${key++}`}>{renderInline(text, `p-${key}`)}</p>)
  }

  while (lines.length > 0) {
    const line = lines.shift()
    if (line === undefined) break

    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (heading) {
      flush()
      const level = Math.min(heading[1].length, 6)
      const Tag = HEADINGS[level - 1]
      const size = level === 1 ? 'text-2xl' : level === 2 ? 'text-xl' : 'text-base'
      nodes.push(
        <Tag key={`h-${key++}`} className={cn('font-semibold text-ink', size, level > 1 && 'mt-5')}>
          {renderInline(heading[2] ?? '', `h-${key}`)}
        </Tag>,
      )
      continue
    }

    if (/^\s*[-*]\s+/.test(line)) {
      flush()
      const items: string[] = []
      while (lines.length > 0 && /^\s*[-*]\s+/.test(lines[0])) {
        items.push((lines.shift() ?? '').replace(/^\s*[-*]\s+/, ''))
      }
      nodes.push(
        <ul key={`ul-${key++}`} className="list-disc space-y-1 pl-5">
          {items.map((item, index) => (
            <li key={index}>{renderInline(item, `ul-${key}-${index}`)}</li>
          ))}
        </ul>,
      )
      continue
    }

    if (/^\s*\d+[.)]\s+/.test(line)) {
      flush()
      const items: string[] = []
      while (lines.length > 0 && /^\s*\d+[.)]\s+/.test(lines[0])) {
        items.push((lines.shift() ?? '').replace(/^\s*\d+[.)]\s+/, ''))
      }
      nodes.push(
        <ol key={`ol-${key++}`} className="list-decimal space-y-1 pl-5">
          {items.map((item, index) => (
            <li key={index}>{renderInline(item, `ol-${key}-${index}`)}</li>
          ))}
        </ol>,
      )
      continue
    }

    if (!line.trim()) {
      flush()
      continue
    }
    paragraph.push(line.trim())
  }
  flush()
  return nodes
}

export function Markdown({ content, className }: { content: string; className?: string }) {
  return (
    <div className={cn('space-y-3 text-sm leading-7 text-ink-soft', className)}>
      {parseMarkdown(content)}
    </div>
  )
}
