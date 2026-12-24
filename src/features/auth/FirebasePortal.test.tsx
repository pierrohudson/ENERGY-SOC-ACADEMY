import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FirebaseSession } from '../../data/firebase/authRepository'
import FirebasePortal from './FirebasePortal'

const mocks = vi.hoisted(() => ({
  observeAuthorizedSession: vi.fn(),
  signInWithEmailPassword: vi.fn(),
  signOutCurrentUser: vi.fn(),
  load: vi.fn(),
}))

vi.mock('../../data/firebase/authRepository', () => ({
  observeAuthorizedSession: mocks.observeAuthorizedSession,
  signInWithEmailPassword: mocks.signInWithEmailPassword,
  signOutCurrentUser: mocks.signOutCurrentUser,
}))

vi.mock('../../data/firebase/firebaseAcademyRepository', () => ({
  FirebaseAcademyRepository: class {
    load = mocks.load
  },
}))

const adminSession = {
  user: { uid: 'demo-admin-emulator' },
  profile: {
    uid: 'demo-admin-emulator',
    displayName: 'Admin fictício',
    role: 'admin',
    active: true,
  },
} as FirebaseSession

describe('Firebase portal data-load errors', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.observeAuthorizedSession.mockImplementation((onSession: (session: FirebaseSession) => void) => {
      onSession(adminSession)
      return () => undefined
    })
    mocks.load.mockRejectedValue(new Error('FirebaseError: Missing or insufficient permissions.'))
    mocks.signOutCurrentUser.mockResolvedValue(undefined)
  })

  it('lets the signed-in user end the Firebase session from the data error screen', async () => {
    render(<FirebasePortal />)

    expect(await screen.findByRole('heading', { name: 'Não foi possível carregar os dados' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Encerrar sessão e voltar ao login' }))

    await waitFor(() => expect(mocks.signOutCurrentUser).toHaveBeenCalledOnce())
  })
})
