import { readdir, readFile, stat } from 'node:fs/promises'
import { join, relative, resolve, sep } from 'node:path'

const distDirectory = resolve('dist')
const expectedBase = '/ENERGY-SOC-ACADEMY/'
const indexPath = join(distDirectory, 'index.html')
const indexHtml = await readFile(indexPath, 'utf8')

if (!indexHtml.includes(expectedBase)) {
  throw new Error(`Production HTML must reference the Pages base path ${expectedBase}.`)
}

const references = [...indexHtml.matchAll(/(?:src|href)="([^"]+)"/g)]
  .map((match) => match[1])
  .filter((reference) => reference.includes('/assets/'))

if (references.length === 0) {
  throw new Error('Production HTML does not reference any built assets.')
}

for (const reference of references) {
  if (!reference.startsWith(expectedBase)) {
    throw new Error(`Asset is not rooted under ${expectedBase}: ${reference}`)
  }
  const assetPath = resolve(distDirectory, reference.slice(expectedBase.length))
  const assetInfo = await stat(assetPath)
  if (!assetInfo.isFile()) {
    throw new Error(`Referenced asset is missing: ${reference}`)
  }
}

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = await Promise.all(entries.map(async (entry) => {
    const entryPath = join(directory, entry.name)
    if (entry.isDirectory()) return listFiles(entryPath)
    if (entry.isFile()) return [entryPath]
    return []
  }))
  return files.flat()
}

const files = await listFiles(distDirectory)
const assetFiles = files.filter((file) => file.endsWith('.js') || file.endsWith('.css'))
const assetContents = await Promise.all(assetFiles.map((file) => readFile(file, 'utf8')))
const productionBundle = assetContents.join('\n')
const workerNames = files
  .map((file) => relative(distDirectory, file).split(sep).join('/').toLowerCase())
  .filter((file) => file.includes('worker') && file.endsWith('.js'))

if (!workerNames.some((file) => file.includes('editor.worker'))) {
  throw new Error('Monaco editor worker is missing from the production build.')
}
if (!workerNames.some((file) => file.includes('json.worker'))) {
  throw new Error('Monaco JSON worker is missing from the production build.')
}
if (!productionBundle.includes('MODO FIREBASE') || !productionBundle.includes('Entrar na Academy')) {
  throw new Error('Production bundle does not contain the Firebase portal entry screen.')
}

const forbiddenMarkers = [
  'ENG-WKS-014',
  'demo-sophos-xdr-web-block',
  'Identifica Sophos XDR com base nos campos do evento.',
  'TiWLittc21VFqIHYUp2Qjm7juwz2',
  'demo-password-only-for-emulator',
  'demo-student@example.test',
]
for (const marker of forbiddenMarkers) {
  if (productionBundle.includes(marker)) {
    throw new Error(`Forbidden demonstration or administrative marker found in production bundle: ${marker}`)
  }
}

console.log(
  `Production bundle verified: Firebase entry, ${references.length} Pages assets, ${workerNames.length} Monaco workers; no demo fixtures or administrative identifiers.`,
)
