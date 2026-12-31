import { describe, expect, it } from 'vitest'
import {
  detectResourceKind,
  detectResourceKindFromFileName,
  googleDriveEmbedUrl,
  isDirectVideoUrl,
  isLocalResourcePath,
  isPreviewableFile,
  resolveResourceUrl,
  resourceEmbedUrl,
  resourceTitleFromFileName,
  resourceTitleFromUrl,
  sanitizeStorageFileName,
  validateModuleResources,
  validateResourceFile,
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

  it('detects Google Drive links as files and embeds them in the platform', () => {
    expect(detectResourceKind('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=sharing')).toBe('file')
    expect(detectResourceKind('https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrStUvWxYz')).toBe('file')
    expect(googleDriveEmbedUrl('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=sharing')).toBe(
      'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/preview',
    )
    expect(googleDriveEmbedUrl('https://example.test/manual.pdf')).toBeNull()
    expect(resourceEmbedUrl({ id: 'r3', title: 'Apostila', kind: 'file', url: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view' })).toBe(
      'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/preview',
    )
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

  it('detects kind and derives titles from uploaded file names', () => {
    expect(detectResourceKindFromFileName('aula.mp4')).toBe('video')
    expect(detectResourceKindFromFileName('manual.pdf')).toBe('file')
    expect(detectResourceKindFromFileName('diagrama.png')).toBe('file')
    expect(detectResourceKindFromFileName('sem-extensao')).toBe('link')
    expect(resourceTitleFromFileName('aula-de-triagem.pdf')).toBe('aula de triagem')
    expect(resourceTitleFromFileName('manual_v2.docx')).toBe('manual v2')
    expect(resourceTitleFromFileName('.pdf')).toBe('Recurso enviado')
    expect(sanitizeStorageFileName('meu arquivo (1).pdf')).toBe('meu-arquivo-1-.pdf')
  })

  it('validates uploaded files by size and extension', () => {
    expect(() => validateResourceFile({ name: 'aula.mp4', size: 1024 })).not.toThrow()
    expect(() => validateResourceFile({ name: 'aula.mp4', size: 0 })).toThrow()
    expect(() => validateResourceFile({ name: 'aula.mp4', size: 21 * 1024 * 1024 })).toThrow()
    expect(() => validateResourceFile({ name: 'planilha.xlsx', size: 1024 })).not.toThrow()
    expect(() => validateResourceFile({ name: 'arquivo.xyz', size: 1024 })).toThrow()
    expect(() => validateResourceFile({ name: '', size: 1024 })).toThrow()
  })

  it('resolves local recursos/ paths against the app base and detects their kind', () => {
    expect(isLocalResourcePath('recursos/manual.pdf')).toBe(true)
    expect(isLocalResourcePath('/ENERGY-SOC-ACADEMY/recursos/manual.pdf')).toBe(true)
    expect(isLocalResourcePath('https://example.test/manual.pdf')).toBe(false)
    expect(resolveResourceUrl('recursos/manual.pdf')).toBe(`${import.meta.env.BASE_URL}recursos/manual.pdf`)
    expect(resolveResourceUrl('/ENERGY-SOC-ACADEMY/recursos/manual.pdf')).toBe(`${import.meta.env.BASE_URL}recursos/manual.pdf`)
    expect(resolveResourceUrl('https://example.test/manual.pdf')).toBe('https://example.test/manual.pdf')
    expect(detectResourceKind('recursos/manual.pdf')).toBe('file')
    expect(detectResourceKind('recursos/aula.mp4')).toBe('video')
    expect(() => validateModuleResources([{ id: 'local-1', title: 'Manual', kind: 'file', url: 'recursos/manual.pdf' }])).not.toThrow()
    expect(() => validateModuleResources([{ id: 'local-1', title: 'Manual', kind: 'file', url: 'manual.pdf' }])).toThrow()
  })

  it('derives a fallback title from the resource URL', () => {
    expect(resourceTitleFromUrl('https://drive.google.com/file/d/1abc/view?usp=sharing')).toBe('Material de estudo (Google Drive)')
    expect(resourceTitleFromUrl('https://www.youtube.com/watch?v=abc123')).toBe('Vídeo do YouTube')
    expect(resourceTitleFromUrl('https://vimeo.com/123456')).toBe('Vídeo do Vimeo')
    expect(resourceTitleFromUrl('recursos/manual-de-triagem.pdf')).toBe('manual de triagem')
    expect(resourceTitleFromUrl('https://example.test/arquivos/aula-01.mp4')).toBe('aula 01')
    expect(resourceTitleFromUrl('https://example.test/')).toBe('Recurso')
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
