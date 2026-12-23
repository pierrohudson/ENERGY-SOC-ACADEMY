import { initializeApp, type FirebaseApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore'

export interface FirebaseClient {
  app: FirebaseApp
  auth: Auth
  firestore: Firestore
}

let client: FirebaseClient | undefined

export function getFirebaseClient(): FirebaseClient {
  if (client) return client

  const config = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  }
  if (Object.values(config).some((value) => !value)) {
    throw new Error('Configure as variáveis VITE_FIREBASE_* antes de usar o Firebase.')
  }
  const emulatorMode = import.meta.env.VITE_FIREBASE_USE_EMULATORS === 'true'
  const authEndpoint = emulatorMode
    ? parseEmulatorEndpoint(import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_HOST)
    : null
  const firestoreEndpoint = emulatorMode
    ? parseEmulatorEndpoint(import.meta.env.VITE_FIREBASE_FIRESTORE_EMULATOR_HOST)
    : null
  if (emulatorMode && !config.projectId.startsWith('demo-')) {
    throw new Error('O modo Emulator exige um project ID fictício iniciado por demo-.')
  }

  const app = initializeApp(config)
  const auth = getAuth(app)
  const firestore = getFirestore(app)
  if (authEndpoint && firestoreEndpoint) {
    connectAuthEmulator(auth, `http://${authEndpoint.host}:${authEndpoint.port}`, { disableWarnings: true })
    connectFirestoreEmulator(firestore, firestoreEndpoint.host, firestoreEndpoint.port)
  }
  client = {
    app,
    auth,
    firestore,
  }
  return client
}

function parseEmulatorEndpoint(value: string | undefined): { host: string; port: number } {
  const match = /^(localhost|127\.0\.0\.1):([0-9]{1,5})$/.exec(value ?? '')
  const port = match ? Number(match[2]) : 0
  if (!match || port < 1 || port > 65535) {
    throw new Error('Configure os endpoints locais válidos de Auth e Firestore Emulator.')
  }
  return { host: match[1], port }
}
