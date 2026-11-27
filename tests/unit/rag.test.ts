import { describe, expect, it } from 'vitest'
import { chunkText, cosineSimilarity, hashText, tokenize } from '@/lib/ai/rag'

describe('RAG mínimo', () => {
  it('tokeniza ignorando acentos y palabras cortas', () => {
    expect(tokenize('¿Cómo estás? Yo estoy bien')).toEqual(['como', 'estas', 'estoy', 'bien'])
  })

  it('divide el Markdown por párrafos respetando el tamaño máximo', () => {
    const markdown = `${'a'.repeat(300)}\n\n${'b'.repeat(300)}\n\n${'c'.repeat(300)}`
    const chunks = chunkText(markdown, 400)
    expect(chunks.length).toBe(3)
    expect(chunks[0]).toContain('aaa')
  })

  it('calcula similitud coseno y checksums deterministas', () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBe(1)
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0)
    expect(hashText('hola')).toBe(hashText('hola'))
    expect(hashText('hola')).not.toBe(hashText('adios'))
  })
})
