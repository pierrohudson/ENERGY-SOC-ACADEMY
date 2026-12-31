import type { ModuleResource, ModuleResourceKind } from '../types/domain'

const VIDEO_EXTENSIONS = ['mp4', 'webm', 'mov', 'm4v', 'ogg']
const FILE_EXTENSIONS = [
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'zip', 'rar', '7z',
  'txt', 'csv', 'json', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg',
]

function extensionOf(url: string): string {
  const path = url.split(/[?#]/)[0] ?? ''
  const match = /\.([A-Za-z0-9]+)$/.exec(path)
  return match ? match[1].toLowerCase() : ''
}

export function detectResourceKind(url: string): ModuleResourceKind {
  let parsed: URL | null = null
  try {
    parsed = new URL(url.trim())
  } catch {
    parsed = null
  }
  if (parsed) {
    const host = parsed.hostname.toLowerCase()
    if (host === 'youtube.com' || host === 'www.youtube.com' || host === 'youtu.be' || host === 'm.youtube.com') {
      return 'video'
    }
    if (host === 'vimeo.com' || host === 'www.vimeo.com' || host === 'player.vimeo.com') {
      return 'video'
    }
    if (host === 'drive.google.com') {
      return 'file'
    }
  }
  const extension = extensionOf(url)
  if (VIDEO_EXTENSIONS.includes(extension)) return 'video'
  if (FILE_EXTENSIONS.includes(extension)) return 'file'
  return 'link'
}

export function isLocalResourcePath(url: string): boolean {
  return /^\/?(?:ENERGY-SOC-ACADEMY\/)?recursos\/.+/i.test(url.trim())
}

export function resolveResourceUrl(url: string): string {
  const trimmed = url.trim()
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  const match = /^\/?(?:ENERGY-SOC-ACADEMY\/)?recursos\/(.+)$/i.exec(trimmed)
  if (match) {
    const base = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`
    return `${base}recursos/${match[1]}`
  }
  return trimmed
}

export function youtubeVideoId(url: string): string | null {
  let parsed: URL
  try {
    parsed = new URL(url.trim())
  } catch {
    return null
  }
  const host = parsed.hostname.toLowerCase()
  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/').filter(Boolean)[0]
    return id && /^[A-Za-z0-9_-]{6,}$/.test(id) ? id : null
  }
  if (host === 'youtube.com' || host === 'www.youtube.com' || host === 'm.youtube.com') {
    if (parsed.pathname === '/watch') {
      const id = parsed.searchParams.get('v')
      return id && /^[A-Za-z0-9_-]{6,}$/.test(id) ? id : null
    }
    const match = /^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{6,})/.exec(parsed.pathname)
    return match ? match[1] : null
  }
  return null
}

export function youtubeEmbedUrl(url: string): string | null {
  const id = youtubeVideoId(url)
  return id ? `https://www.youtube-nocookie.com/embed/${id}` : null
}

export function vimeoEmbedUrl(url: string): string | null {
  let parsed: URL
  try {
    parsed = new URL(url.trim())
  } catch {
    return null
  }
  const host = parsed.hostname.toLowerCase()
  if (host === 'vimeo.com' || host === 'www.vimeo.com') {
    const id = parsed.pathname.split('/').filter(Boolean).pop()
    return id && /^\d+$/.test(id) ? `https://player.vimeo.com/video/${id}` : null
  }
  if (host === 'player.vimeo.com') return url.trim()
  return null
}

export function googleDriveFileId(url: string): string | null {
  let parsed: URL
  try {
    parsed = new URL(url.trim())
  } catch {
    return null
  }
  if (parsed.hostname.toLowerCase() !== 'drive.google.com') return null
  const match = /^\/file\/d\/([A-Za-z0-9_-]{10,})(?:\/|$)/.exec(parsed.pathname)
  if (match) return match[1]
  const id = parsed.searchParams.get('id')
  return id && /^[A-Za-z0-9_-]{10,}$/.test(id) ? id : null
}

export function googleDriveEmbedUrl(url: string): string | null {
  const id = googleDriveFileId(url)
  return id ? `https://drive.google.com/file/d/${id}/preview` : null
}

export function resourceEmbedUrl(resource: ModuleResource): string | null {
  return youtubeEmbedUrl(resource.url) ?? vimeoEmbedUrl(resource.url) ?? googleDriveEmbedUrl(resource.url)
}

export function isDirectVideoUrl(url: string): boolean {
  return VIDEO_EXTENSIONS.includes(extensionOf(url))
}

export function isPreviewableFile(url: string): boolean {
  const extension = extensionOf(url)
  return extension === 'pdf' || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(extension)
}

export const MAX_MODULE_RESOURCE_FILE_SIZE = 20 * 1024 * 1024

export function detectResourceKindFromFileName(fileName: string): ModuleResourceKind {
  const extension = extensionOf(fileName)
  if (VIDEO_EXTENSIONS.includes(extension)) return 'video'
  if (FILE_EXTENSIONS.includes(extension)) return 'file'
  return 'link'
}

export function resourceTitleFromFileName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim()
  return base ? base.slice(0, 120) : 'Recurso enviado'
}

export function resourceTitleFromUrl(url: string): string {
  const trimmed = url.trim()
  if (isLocalResourcePath(trimmed)) {
    const fileName = trimmed.split(/[?#]/)[0]?.split('/').pop() ?? ''
    return resourceTitleFromFileName(fileName)
  }
  let parsed: URL | null = null
  try {
    parsed = new URL(trimmed)
  } catch {
    parsed = null
  }
  if (parsed) {
    const host = parsed.hostname.toLowerCase()
    if (host === 'drive.google.com') return 'Material de estudo (Google Drive)'
    if (host === 'youtube.com' || host === 'www.youtube.com' || host === 'youtu.be' || host === 'm.youtube.com') return 'Vídeo do YouTube'
    if (host === 'vimeo.com' || host === 'www.vimeo.com' || host === 'player.vimeo.com') return 'Vídeo do Vimeo'
  }
  const fileName = trimmed.split(/[?#]/)[0]?.split('/').pop() ?? ''
  if (/\.[A-Za-z0-9]+$/.test(fileName)) return resourceTitleFromFileName(fileName)
  return 'Recurso'
}

export function sanitizeStorageFileName(fileName: string): string {
  const safe = fileName.replace(/[^\w.\-]+/g, '-').replace(/-+/g, '-').replace(/^\.+/, '')
  return safe || 'arquivo'
}

export function validateResourceFile(file: Pick<File, 'name' | 'size'>): void {
  if (!file.name.trim()) throw new Error('Selecione um arquivo para enviar.')
  if (file.size <= 0) throw new Error('O arquivo selecionado está vazio.')
  if (file.size > MAX_MODULE_RESOURCE_FILE_SIZE) {
    throw new Error('O arquivo deve ter no máximo 20 MB.')
  }
  const extension = extensionOf(file.name)
  if (!VIDEO_EXTENSIONS.includes(extension) && !FILE_EXTENSIONS.includes(extension)) {
    throw new Error('Formato de arquivo não suportado. Envie vídeo, PDF, imagem ou documento comum.')
  }
}

export function validateModuleResources(resources: ModuleResource[]): ModuleResource[] {
  if (resources.length > 20) throw new Error('Um módulo pode ter no máximo 20 recursos.')
  const seen = new Set<string>()
  return resources.map((resource) => {
    if (!/^[A-Za-z0-9-]+$/.test(resource.id)) throw new Error('O ID do recurso é inválido.')
    if (seen.has(resource.id)) throw new Error('Os recursos do módulo devem ter IDs únicos.')
    seen.add(resource.id)
    const title = resource.title.trim()
    if (!title || title.length > 120) throw new Error('Informe um título de recurso com até 120 caracteres.')
    if (resource.kind !== 'video' && resource.kind !== 'file' && resource.kind !== 'link') {
      throw new Error('O tipo do recurso é inválido.')
    }
    const url = resource.url.trim()
    if (!url || url.length > 2048) throw new Error('Informe a URL do recurso com até 2.048 caracteres.')
    if (!isLocalResourcePath(url)) {
      let parsed: URL
      try {
        parsed = new URL(url)
      } catch {
        throw new Error('A URL do recurso é inválida.')
      }
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error('A URL do recurso deve começar com http:// ou https://.')
      }
    }
    const description = resource.description?.trim()
    if (description && description.length > 500) throw new Error('A descrição do recurso deve ter até 500 caracteres.')
    return {
      id: resource.id,
      title,
      kind: resource.kind,
      url,
      ...(description ? { description } : {}),
    }
  })
}
