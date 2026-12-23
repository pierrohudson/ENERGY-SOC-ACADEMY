import { readFile } from 'node:fs/promises'
import { cwd } from 'node:process'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const ADMIN_UID = 'TiWLittc21VFqIHYUp2Qjm7juwz2'
const ADMIN_UID_MARKER = '__ADMIN_UID_MUST_BE_REPLACED__'

describe('Firestore Security Rules configuration', () => {
  it('pins the configured administrator UID and removes the setup marker', async () => {
    const rules = await readFile(resolve(cwd(), 'firestore.rules'), 'utf8')

    expect(rules).toContain(`request.auth.uid == '${ADMIN_UID}'`)
    expect(rules).not.toContain(ADMIN_UID_MARKER)
  })
})
