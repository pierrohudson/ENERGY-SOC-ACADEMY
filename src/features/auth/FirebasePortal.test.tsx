import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FirebaseSession } from '../../data/firebase/authRepository'
import FirebasePortal from './FirebasePortal'

const mocks = vi.hoisted(() => ({
  observeAuthorizedSession: vi.fn(),
  signInWithEmailPassword: vi.fn(),
  createStudentAccount: vi.fn(),
  signOutCurrentUser: vi.fn(),
  load: vi.fn(),
  listProfiles: vi.fn(),
  saveStudentProfile: vi.fn(),
  deleteModule: vi.fn(),
  deleteActivity: vi.fn(),
}))

vi.mock('../../data/firebase/authRepository', () => ({
  observeAuthorizedSession: mocks.observeAuthorizedSession,
  createStudentAccount: mocks.createStudentAccount,
  signInWithEmailPassword: mocks.signInWithEmailPassword,
  signOutCurrentUser: mocks.signOutCurrentUser,
}))

vi.mock('../../data/firebase/firebaseAcademyRepository', () => ({
  FirebaseAcademyRepository: class {
    load = mocks.load
    listProfiles = mocks.listProfiles
    saveStudentProfile = mocks.saveStudentProfile
    deleteModule = mocks.deleteModule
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
    mocks.saveStudentProfile.mockResolvedValue([])
    mocks.createStudentAccount.mockResolvedValue({ uid: 'demo-student-new', email: 'aluno.novo@energy-soc-academy.invalid' })
    mocks.signOutCurrentUser.mockResolvedValue(undefined)
  })

  it('soft-deletes a module only after administrator confirmation', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    mocks.load.mockResolvedValue({ schemaVersion: 1, modules: [{ id: 'demo-module', title: 'Módulo fictício', description: '', position: 1, published: true }], activities: [], submissions: [], evaluations: [], events: [] })
    mocks.listProfiles.mockResolvedValue([])
    mocks.deleteModule.mockResolvedValue({ schemaVersion: 1, modules: [], activities: [], submissions: [], evaluations: [], events: [] })
    render(<FirebasePortal />)
    await screen.findByRole('heading', { name: 'Olá, Admin fictício.' })
    fireEvent.click(screen.getByRole('button', { name: 'Módulos' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Excluir' }))
    expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/histórico de atividades vinculadas será preservado/i))
    await waitFor(() => expect(mocks.deleteModule).toHaveBeenCalledWith('demo-module'))
    confirm.mockRestore()
  })

  it('opens a module detail page with its resources when the module is clicked', async () => {
    mocks.load.mockResolvedValue({ schemaVersion: 1, modules: [{ id: 'demo-module', title: 'Módulo fictício', description: 'Descrição fictícia', position: 1, published: true, resources: [{ id: 'r1', title: 'Aula fictícia', kind: 'file', url: 'recursos/aula.pdf' }] }], activities: [], submissions: [], evaluations: [], events: [] })
    render(<FirebasePortal />)
    await screen.findByRole('heading', { name: 'Olá, Admin fictício.' })
    fireEvent.click(screen.getByRole('button', { name: 'Módulos' }))
    fireEvent.click(await screen.findByRole('button', { name: /Módulo fictício/ }))
    expect(await screen.findByRole('heading', { name: 'Módulo fictício' })).toBeInTheDocument()
    expect(screen.getByText('Aula fictícia')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Todos os módulos/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Todos os módulos/ }))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Módulo fictício' })).not.toBeInTheDocument())
  })

  it('creates Auth account and profile from username while retaining the administrator session', async () => {
    mocks.load.mockResolvedValue({ schemaVersion: 1, modules: [], activities: [], submissions: [], evaluations: [], events: [] })
    mocks.listProfiles.mockResolvedValue([])
    render(<FirebasePortal />)

    await screen.findByRole('heading', { name: 'Olá, Admin fictício.' })
    fireEvent.click(screen.getByRole('button', { name: 'Alunos' }))
    expect(screen.getByRole('heading', { name: 'Gerenciamento de alunos' })).toBeInTheDocument()
    expect(screen.getByLabelText('Usuário')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Usuário'), { target: { value: 'aluno.novo' } })
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'SenhaFicticia123' } })
    fireEvent.change(screen.getByLabelText('Nome de exibição'), { target: { value: 'Aluno de teste fictício' } })
    fireEvent.click(screen.getByRole('button', { name: 'Criar aluno' }))
    await waitFor(() => expect(mocks.createStudentAccount).toHaveBeenCalledWith('aluno.novo', 'SenhaFicticia123', 'Aluno de teste fictício'))
    expect(mocks.signOutCurrentUser).not.toHaveBeenCalled()
    expect(await screen.findByRole('button', { name: 'Criar aluno' })).toBeInTheDocument()
    expect(mocks.listProfiles).toHaveBeenCalled()
  })

  it('renders the official sidebar logo without a duplicated adjacent brand label', async () => {
    mocks.load.mockResolvedValue({ schemaVersion: 1, modules: [], activities: [], submissions: [], evaluations: [], events: [] })
    render(<FirebasePortal />)

    await screen.findByRole('heading', { name: 'Olá, Admin fictício.' })
    const logo = screen.getByRole('img', { name: 'Energy SOC Academy' })
    expect(logo).toHaveAttribute('src', expect.stringContaining('energy-soc-academy.webp.png'))
    expect(document.querySelector('.brand-copy')).not.toBeInTheDocument()
  })
  it('lets the signed-in user end the Firebase session from the data error screen', async () => {
    render(<FirebasePortal />)

    expect(await screen.findByRole('heading', { name: 'Não foi possível carregar os dados' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Encerrar sessão e voltar ao login' }))

    await waitFor(() => expect(mocks.signOutCurrentUser).toHaveBeenCalledOnce())
  })
})
