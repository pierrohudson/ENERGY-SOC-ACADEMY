import { describe, expect, it, vi } from 'vitest'
import { signInWithEmailPassword } from './authRepository'

const mocks = vi.hoisted(() => ({
  setPersistence: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  getFirebaseClient: vi.fn(),
  getDoc: vi.fn(),
  doc: vi.fn(),
}))

vi.mock('firebase/auth', () => ({
  browserLocalPersistence: 'local',
  onAuthStateChanged: vi.fn(),
  setPersistence: mocks.setPersistence,
  signInWithEmailAndPassword: mocks.signInWithEmailAndPassword,
  signOut: vi.fn(),
}))
vi.mock('firebase/firestore', () => ({ doc: (...args: unknown[]) => mocks.doc(...args), getDoc: (...args: unknown[]) => mocks.getDoc(...args) }))
vi.mock('./firebaseClient', () => ({ getFirebaseClient: mocks.getFirebaseClient }))

describe('Firebase login identity normalization', () => {
  it('converts username to synthetic email before Auth sign-in', async () => {
    const user = { uid: 'demo-student' }
    const auth = { currentUser: null }
    mocks.getFirebaseClient.mockReturnValue({ auth, firestore: {} })
    mocks.setPersistence.mockResolvedValue(undefined)
    mocks.signInWithEmailAndPassword.mockResolvedValue({ user })
    mocks.getDoc.mockResolvedValue({ exists: () => true, data: () => ({ displayName: 'Aluno fictício', role: 'student', active: true }) })

    const session = await signInWithEmailPassword(' Regio.Lopes ', 'SenhaFicticia123')

    expect(mocks.signInWithEmailAndPassword).toHaveBeenCalledWith(auth, 'regio.lopes@energy-soc-academy.invalid', 'SenhaFicticia123')
    expect(session.user).toBe(user)
    expect(session.profile.role).toBe('student')
  })

  it('preserves email login and active-profile authorization', async () => {
    const user = { uid: 'demo-admin' }
    const auth = { currentUser: null }
    mocks.getFirebaseClient.mockReturnValue({ auth, firestore: {} })
    mocks.signInWithEmailAndPassword.mockResolvedValue({ user })
    mocks.getDoc.mockResolvedValue({ exists: () => true, data: () => ({ displayName: 'Admin fictício', role: 'admin', active: true }) })

    const session = await signInWithEmailPassword('admin@example.invalid', 'SenhaFicticia123')

    expect(mocks.signInWithEmailAndPassword).toHaveBeenCalledWith(auth, 'admin@example.invalid', 'SenhaFicticia123')
    expect(session.profile.role).toBe('admin')
    expect(session.user).toBe(user)
  })
})
