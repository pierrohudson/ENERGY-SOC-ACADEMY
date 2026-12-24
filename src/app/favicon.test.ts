import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const publicDirectory = resolve(process.cwd(), 'public')
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

describe('site favicon', () => {
  it('contains transparent 16, 32, and 48 pixel icon images', () => {
    const ico = readFileSync(resolve(publicDirectory, 'favicon.ico'))
    expect(ico.readUInt16LE(0)).toBe(0)
    expect(ico.readUInt16LE(2)).toBe(1)
    const count = ico.readUInt16LE(4)
    expect(count).toBe(3)

    const dimensions: Array<[number, number]> = []
    for (let index = 0; index < count; index += 1) {
      const entryOffset = 6 + index * 16
      const width = ico[entryOffset] || 256
      const height = ico[entryOffset + 1] || 256
      const byteLength = ico.readUInt32LE(entryOffset + 8)
      const imageOffset = ico.readUInt32LE(entryOffset + 12)
      const png = ico.subarray(imageOffset, imageOffset + byteLength)
      expect(png.subarray(0, 8)).toEqual(pngSignature)
      expect(png.readUInt32BE(16)).toBe(width)
      expect(png.readUInt32BE(20)).toBe(height)
      expect(png[25]).toBe(6) // RGBA, retaining the transparent background.
      dimensions.push([width, height])
    }

    expect(dimensions).toEqual([[16, 16], [32, 32], [48, 48]])
  })

  it('references the favicon through Vite base URL for GitHub Pages', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8')
    expect(html).toContain('href="%BASE_URL%favicon.ico"')
    expect(html).toContain('href="%BASE_URL%energy-soc-academy-symbol.png"')
  })
})
