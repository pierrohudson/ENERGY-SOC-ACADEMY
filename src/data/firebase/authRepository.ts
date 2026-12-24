import {
  browserLocalPersistence,
  onAuthStateChanged,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  type Auth,
  type Unsubscribe,
  type User,
} from 'firebase/auth'
import { doc, getDoc } from 'firebase/firestore'
import { getFirebaseClient } from './firebaseClient'

export type FirebaseProfileRole = 'admin' | 'student'

export interface FirebaseProfile {
  uid: string
  displayName: string
  role: FirebaseProfileRole
  active: boolean
}

export interface FirebaseSession {
  user: User
  profile: FirebaseProfile
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseProfile(uid: string, value: unknown): FirebaseProfile | null {
  if (!isRecord(value)) return null
  const profile = value
  if (
    typeof profile.displayName !== 'string'
    || (profile.role !== 'admin' && profile.role !== 'student')
    || typeof profile.active !== 'boolean'
  ) {
    return null
  }
  return {
    uid,
    displayName: profile.displayName,
    role: profile.role,
    active: profile.active,
  }
}

export async function getActiveProfile(user: User, auth: Auth): Promise<FirebaseProfile> {
  const { firestore } = getFirebaseClient()
  const profileSnapshot = await getDoc(doc(firestore, 'profiles', user.uid))
  const profile = profileSnapshot.exists()
    ? parseProfile(user.uid, profileSnapshot.data())
    : null

  if (!profile || !profile.active) {
    await signOut(auth)
    throw new Error('A conta não possui um perfil autorizado e ativo.')
  }
  return profile
}

import { createStudentAccount as createStudentAccountInFirebase } from './firebaseClient'

export async function createStudentAccount(username: string, password: string, displayName: string): Promise<{ uid: string; email: string }> {
  return createStudentAccountInFirebase(username, password, displayName)
}

export async function signInWithEmailPassword(
  email: string,
  password: string,
): Promise<{ user: User; profile: FirebaseProfile }> {
  const identity = email.trim()
  const normalizedEmail = identity.includes('@')
    ? identity
    : `${identity.toLowerCase()}@energy-soc-academy.invalid`
  const { auth } = getFirebaseClient()
  await setPersistence(auth, browserLocalPersistence)
  const credential = await signInWithEmailAndPassword(auth, normalizedEmail, password)
  const profile = await getActiveProfile(credential.user, auth)
  return { user: credential.user, profile }
}

export async function signOutCurrentUser(): Promise<void> {
  const { auth } = getFirebaseClient()
  await signOut(auth)
}

export function observeAuthorizedSession(
  onSession: (session: FirebaseSession | null) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  const { auth } = getFirebaseClient()
  let generation = 0

  return onAuthStateChanged(auth, (user) => {
    const currentGeneration = ++generation
    if (!user) {
      onSession(null)
      return
    }

    void getActiveProfile(user, auth)
      .then((profile) => {
        if (generation === currentGeneration) onSession({ user, profile })
      })
      .catch((error: unknown) => {
        if (generation === currentGeneration) onError(error)
      })
  })
}
