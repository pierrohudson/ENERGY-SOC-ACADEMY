import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FirebaseSession } from '../../data/firebase/authRepository'
import FirebasePortal from './FirebasePortal'

const mocks = vi.hoisted(() => ({
  observeAuthorizedSession: vi.fn(),
  signInWithEmailPassword: vi.fn(),
  signOutCurrentUser: vi.fn(),
  load: vi.fn(),
  listProfiles: vi.fn(),
}))

vi.mock('../../data/firebase/authRepository', () => ({
  observeAuthorizedSession: mocks.observeAuthorizedSession,
  signInWithEmailPassword: mocks.signInWithEmailPassword,
  signOutCurrentUser: mocks.signOutCurrentUser,
}))

vi.mock('../../data/firebase/firebaseAcademyRepository', () => ({
  FirebaseAcademyRepository: class {
    load = mocks.load
    listProfiles = mocks.listProfiles
    saveStudentProfile = vi.fn().mockResolvedValue([])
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
    mocks.listProfiles.mockResolvedValue([])
    mocks.signOutCurrentUser.mockResolvedValue(undefined)
  })

  it('shows admin-only student profile management with a manual Auth UID check warning', async () => {
    mocks.load.mockResolvedValue({ schemaVersion: 1, modules: [], activities: [], submissions: [], evaluations: [], events: [] })
    mocks.listProfiles.mockResolvedValue([])
    render(<FirebasePortal />)

    await screen.findByRole('heading', { name: 'Olá, Admin fictício.' })
    fireEvent.click(screen.getByRole('button', { name: 'Alunos' }))
    expect(screen.getByRole('heading', { name: 'Gerenciamento de alunos' })).toBeInTheDocument()
    expect(screen.getByText(/confira manualmente este UID no Console/i)).toBeInTheDocument()
  })

  it('lets the signed-in user end the Firebase session from the data error screen', async () => {
    render(<FirebasePortal />)

    expect(await screen.findByRole('heading', { name: 'Não foi possível carregar os dados' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Encerrar sessão e voltar ao login' }))

    await waitFor(() => expect(mocks.signOutCurrentUser).toHaveBeenCalledOnce())
  })
})
