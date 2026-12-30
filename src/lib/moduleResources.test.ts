import { describe, expect, it } from 'vitest'
import {
  detectResourceKind,
  isDirectVideoUrl,
  isPreviewableFile,
  resourceEmbedUrl,
  validateModuleResources,
  youtubeEmbedUrl,
} from './moduleResources'
import type { ModuleResource } from '../types/domain'

describe('moduleResources', () => {
  it('detects YouTube, Vimeo and direct video URLs as video', () => {
    expect(detectResourceKind('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('video')
    expect(detectResourceKind('https://youtu.be/dQw4w9WgXcQ')).toBe('video')
    expect(detectResourceKind('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('video')
    expect(detectResourceKind('https://vimeo.com/123456789')).toBe('video')
    expect(detectResourceKind('https://cdn.example.test/aula.mp4')).toBe('video')
    expect(detectResourceKind('https://cdn.example.test/aula.webm')).toBe('video')
  })

  it('detects document and image URLs as file and other URLs as link', () => {
    expect(detectResourceKind('https://example.test/manual.pdf')).toBe('file')
    expect(detectResourceKind('https://example.test/apostila.docx')).toBe('file')
    expect(detectResourceKind('https://example.test/diagrama.png')).toBe('file')
    expect(detectResourceKind('https://example.test/artigo')).toBe('link')
    expect(detectResourceKind('not-a-url')).toBe('link')
  })

  it('builds YouTube embed URLs from watch, short and embed forms', () => {
    expect(youtubeEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    )
    expect(youtubeEmbedUrl('https://youtu.be/dQw4w9WgXcQ')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')
    expect(youtubeEmbedUrl('https://www.youtube.com/embed/dQw4w9WgXcQ')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    )
    expect(youtubeEmbedUrl('https://example.test/video')).toBeNull()
    expect(youtubeEmbedUrl('https://www.youtube.com/watch')).toBeNull()
  })

  it('returns embed URLs for YouTube and Vimeo resources', () => {
    expect(resourceEmbedUrl({ id: 'r1', title: 'Aula', kind: 'video', url: 'https://vimeo.com/987654321' })).toBe(
      'https://player.vimeo.com/video/987654321',
    )
    expect(resourceEmbedUrl({ id: 'r2', title: 'Aula', kind: 'video', url: 'https://cdn.example.test/aula.mp4' })).toBeNull()
  })

  it('classifies direct videos and previewable files', () => {
    expect(isDirectVideoUrl('https://cdn.example.test/aula.mp4?token=1')).toBe(true)
    expect(isDirectVideoUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(false)
    expect(isPreviewableFile('https://example.test/manual.pdf')).toBe(true)
    expect(isPreviewableFile('https://example.test/diagrama.png')).toBe(true)
    expect(isPreviewableFile('https://example.test/apostila.docx')).toBe(false)
  })

  it('validates and normalizes module resources', () => {
    const resources: ModuleResource[] = [
      { id: 'video-1', title: '  Aula  ', kind: 'video', url: ' https://www.youtube.com/watch?v=dQw4w9WgXcQ ', description: '  ' },
      { id: 'doc-1', title: 'Manual', kind: 'file', url: 'https://example.test/manual.pdf', description: 'Leitura obrigatória' },
    ]
    expect(validateModuleResources(resources)).toEqual([
      { id: 'video-1', title: 'Aula', kind: 'video', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
      { id: 'doc-1', title: 'Manual', kind: 'file', url: 'https://example.test/manual.pdf', description: 'Leitura obrigatória' },
    ])
  })

  it('rejects invalid resources', () => {
    expect(() => validateModuleResources([{ id: 'r1', title: '', kind: 'link', url: 'https://example.test' }])).toThrow()
    expect(() => validateModuleResources([{ id: 'r1', title: 'X', kind: 'link', url: 'ftp://example.test' }])).toThrow()
    expect(() => validateModuleResources([{ id: 'r1', title: 'X', kind: 'link', url: 'example.test' }])).toThrow()
    expect(() => validateModuleResources([
      { id: 'r1', title: 'A', kind: 'link', url: 'https://example.test/a' },
      { id: 'r1', title: 'B', kind: 'link', url: 'https://example.test/b' },
    ])).toThrow()
    expect(() => validateModuleResources(Array.from({ length: 21 }, (_, index) => ({
      id: `r${index}`, title: `Recurso ${index}`, kind: 'link' as const, url: `https://example.test/${index}`,
    })))).toThrow()
  })
})
