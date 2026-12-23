import { initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import { getFirestore, type Firestore } from 'firebase/firestore'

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

  const app = initializeApp(config)
  client = {
    app,
    auth: getAuth(app),
    firestore: getFirestore(app),
  }
  return client
}
