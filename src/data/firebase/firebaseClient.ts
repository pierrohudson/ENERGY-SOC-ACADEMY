import { getApps, initializeApp, type FirebaseApp } from 'firebase/app'
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth, signOut, type Auth } from 'firebase/auth'
import { connectFirestoreEmulator, doc, getDoc, getFirestore, serverTimestamp, setDoc, type Firestore } from 'firebase/firestore'
import { connectStorageEmulator, getDownloadURL, getStorage, ref, uploadBytes, type FirebaseStorage } from 'firebase/storage'
import { sanitizeStorageFileName } from '../../lib/moduleResources'

export interface FirebaseClient {
  app: FirebaseApp
  auth: Auth
  firestore: Firestore
  storage: FirebaseStorage
}

const STUDENT_AUTH_APP_NAME = 'energy-soc-academy-student-provisioning'

export function getStudentAuth(): Auth {
  const primary = getFirebaseClient()
  const app = getApps().find((candidate) => candidate.name === STUDENT_AUTH_APP_NAME)
    ?? initializeApp(primary.app.options, STUDENT_AUTH_APP_NAME)
  const auth = getAuth(app)
  if (import.meta.env.VITE_FIREBASE_USE_EMULATORS === 'true' && !auth.emulatorConfig) {
    const endpoint = parseEmulatorEndpoint(import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_HOST)
    connectAuthEmulator(auth, `http://${endpoint.host}:${endpoint.port}`, { disableWarnings: true })
  }
  return auth
}

export async function uploadModuleResourceFile(moduleId: string, file: File | Blob, storageOverride?: FirebaseStorage): Promise<string> {
  const storage = storageOverride ?? getFirebaseClient().storage
  const folder = moduleId.trim() ? moduleId : 'rascunho'
  const fileName = file instanceof File ? file.name : 'arquivo'
  const path = `modules/${folder}/resources/${crypto.randomUUID()}-${sanitizeStorageFileName(fileName)}`
  const fileRef = ref(storage, path)
  const bytes = new Uint8Array(await file.arrayBuffer())
  await uploadBytes(fileRef, bytes, { contentType: file.type || undefined })
  return getDownloadURL(fileRef)
}

export async function uploadTrailCertificateFile(studentId: string, trailItemId: string, file: File | Blob, storageOverride?: FirebaseStorage): Promise<string> {
  const storage = storageOverride ?? getFirebaseClient().storage
  const fileName = file instanceof File ? file.name : 'certificado'
  const path = `students/${studentId}/trail/${trailItemId}/${crypto.randomUUID()}-${sanitizeStorageFileName(fileName)}`
  const fileRef = ref(storage, path)
  const bytes = new Uint8Array(await file.arrayBuffer())
  await uploadBytes(fileRef, bytes, { contentType: file.type || undefined })
  return getDownloadURL(fileRef)
}

export function getSyntheticStudentEmail(username: string): string {
  return `${username.trim().toLowerCase()}@energy-soc-academy.invalid`
}

export function normalizeStudentUsername(username: string): string {
  const normalized = username.trim().toLowerCase()
  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(normalized)) {
    throw new Error('O usuário deve ter de 3 a 32 caracteres e usar letras, números, ponto, hífen ou sublinhado.')
  }
  return normalized
}

export function validateStudentPassword(password: string): void {
  if (password.length < 8 || password.length > 128) {
    throw new Error('A senha deve ter entre 8 e 128 caracteres.')
  }
}

export function firebaseAuthErrorMessage(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code: unknown }).code)
    : ''
  if (code === 'auth/email-already-in-use') return 'Este usuário já está cadastrado.'
  if (code === 'auth/invalid-email') return 'O usuário informado não pode ser convertido em e-mail válido.'
  if (code === 'auth/weak-password') return 'A senha não atende aos requisitos do Firebase.'
  if (code === 'auth/network-request-failed') return 'Falha de rede ao acessar o Firebase. Tente novamente.'
  if (code === 'auth/operation-not-allowed') return 'Ative o provedor E-mail/senha no Firebase Authentication.'
  return error instanceof Error ? error.message : 'Falha ao acessar o Firebase Authentication.'
}

export interface StudentAccountCredential {
  uid: string
  email: string
}

export async function createStudentAuthAccount(username: string, password: string): Promise<StudentAccountCredential> {
  const normalized = normalizeStudentUsername(username)
  validateStudentPassword(password)
  const auth = getStudentAuth()
  try {
    const credential = await createUserWithEmailAndPassword(auth, getSyntheticStudentEmail(normalized), password)
    return { uid: credential.user.uid, email: credential.user.email ?? getSyntheticStudentEmail(normalized) }
  } finally {
    await signOut(auth).catch(() => undefined)
  }
}

export async function createStudentProfile(uid: string, displayName: string): Promise<void> {
  const { firestore } = getFirebaseClient()
  const profileRef = doc(firestore, 'profiles', uid)
  const existing = await getDoc(profileRef)
  if (existing.exists()) throw new Error('Já existe um perfil associado à conta criada; revise o cadastro antes de tentar novamente.')
  await setDoc(profileRef, {
    displayName: displayName.trim(),
    role: 'student',
    active: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
}

export async function createStudentAccount(username: string, password: string, displayName: string): Promise<StudentAccountCredential> {
  const normalized = normalizeStudentUsername(username)
  const name = displayName.trim()
  if (!name || name.length > 120) throw new Error('Informe um nome de até 120 caracteres.')
  validateStudentPassword(password)
  const { uid, email } = await createStudentAuthAccount(normalized, password)
  try {
    await createStudentProfile(uid, name)
    return { uid, email }
  } catch (error) {
    throw new Error(`A conta Auth ${email} foi criada (UID ${uid}), mas o perfil Firestore não foi salvo. Não repita o cadastro; verifique as Rules e associe o UID existente. Motivo: ${firebaseAuthErrorMessage(error)}`)
  }
}

export function makeSyntheticStudentEmail(username: string): string {
  return getSyntheticStudentEmail(normalizeStudentUsername(username))
}

export function validateNewStudentInput(username: string, password: string, displayName: string): void {
  normalizeStudentUsername(username)
  validateStudentPassword(password)
  if (!displayName.trim() || displayName.trim().length > 120) throw new Error('Informe um nome de até 120 caracteres.')
}

export function isSyntheticStudentEmail(email: string): boolean {
  return /^[a-z0-9][a-z0-9._-]{2,31}@energy-soc-academy\.invalid$/.test(email)
}

// The named secondary app is used only for student account creation.

function parseEmulatorEndpoint(value: string | undefined): { host: string; port: number } {
  const match = /^(localhost|127\.0\.0\.1):([0-9]{1,5})$/.exec(value ?? '')
  const port = match ? Number(match[2]) : 0
  if (!match || port < 1 || port > 65535) {
    throw new Error('Configure os endpoints locais válidos de Auth e Firestore Emulator.')
  }
  return { host: match[1], port }
}

let client: FirebaseClient | undefined
let storageEmulatorConnected = false

export function getFirebaseClient(): FirebaseClient {
  if (client) return client

  const config: Record<string, string> = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  }
  if (Object.values(config).some((value) => !value)) {
    throw new Error('Configure as variáveis VITE_FIREBASE_* antes de usar o Firebase.')
  }
  const emulatorMode = import.meta.env.VITE_FIREBASE_USE_EMULATORS === 'true'
  if (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET) {
    config.storageBucket = import.meta.env.VITE_FIREBASE_STORAGE_BUCKET
  } else if (emulatorMode) {
    config.storageBucket = `${config.projectId}.appspot.com`
  }
  const authEndpoint = emulatorMode
    ? parseEmulatorEndpoint(import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_HOST)
    : null
  const firestoreEndpoint = emulatorMode
    ? parseEmulatorEndpoint(import.meta.env.VITE_FIREBASE_FIRESTORE_EMULATOR_HOST)
    : null
  if (emulatorMode && !config.projectId.startsWith('demo-')) {
    throw new Error('O modo Emulator exige um project ID fictício iniciado por demo-.')
  }

  const app = getApps().find((candidate) => candidate.name === '[DEFAULT]') ?? initializeApp(config)
  const auth = getAuth(app)
  const firestore = getFirestore(app)
  const storage = getStorage(app)
  if (authEndpoint && firestoreEndpoint) {
    if (!auth.emulatorConfig) connectAuthEmulator(auth, `http://${authEndpoint.host}:${authEndpoint.port}`, { disableWarnings: true })
    connectFirestoreEmulator(firestore, firestoreEndpoint.host, firestoreEndpoint.port)
  }
  const storageHost = import.meta.env.VITE_FIREBASE_STORAGE_EMULATOR_HOST
  if (storageHost && !storageEmulatorConnected) {
    const storageEndpoint = parseEmulatorEndpoint(storageHost)
    connectStorageEmulator(storage, storageEndpoint.host, storageEndpoint.port)
    storageEmulatorConnected = true
  }
  client = { app, auth, firestore, storage }
  return client
}

