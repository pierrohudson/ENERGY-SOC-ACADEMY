import { env } from 'node:process'

if (!env.FIRESTORE_EMULATOR_HOST) {
  throw new Error(
    'Security Rules tests require Firestore Emulator. Set FIRESTORE_EMULATOR_HOST (for example 127.0.0.1:8080).',
  )
}
