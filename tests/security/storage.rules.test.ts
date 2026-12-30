import { readFile } from 'node:fs/promises'
import { cwd, env } from 'node:process'
import { resolve } from 'node:path'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { doc, setDoc } from 'firebase/firestore'
import { getBytes, ref, uploadBytes } from 'firebase/storage'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'

const ADMIN_UID = 'TiWLittc21VFqIHYUp2Qjm7juwz2'
const STUDENT_UID = 'demo-student-a'
const PROJECT_ID = 'demo-energy-soc-academy'

const storageEmulatorHost = env.FIREBASE_STORAGE_EMULATOR_HOST
const suite = describe.skipIf(!storageEmulatorHost)

suite('Storage Security Rules', () => {
  let environment: RulesTestEnvironment

  beforeAll(async () => {
    const sourceRules = await readFile(resolve(cwd(), 'storage.rules'), 'utf8')
    environment = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: { rules: 'rules_version = \'2\'; service cloud.firestore { match /{document=**} { allow read, write: if true; } }' },
      storage: { rules: sourceRules },
    })
  })

  afterAll(async () => {
    await environment.cleanup()
  })

  beforeEach(async () => {
    await environment.clearFirestore()
    await environment.clearStorage()
    await environment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'profiles', ADMIN_UID), {
        displayName: 'Admin de teste', role: 'admin', active: true,
      })
      await setDoc(doc(context.firestore(), 'profiles', STUDENT_UID), {
        displayName: 'Aluno de teste', role: 'student', active: true,
      })
    })
  })

  it('lets the admin upload and the student read a module resource', async () => {
    const adminStorage = environment.authenticatedContext(ADMIN_UID).storage()
    const studentStorage = environment.authenticatedContext(STUDENT_UID).storage()
    const path = 'modules/demo-module/resources/aula.mp4'
    await assertSucceeds(uploadBytes(ref(adminStorage, path), new Uint8Array([1, 2, 3]), { contentType: 'video/mp4' }))
    await assertSucceeds(getBytes(ref(studentStorage, path)))
  })

  it('rejects student uploads, oversized files and unsupported types', async () => {
    const adminStorage = environment.authenticatedContext(ADMIN_UID).storage()
    const studentStorage = environment.authenticatedContext(STUDENT_UID).storage()
    await assertFails(uploadBytes(ref(studentStorage, 'modules/demo-module/resources/aula.mp4'), new Uint8Array([1]), { contentType: 'video/mp4' }))
    await assertFails(uploadBytes(ref(adminStorage, 'modules/demo-module/resources/grande.mp4'), new Uint8Array(21 * 1024 * 1024), { contentType: 'video/mp4' }))
    await assertFails(uploadBytes(ref(adminStorage, 'modules/demo-module/resources/script.exe'), new Uint8Array([1]), { contentType: 'application/x-msdownload' }))
  })
})
