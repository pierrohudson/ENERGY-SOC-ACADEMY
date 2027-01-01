import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Moon,
  Play,
  Plus,
  Route,
  Sun,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import ActivityWorkspace from '../lab/ActivityWorkspace'
import { FirebaseAcademyRepository } from '../../data/firebase/firebaseAcademyRepository'
import {
  createStudentAccount,
  observeAuthorizedSession,
  signInWithEmailPassword,
  signOutCurrentUser,
  type FirebaseSession,
} from '../../data/firebase/authRepository'
import type { AcademyState, ModuleResource, Profile, UserRole } from '../../types/domain'
import {
  detectResourceKind,
  isDirectVideoUrl,
  isLocalResourcePath,
  isPreviewableFile,
  resolveResourceUrl,
  resourceEmbedUrl,
  resourceTitleFromUrl,
  validateModuleResources,
} from '../../lib/moduleResources'
import academyLogo from '../../assets/energy-soc-academy.webp.png'

type FirebasePage = 'overview' | 'modules' | 'activities' | 'progress' | 'students' | 'trail'

const pages: { id: FirebasePage; label: string; icon: typeof LayoutDashboard; adminOnly?: boolean }[] = [
  { id: 'overview', label: 'Visão geral', icon: LayoutDashboard },
  { id: 'modules', label: 'Módulos', icon: BookOpen },
  { id: 'activities', label: 'Laboratório', icon: Activity },
  { id: 'progress', label: 'Desempenho', icon: GraduationCap },
  { id: 'trail', label: 'Trilha', icon: Route },
  { id: 'students', label: 'Alunos', icon: UserRound, adminOnly: true },
]

export default function FirebasePortal({ onLeave }: { onLeave?: () => void } = {}) {
  const [session, setSession] = useState<FirebaseSession | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [academy, setAcademy] = useState<AcademyState | null>(null)
  const [loadingData, setLoadingData] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState<FirebasePage>('overview')
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('energy-soc-theme') === 'dark')
  const [moduleId, setModuleId] = useState('')
  const [moduleTitle, setModuleTitle] = useState('')
  const [moduleDescription, setModuleDescription] = useState('')
  const [modulePosition, setModulePosition] = useState('0')
  const [modulePublished, setModulePublished] = useState(true)
  const [moduleResources, setModuleResources] = useState<ModuleResource[]>([])
  const [resourceTitle, setResourceTitle] = useState('')
  const [resourceUrl, setResourceUrl] = useState('')
  const [resourceKind, setResourceKind] = useState<'auto' | ModuleResource['kind']>('auto')
  const [resourceDescription, setResourceDescription] = useState('')
  const [resourceFeedback, setResourceFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(null)
  const [showArchivedModules, setShowArchivedModules] = useState(false)
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [profileUid, setProfileUid] = useState('')
  const [studentUsername, setStudentUsername] = useState('')
  const [studentPassword, setStudentPassword] = useState('')
  const [profileName, setProfileName] = useState('')
  const [profileActive, setProfileActive] = useState(true)
  const [editingProfileUid, setEditingProfileUid] = useState('')
  const [trailKind, setTrailKind] = useState<'course' | 'module'>('course')
  const [trailTitle, setTrailTitle] = useState('')
  const [trailProvider, setTrailProvider] = useState('')
  const [trailUrl, setTrailUrl] = useState('')
  const [trailModuleId, setTrailModuleId] = useState('')
  const [trailPosition, setTrailPosition] = useState('0')
  const [trailAudience, setTrailAudience] = useState<'all' | 'selected'>('all')
  const [trailSelectedStudents, setTrailSelectedStudents] = useState<string[]>([])
  const [trailStudentFilter, setTrailStudentFilter] = useState('')
  const [trailCertificateLinks, setTrailCertificateLinks] = useState<Record<string, string>>({})
  const role: UserRole = session?.profile.role === 'admin' ? 'instructor' : 'student'
  const repository = useMemo(
    () => session ? new FirebaseAcademyRepository(session.user.uid, session.profile.role) : null,
    [session?.user.uid, session?.profile.role],
  )

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode)
    localStorage.setItem('energy-soc-theme', darkMode ? 'dark' : 'light')
  }, [darkMode])

  useEffect(() => {
    try {
      return observeAuthorizedSession(
        (nextSession) => {
          setSession(nextSession)
          setError(null)
          setAuthReady(true)
        },
        (authError) => {
          setSession(null)
          setError(authError instanceof Error ? authError.message : 'Não foi possível validar a sessão Firebase.')
          setAuthReady(true)
        },
      )
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : 'Não foi possível iniciar o Firebase.')
      setAuthReady(true)
    }
  }, [])

  useEffect(() => {
    if (!session || !repository) {
      setAcademy(null)
      return
    }
    let active = true
    setLoadingData(true)
    setAcademy(null)
    setError(null)
    void Promise.all([
      repository.load(),
      session.profile.role === 'admin' && repository.listProfiles ? repository.listProfiles() : Promise.resolve([]),
    ])
      .then(([state, loadedProfiles]) => {
        if (active) {
          setAcademy(state)
          if (session.profile.role === 'admin') setProfiles(loadedProfiles)
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar os dados autorizados.')
      })
      .finally(() => {
        if (active) setLoadingData(false)
      })
    return () => {
      active = false
    }
  }, [loadAttempt, repository, session])

  async function submitLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await signInWithEmailPassword(email.trim(), password)
      setPassword('')
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Não foi possível entrar com esta conta.')
    } finally {
      setBusy(false)
    }
  }

  async function logout(returnToDemo = false) {
    setBusy(true)
    setError(null)
    try {
      await signOutCurrentUser()
      if (returnToDemo && onLeave) onLeave()
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : 'Não foi possível encerrar a sessão.')
    } finally {
      setBusy(false)
    }
  }

  async function saveStudentProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!repository?.saveStudentProfile) return
    setBusy(true)
    setError(null)
    try {
      if (!editingProfileUid) {
        const created = await createStudentAccount(studentUsername, studentPassword, profileName)
        setProfileUid(created.uid)
        setStudentUsername('')
        setStudentPassword('')
      } else {
        await repository.saveStudentProfile({ id: profileUid.trim(), displayName: profileName, active: profileActive })
      }
      setProfiles(await repository.listProfiles?.() ?? [])
      setProfileUid('')
      setProfileName('')
      setProfileActive(true)
      setEditingProfileUid('')
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível salvar o perfil do aluno.')
    } finally {
      setBusy(false)
    }
  }

  async function loadProfiles() {
    if (!repository?.listProfiles) return
    setBusy(true)
    setError(null)
    try {
      setProfiles(await repository.listProfiles())
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Não foi possível consultar os perfis de alunos.')
    } finally {
      setBusy(false)
    }
  }

  async function saveTrailItem(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!repository?.createTrailItem || !session) return
    const studentIds = trailAudience === 'all'
      ? profiles.filter((profile) => profile.active).map((profile) => profile.id)
      : trailSelectedStudents
    if (studentIds.length === 0) {
      setError('Selecione pelo menos um aluno para a trilha.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const next = await repository.createTrailItem({
        kind: trailKind,
        title: trailTitle.trim(),
        provider: trailProvider.trim() || undefined,
        url: trailUrl.trim() || undefined,
        moduleId: trailKind === 'module' ? trailModuleId || undefined : undefined,
        position: Number(trailPosition) || 0,
      }, session.user.uid, studentIds)
      setAcademy(next)
      setTrailTitle('')
      setTrailProvider('')
      setTrailUrl('')
      setTrailModuleId('')
      setTrailPosition('0')
      setTrailSelectedStudents([])
      setTrailAudience('all')
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível adicionar o item à trilha.')
    } finally {
      setBusy(false)
    }
  }

  async function submitTrailCertificate(trailItemId: string, certificateUrl: string) {
    if (!repository?.submitTrailCertificate || !session) return
    setBusy(true)
    setError(null)
    try {
      setAcademy(await repository.submitTrailCertificate(trailItemId, session.user.uid, certificateUrl))
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Não foi possível enviar o certificado.')
    } finally {
      setBusy(false)
    }
  }

  async function uploadTrailCertificate(event: React.ChangeEvent<HTMLInputElement>, trailItemId: string) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !repository?.submitTrailCertificate || !session) return
    setBusy(true)
    setError(null)
    try {
      const { uploadTrailCertificateFile } = await import('../../data/firebase/firebaseClient')
      const certificateUrl = await uploadTrailCertificateFile(session.user.uid, trailItemId, file)
      setAcademy(await repository.submitTrailCertificate(trailItemId, session.user.uid, certificateUrl, file.name))
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Não foi possível enviar o certificado.')
    } finally {
      setBusy(false)
    }
  }

  function resetModuleForm() {
    setModuleId('')
    setModuleTitle('')
    setModuleDescription('')
    setModuleResources([])
    setResourceTitle('')
    setResourceUrl('')
    setResourceKind('auto')
    setResourceDescription('')
    setResourceFeedback(null)
  }

  function addModuleResource() {
    if (!resourceUrl.trim()) {
      setResourceFeedback({ kind: 'error', message: 'Informe a URL do recurso para adicioná-lo por URL, ou escolha um arquivo para envio automático.' })
      return
    }
    const kind = resourceKind === 'auto' ? detectResourceKind(resourceUrl) : resourceKind
    const draft: ModuleResource = {
      id: `resource-${crypto.randomUUID()}`,
      title: resourceTitle.trim() || resourceTitleFromUrl(resourceUrl),
      kind,
      url: resourceUrl,
      ...(resourceDescription.trim() ? { description: resourceDescription } : {}),
    }
    try {
      setModuleResources((current) => validateModuleResources([...current, draft]))
      setResourceTitle('')
      setResourceUrl('')
      setResourceKind('auto')
      setResourceDescription('')
      setResourceFeedback({ kind: 'success', message: 'Recurso adicionado à lista. Salve o módulo para publicar.' })
    } catch (resourceError) {
      setResourceFeedback({ kind: 'error', message: resourceError instanceof Error ? resourceError.message : 'Recurso inválido.' })
    }
  }

  async function saveModule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!repository) return
    setBusy(true)
    setError(null)
    try {
      const state = await repository.saveModule({
        id: moduleId || undefined,
        title: moduleTitle,
        description: moduleDescription,
        position: Number(modulePosition),
        published: modulePublished,
        resources: moduleResources,
      })
      setAcademy(state)
      resetModuleForm()
      setModulePosition(String(state.modules.reduce((max, item) => Math.max(max, item.position), -1) + 1))
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível salvar o módulo.')
    } finally {
      setBusy(false)
    }
  }

  const activeLabel = pages.find((item) => item.id === page)?.label ?? 'Academy'
  const reviewedCount = academy?.evaluations.length ?? 0
  const average = academy?.evaluations.length
    ? (academy.evaluations.reduce((sum, item) => sum + item.score, 0) / academy.evaluations.length).toFixed(1)
    : '—'
  const pendingCount = academy?.submissions.filter((item) => item.status === 'submitted').length ?? 0
  const visibleModules = academy
    ? academy.modules.filter((module) => !module.deletedAt && (showArchivedModules || !module.archived)).slice().sort((left, right) => left.position - right.position)
    : []
  const selectedModule = visibleModules.find((module) => module.id === selectedModuleId) ?? null
  const selectedIndex = selectedModule ? visibleModules.findIndex((module) => module.id === selectedModule.id) : -1
  const previousModule = selectedIndex > 0 ? visibleModules[selectedIndex - 1] : null
  const nextModule = selectedIndex >= 0 && selectedIndex < visibleModules.length - 1 ? visibleModules[selectedIndex + 1] : null
  const openModule = (moduleId: string) => {
    setSelectedModuleId(moduleId)
    setPage('modules')
  }
  const editModule = (module: AcademyState['modules'][number]) => {
    setModuleId(module.id)
    setModuleTitle(module.title)
    setModuleDescription(module.description)
    setModulePosition(String(module.position))
    setModulePublished(module.published)
    setModuleResources(module.resources ?? [])
    setSelectedModuleId(null)
  }

  return (
    <div className="app-shell firebase-shell">
      {mobileMenuOpen && <button aria-label="Fechar menu" className="sidebar-backdrop" onClick={() => setMobileMenuOpen(false)} />}
      <aside className={`sidebar ${mobileMenuOpen ? 'sidebar-open' : ''}`}>
        <div className="brand brand-logo-wrap">
          <img alt="Energy SOC Academy" className="brand-logo" src={academyLogo} />
          <button aria-label="Fechar menu" className="icon-button mobile-close" onClick={() => setMobileMenuOpen(false)}><X size={19} /></button>
        </div>
        <div className="nav-caption">APRENDIZAGEM</div>
        <nav aria-label="Navegação principal" className="main-nav">
          {pages.filter((item) => !item.adminOnly || session?.profile.role === 'admin').map(({ id, label, icon: Icon }) => (
            <button
              aria-current={page === id ? 'page' : undefined}
              className={`nav-item ${page === id ? 'nav-item-active' : ''}`}
              key={id}
              onClick={() => { setPage(id); setMobileMenuOpen(false); if (id === 'modules') setSelectedModuleId(null) }}
            ><Icon size={18} /><span>{label}</span></button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          {session && <div className="profile-card">
            <div className="profile-avatar">{session.profile.displayName.slice(0, 2).toLocaleUpperCase('pt-BR')}</div>
            <div className="profile-copy"><strong>{session.profile.displayName}</strong><span>{session.profile.role === 'admin' ? 'Administrador' : 'Aluno'}</span></div>
          </div>}
          {onLeave && (
            <button className="button button-outline button-small" onClick={() => void logout(true)} disabled={busy}>
              Abrir demonstração local
            </button>
          )}
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button aria-label="Abrir menu" className="icon-button mobile-menu-button" onClick={() => setMobileMenuOpen(true)}><Menu size={21} /></button>
          <div className="breadcrumb"><span>Academy</span><span className="breadcrumb-separator">/</span><strong>{session ? activeLabel : 'Acesso Firebase'}</strong></div>
          <div className="topbar-actions">
            {session && <button className="icon-button" aria-label="Sair da conta" title="Sair da conta" disabled={busy} onClick={() => void logout()}><LogOut size={18} /></button>}
            <button
              aria-label={darkMode ? 'Ativar tema claro' : 'Ativar tema escuro'}
              className="icon-button theme-toggle"
              onClick={() => setDarkMode((value) => !value)}
            >{darkMode ? <Sun size={18} /> : <Moon size={18} />}</button>
          </div>
        </header>

        {error && <div className="error-message" role="alert">{error}</div>}
        {!authReady ? (
          <div className="placeholder-page"><p>Validando sessão Firebase…</p></div>
        ) : !session ? (
          <div className="page-content firebase-login-wrap">
            <section className="panel firebase-login-panel">
              <h1>Entrar na Academy</h1>
              <form className="firebase-login-form" onSubmit={(event) => void submitLogin(event)}>
                <label className="form-field">Usuário ou e-mail
                  <input autoComplete="username" onChange={(event) => setEmail(event.target.value)} required type="text" value={email} />
                </label>
                <label className="form-field">Senha
                  <input autoComplete="current-password" onChange={(event) => setPassword(event.target.value)} required type="password" value={password} />
                </label>
                <button className="button button-primary" disabled={busy} type="submit">{busy ? 'Validando…' : 'Entrar'}</button>
              </form>
              {error && (
                <button className="button button-outline" disabled={busy} onClick={() => void logout()} type="button">
                  <LogOut size={15} /> Encerrar sessão Firebase
                </button>
              )}
            </section>
          </div>
        ) : loadingData || (!academy && !error) || !repository ? (
          <div className="placeholder-page" aria-live="polite">
            <div className="eyebrow">FIRESTORE</div><h1>Carregando dados autorizados</h1><p>Os dados não são copiados para armazenamento local.</p>
          </div>
        ) : !academy ? (
          <div className="placeholder-page">
            <div className="eyebrow">FIRESTORE</div><h1>Não foi possível carregar os dados</h1>
            <p>A demonstração local não foi ativada como alternativa. Verifique a conexão e as permissões da conta.</p>
            <button className="button button-outline" onClick={() => setLoadAttempt((value) => value + 1)}>Tentar novamente</button>
            <button className="button button-outline" disabled={busy} onClick={() => void logout()} type="button">
              <LogOut size={15} /> Encerrar sessão e voltar ao login
            </button>
          </div>
        ) : page === 'activities' ? (
          <ActivityWorkspace
            actorId={session.user.uid}
            darkMode={darkMode}
            onChange={setAcademy}
            onError={setError}
            operations={repository}
            persistenceMode="firebase"
            role={role}
            state={academy}
          />
        ) : page === 'students' && session.profile.role === 'admin' ? (
          <div className="page-content">
            <div className="lab-heading"><div className="eyebrow">ADMINISTRAÇÃO · PERFIS FIREBASE</div><h1>Gerenciamento de alunos</h1><p>Crie a conta e o perfil do aluno sem encerrar a sessão administrativa.</p></div>
            <form className="panel firebase-module-form" onSubmit={(event) => void saveStudentProfile(event)}>
              <div className="panel-heading"><div><div className="eyebrow">PERFIL DE ALUNO</div><h2>{editingProfileUid ? 'Editar aluno' : 'Cadastrar aluno'}</h2></div></div>
              <div className="form-grid">
                {!editingProfileUid && <>
                  <label className="form-field">Usuário
                    <input autoComplete="off" maxLength={32} onChange={(event) => setStudentUsername(event.target.value)} pattern="[A-Za-z0-9][A-Za-z0-9._-]{2,31}" required value={studentUsername} />
                  </label>
                  <label className="form-field">Senha
                    <input autoComplete="new-password" minLength={8} maxLength={128} onChange={(event) => setStudentPassword(event.target.value)} required type="password" value={studentPassword} />
                  </label>
                </>}
                {editingProfileUid && <label className="form-field">UID Firebase Auth<input disabled value={profileUid} /></label>}
                <label className="form-field">Nome de exibição
                  <input maxLength={120} onChange={(event) => setProfileName(event.target.value)} required value={profileName} />
                </label>
                {editingProfileUid && <label className="form-field">Status
                  <select onChange={(event) => setProfileActive(event.target.value === 'active')} value={profileActive ? 'active' : 'inactive'}>
                    <option value="active">Ativo</option><option value="inactive">Inativo</option>
                  </select>
                </label>}
              </div>
              <div className="form-actions"><span className="local-hint">O usuário será convertido em username@energy-soc-academy.invalid. A senha é enviada somente ao Firebase Auth.</span><button className="button button-outline" onClick={() => { setEditingProfileUid(''); setProfileUid(''); setStudentUsername(''); setStudentPassword(''); setProfileName(''); setProfileActive(true) }} type="button">Limpar</button><button className="button button-primary" disabled={busy} type="submit">{editingProfileUid ? 'Salvar perfil' : 'Criar aluno'}</button></div>
            </form>
            <section className="panel firebase-data-panel">
              <div className="panel-heading"><div><div className="eyebrow">CONSULTA</div><h2>Alunos cadastrados</h2></div><button className="button button-outline button-small" disabled={busy} onClick={() => void loadProfiles()} type="button">Atualizar lista</button></div>
              {profiles.map((profile) => <div className="module-row" key={profile.id}><div className="module-info"><strong>{profile.displayName}</strong><span>UID: {profile.id}</span></div><div className="module-status">{profile.active ? 'Ativo' : 'Inativo'}</div><button className="button button-outline button-small" onClick={() => { setEditingProfileUid(profile.id); setProfileUid(profile.id); setProfileName(profile.displayName); setProfileActive(profile.active ?? false) }}>Editar</button><button className="button button-outline button-small" disabled={busy} onClick={() => { setBusy(true); void repository.saveStudentProfile?.({ id: profile.id, displayName: profile.displayName, active: !profile.active }).then(setProfiles).catch((saveError: unknown) => setError(saveError instanceof Error ? saveError.message : 'Não foi possível alterar o status.')).finally(() => setBusy(false)) }}>{profile.active ? 'Desativar' : 'Ativar'}</button></div>)}
              {profiles.length === 0 && <p className="empty-state">Carregue a lista para consultar os perfis de aluno existentes.</p>}
            </section>
          </div>
        ) : page === 'trail' ? (
          <div className="page-content">
            <div className="lab-heading"><h1>Trilha de aprendizado</h1></div>
            {session.profile.role === 'admin' ? (
              <>
                <form className="panel firebase-module-form" onSubmit={(event) => void saveTrailItem(event)}>
                  <div className="panel-heading"><div><h2>Adicionar item à trilha</h2></div></div>
                  <div className="form-grid">
                    <label className="form-field">Tipo
                      <select onChange={(event) => setTrailKind(event.target.value as 'course' | 'module')} value={trailKind}>
                        <option value="course">Curso externo (certificado)</option>
                        <option value="module">Módulo da plataforma</option>
                      </select>
                    </label>
                    <label className="form-field">Título
                      <input maxLength={200} onChange={(event) => setTrailTitle(event.target.value)} required value={trailTitle} />
                    </label>
                    <label className="form-field">Plataforma / fornecedor
                      <input maxLength={120} onChange={(event) => setTrailProvider(event.target.value)} value={trailProvider} />
                    </label>
                    {trailKind === 'course' ? (
                      <label className="form-field">Link do curso
                        <input maxLength={2000} onChange={(event) => setTrailUrl(event.target.value)} placeholder="https://…" value={trailUrl} />
                      </label>
                    ) : (
                      <label className="form-field">Módulo da plataforma
                        <select onChange={(event) => setTrailModuleId(event.target.value)} required value={trailModuleId}>
                          <option value="">Selecione um módulo</option>
                          {academy.modules.filter((module) => !module.archived).map((module) => (
                            <option key={module.id} value={module.id}>{module.title}</option>
                          ))}
                        </select>
                      </label>
                    )}
                    <label className="form-field">Posição na trilha
                      <input min={0} onChange={(event) => setTrailPosition(event.target.value)} type="number" value={trailPosition} />
                    </label>
                  </div>
                  <fieldset className="form-field">
                    <legend>Para quem?</legend>
                    <label className="checkbox-row"><input checked={trailAudience === 'all'} onChange={() => setTrailAudience('all')} type="radio" /> Todos os alunos ativos</label>
                    <label className="checkbox-row"><input checked={trailAudience === 'selected'} onChange={() => setTrailAudience('selected')} type="radio" /> Apenas alguns alunos</label>
                    {trailAudience === 'selected' && (
                      <div className="trail-student-picker">
                        {profiles.filter((profile) => profile.active).map((profile) => (
                          <label className="checkbox-row" key={profile.id}>
                            <input checked={trailSelectedStudents.includes(profile.id)} onChange={(event) => setTrailSelectedStudents((current) => event.target.checked ? [...current, profile.id] : current.filter((id) => id !== profile.id))} type="checkbox" /> {profile.displayName}
                          </label>
                        ))}
                        {profiles.filter((profile) => profile.active).length === 0 && <p className="empty-state">Nenhum aluno ativo cadastrado.</p>}
                      </div>
                    )}
                  </fieldset>
                  <div className="form-actions">
                    <button className="button button-primary" disabled={busy} type="submit">Adicionar à trilha</button>
                  </div>
                </form>

                <section className="panel firebase-data-panel">
                  <div className="panel-heading"><div><h2>Trilha de cada aluno</h2></div>
                    <label className="form-field trail-filter-field">Aluno
                      <select onChange={(event) => setTrailStudentFilter(event.target.value)} value={trailStudentFilter}>
                        <option value="">Todos os alunos</option>
                        {profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.displayName}</option>)}
                      </select>
                    </label>
                  </div>
                  {academy.trailItems.slice().sort((left, right) => left.position - right.position).map((item) => {
                    const assignments = academy.trailAssignments.filter((assignment) => assignment.trailItemId === item.id && (!trailStudentFilter || assignment.studentId === trailStudentFilter))
                    return (
                      <div className="trail-item" key={item.id}>
                        <div className="trail-item-header">
                          <strong>{item.title}</strong>
                          <span>{item.kind === 'course' ? 'Curso externo' : 'Módulo da plataforma'}{item.provider ? ` · ${item.provider}` : ''}</span>
                        </div>
                        {assignments.length === 0 && <p className="empty-state">Nenhum aluno nesta trilha.</p>}
                        {assignments.map((assignment) => {
                          const student = profiles.find((profile) => profile.id === assignment.studentId)
                          return (
                            <div className="trail-assignment-row" key={assignment.id}>
                              <span className="trail-student-name">{student?.displayName ?? assignment.studentId}</span>
                              <span className={`trail-status trail-status-${assignment.status}`}>{assignment.status === 'completed' ? 'Concluído' : assignment.status === 'submitted' ? 'Certificado enviado' : 'Pendente'}</span>
                              {assignment.certificateUrl && <a className="text-button" href={assignment.certificateUrl} rel="noreferrer" target="_blank">Ver certificado <ExternalLink size={14} /></a>}
                              <button className="button button-outline button-small" disabled={busy} onClick={() => { setBusy(true); void repository.reviewTrailAssignment?.(item.id, assignment.studentId, session.user.uid, assignment.status !== 'completed').then(setAcademy).catch((reviewError: unknown) => setError(reviewError instanceof Error ? reviewError.message : 'Não foi possível atualizar a trilha.')).finally(() => setBusy(false)) }} type="button">
                                {assignment.status === 'completed' ? 'Desmarcar' : 'Marcar como concluído'}
                              </button>
                              <button aria-label={`Remover ${student?.displayName ?? assignment.studentId} da trilha`} className="icon-button" disabled={busy} onClick={() => { setBusy(true); void repository.unassignTrailAssignment?.(item.id, assignment.studentId, session.user.uid).then(setAcademy).catch((removeError: unknown) => setError(removeError instanceof Error ? removeError.message : 'Não foi possível remover da trilha.')).finally(() => setBusy(false)) }} type="button"><X size={15} /></button>
                            </div>
                          )
                        })}
                      </div>
                    )
                  })}
                  {academy.trailItems.length === 0 && <p className="empty-state">Nenhum item na trilha ainda. Adicione um curso ou módulo acima.</p>}
                </section>
              </>
            ) : (
              <section className="panel firebase-data-panel">
                <div className="panel-heading"><div><h2>Minha trilha</h2></div></div>
                {academy.trailAssignments.filter((assignment) => assignment.studentId === session.user.uid).slice().sort((left, right) => new Date(left.assignedAt).getTime() - new Date(right.assignedAt).getTime()).map((assignment) => (
                  <div className="trail-item" key={assignment.id}>
                    <div className="trail-item-header">
                      <strong>{assignment.title}</strong>
                      <span>{assignment.kind === 'course' ? 'Curso externo' : 'Módulo da plataforma'}{assignment.provider ? ` · ${assignment.provider}` : ''}</span>
                    </div>
                    <span className={`trail-status trail-status-${assignment.status}`}>{assignment.status === 'completed' ? 'Concluído' : assignment.status === 'submitted' ? 'Certificado enviado' : 'Pendente'}</span>
                    {assignment.kind === 'course' && assignment.url && <a className="text-button" href={assignment.url} rel="noreferrer" target="_blank">Acessar curso <ExternalLink size={14} /></a>}
                    {assignment.kind === 'module' && assignment.moduleId && <button className="text-button" onClick={() => openModule(assignment.moduleId!)} type="button">Abrir módulo <ArrowRight size={14} /></button>}
                    {assignment.kind === 'course' && assignment.status !== 'completed' && (
                      <div className="trail-certificate-form">
                        <label className="form-field">Link do certificado
                          <input maxLength={2000} onChange={(event) => setTrailCertificateLinks((current) => ({ ...current, [assignment.trailItemId]: event.target.value }))} placeholder="https://…" value={trailCertificateLinks[assignment.trailItemId] ?? ''} />
                        </label>
                        <button className="button button-primary button-small" disabled={busy || !(trailCertificateLinks[assignment.trailItemId] ?? '').trim()} onClick={() => void submitTrailCertificate(assignment.trailItemId, trailCertificateLinks[assignment.trailItemId].trim())} type="button">Enviar certificado</button>
                        <label className="button button-outline button-small">
                          Enviar arquivo
                          <input accept=".pdf,.jpg,.jpeg,.png,.webp" className="sr-only" onChange={(event) => void uploadTrailCertificate(event, assignment.trailItemId)} type="file" />
                        </label>
                      </div>
                    )}
                    {assignment.certificateUrl && <a className="text-button" href={assignment.certificateUrl} rel="noreferrer" target="_blank">Ver certificado enviado <ExternalLink size={14} /></a>}
                  </div>
                ))}
                {academy.trailAssignments.filter((assignment) => assignment.studentId === session.user.uid).length === 0 && <p className="empty-state">Nenhum item na sua trilha ainda.</p>}
              </section>
            )}
          </div>
        ) : page === 'overview' ? (
          <div className="page-content">
            <div className="welcome-row">
              <div>
                <h1>Olá, {session.profile.displayName}<span className="accent">.</span></h1></div>
              <button className="button button-primary" onClick={() => setPage('activities')}>Abrir laboratório <ArrowRight size={16} /></button>
            </div>
            <section aria-label="Resumo da formação" className="stat-grid">
              <StatCard label={role === 'student' ? 'ATIVIDADES DISPONÍVEIS' : 'ATIVIDADES CADASTRADAS'} value={String(role === 'student' ? academy.activities.filter((item) => item.published).length : academy.activities.length).padStart(2, '0')} icon={<Activity size={19} />} />
              <StatCard label={role === 'student' ? 'AVALIAÇÕES' : 'AGUARDANDO CORREÇÃO'} value={String(role === 'student' ? reviewedCount : pendingCount).padStart(2, '0')} icon={<GraduationCap size={19} />} />
              <StatCard label="MÉDIA DE DESEMPENHO" value={average} icon={<BookOpen size={19} />} />
            </section>
            <section className="panel firebase-data-panel">
              <div className="panel-heading"><div><h2>Módulos</h2></div><button className="text-button" onClick={() => setPage('modules')}>Ver módulos <ArrowRight size={15} /></button></div>
              {academy.modules.filter((module) => !module.archived).slice().sort((left, right) => left.position - right.position).map((module) => (
                <button className="module-row module-row-open" key={module.id} onClick={() => openModule(module.id)} type="button">
                  <div className="module-number">{String(module.position).padStart(2, '0')}</div>
                  <div className="module-info"><strong>{module.title}</strong><span>{academy.activities.filter((item) => item.moduleId === module.id && item.published).length} atividades liberadas{(module.resources?.length ?? 0) > 0 ? ` · ${module.resources!.length} ${module.resources!.length === 1 ? 'recurso' : 'recursos'}` : ''}</span></div>
                  <div className="module-status">{module.published ? 'Disponível' : 'Rascunho'}</div>
                  <ArrowRight size={15} className="module-row-arrow" />
                </button>
              ))}
              {academy.modules.length === 0 && <p className="empty-state">Nenhum módulo publicado está disponível para esta conta.</p>}
            </section>
          </div>
        ) : page === 'modules' ? (
          <div className="page-content">
            <div className="lab-heading"><h1>Módulos</h1></div>
            {selectedModule ? (
              <div className="module-detail">
                <button className="text-button module-back" onClick={() => setSelectedModuleId(null)} type="button"><ArrowLeft size={15} /> Todos os módulos</button>
                <section className="panel module-detail-header">
                  <div className="module-number module-number-large">{String(selectedModule.position).padStart(2, '0')}</div>
                  <div className="module-detail-title">
                    <div className="eyebrow">MÓDULO {String(selectedModule.position).padStart(2, '0')} · {selectedModule.archived ? 'ARQUIVADO' : selectedModule.published ? 'DISPONÍVEL' : 'RASCUNHO'}</div>
                    <h2>{selectedModule.title}</h2>
                    {selectedModule.description && <p>{selectedModule.description}</p>}
                    <p className="module-detail-meta">{(selectedModule.resources?.length ?? 0)} {(selectedModule.resources?.length ?? 0) === 1 ? 'recurso' : 'recursos'} · {academy.activities.filter((item) => item.moduleId === selectedModule.id && !item.deletedAt && !item.archived && (session.profile.role === 'admin' || item.published)).length} atividades</p>
                  </div>
                  {session.profile.role === 'admin' && (
                    <div className="module-detail-actions">
                      <button className="button button-outline button-small" disabled={selectedModule.archived} onClick={() => editModule(selectedModule)} type="button">Editar</button>
                      <button className="button button-outline button-small" onClick={() => {
                        const verb = selectedModule.archived ? 'restaurar' : 'arquivar'
                        if (!window.confirm(`Deseja ${verb} o módulo “${selectedModule.title}”? Os dados vinculados serão preservados.`)) return
                        void repository.setModuleArchived?.(selectedModule.id, !selectedModule.archived).then(setAcademy).catch((archiveError: unknown) => setError(archiveError instanceof Error ? archiveError.message : 'Não foi possível alterar o módulo.'))
                      }} type="button">{selectedModule.archived ? 'Restaurar' : 'Arquivar'}</button>
                      <button className="button button-danger button-small" onClick={() => {
                        if (!window.confirm(`Excluir o módulo “${selectedModule.title}”? O módulo será removido das listagens; histórico de atividades vinculadas será preservado.`)) return
                        void repository.deleteModule?.(selectedModule.id).then(setAcademy).catch((deleteError: unknown) => setError(deleteError instanceof Error ? deleteError.message : 'Não foi possível excluir o módulo.'))
                      }} type="button">Excluir</button>
                    </div>
                  )}
                </section>
                <section className="panel firebase-data-panel">
                  <div className="panel-heading"><div><div className="eyebrow">CONTEÚDO DO MÓDULO</div><h2>Arquivos, vídeos e links</h2></div></div>
                  {(selectedModule.resources?.length ?? 0) > 0 ? (
                    <div className="module-resources-list">
                      {selectedModule.resources!.map((resource) => <ModuleResourceViewer key={resource.id} resource={resource} />)}
                    </div>
                  ) : (
                    <p className="empty-state">Este módulo ainda não tem arquivos, vídeos ou links cadastrados.</p>
                  )}
                </section>
                <section className="panel firebase-data-panel">
                  <div className="panel-heading"><div><div className="eyebrow">PRÁTICA</div><h2>Atividades do módulo</h2></div></div>
                  {academy.activities.filter((item) => item.moduleId === selectedModule.id && !item.deletedAt && !item.archived && (session.profile.role === 'admin' || item.published)).map((activity) => (
                    <div className="module-row" key={activity.id}>
                      <div className="module-info"><strong>{activity.title}</strong><span>{activity.questions.length} {activity.questions.length === 1 ? 'questão' : 'questões'}</span></div>
                      <button className="button button-outline button-small" onClick={() => setPage('activities')} type="button">Abrir no laboratório <ArrowRight size={14} /></button>
                    </div>
                  ))}
                  {academy.activities.filter((item) => item.moduleId === selectedModule.id && !item.deletedAt && !item.archived && (session.profile.role === 'admin' || item.published)).length === 0 && <p className="empty-state">Nenhuma atividade publicada neste módulo.</p>}
                </section>
                <nav aria-label="Navegação entre módulos" className="module-detail-nav">
                  {previousModule ? <button className="button button-outline" onClick={() => setSelectedModuleId(previousModule.id)} type="button"><ChevronLeft size={15} /> {previousModule.title}</button> : <span />}
                  {nextModule ? <button className="button button-outline" onClick={() => setSelectedModuleId(nextModule.id)} type="button">{nextModule.title} <ChevronRight size={15} /></button> : <span />}
                </nav>
              </div>
            ) : (<>
            {session.profile.role === 'admin' && <form className="panel firebase-module-form" onSubmit={(event) => void saveModule(event)}>
              <div className="panel-heading"><div><div className="eyebrow">ADMINISTRAÇÃO</div><h2>{moduleId ? 'Editar módulo' : 'Novo módulo'}</h2></div>
                {moduleId && <button className="text-button" onClick={() => {
                  resetModuleForm()
                  setModulePublished(true)
                }} type="button">Cancelar edição</button>}
              </div>
              <div className="form-grid">
                <label className="form-field">Título
                  <input maxLength={200} onChange={(event) => setModuleTitle(event.target.value)} required value={moduleTitle} />
                </label>
                <label className="form-field">Posição
                  <input min={0} onChange={(event) => setModulePosition(event.target.value)} required type="number" value={modulePosition} />
                </label>
                <label className="form-field form-span">Descrição
                  <textarea maxLength={2000} onChange={(event) => setModuleDescription(event.target.value)} rows={2} value={moduleDescription} />
                </label>
                <label className="form-field">Disponibilidade
                  <select onChange={(event) => setModulePublished(event.target.value === 'published')} value={modulePublished ? 'published' : 'draft'}>
                    <option value="published">Publicado</option>
                    <option value="draft">Rascunho</option>
                  </select>
                </label>
              </div>
              <div className="form-actions"><span className="local-hint">Módulos arquivados não são excluídos; tentativas existentes preservam seus snapshots.</span><button className="button button-primary" disabled={busy} type="submit">{moduleId ? 'Salvar módulo' : 'Criar módulo'}</button></div>
              <div className="module-resources-editor">
                <div className="panel-heading"><div><div className="eyebrow">CONTEÚDO DO MÓDULO</div><h3>Arquivos, vídeos e links</h3></div></div>
                {resourceFeedback && <div className={resourceFeedback.kind === 'success' ? 'success-message' : 'error-message'} role={resourceFeedback.kind === 'error' ? 'alert' : 'status'}>{resourceFeedback.message}</div>}
                {moduleResources.length > 0 && <ul className="resource-draft-list">
                  {moduleResources.map((resource) => (
                    <li key={resource.id}>
                      <span className="resource-kind-badge">{resourceKindLabel(resource.kind)}</span>
                      <strong>{resource.title}</strong>
                      <span className="resource-draft-url">{resource.url}</span>
                      <button aria-label={`Remover recurso ${resource.title}`} className="icon-button" onClick={() => setModuleResources((current) => current.filter((item) => item.id !== resource.id))} type="button"><Trash2 size={15} /></button>
                    </li>
                  ))}
                </ul>}
                <div className="form-grid">
                  <label className="form-field">Título do recurso
                    <input maxLength={120} onChange={(event) => setResourceTitle(event.target.value)} placeholder="Ex.: Aula de triagem de alertas" value={resourceTitle} />
                  </label>
                  <label className="form-field">URL do recurso
                    <input maxLength={2048} onChange={(event) => setResourceUrl(event.target.value)} placeholder="https://… ou recursos/nome-do-arquivo.pdf" value={resourceUrl} />
                  </label>
                  <label className="form-field">Tipo
                    <select onChange={(event) => setResourceKind(event.target.value as 'auto' | ModuleResource['kind'])} value={resourceKind}>
                      <option value="auto">Detectar automaticamente</option>
                      <option value="video">Vídeo</option>
                      <option value="file">Arquivo</option>
                      <option value="link">Link</option>
                    </select>
                  </label>
                  <label className="form-field form-span">Descrição do recurso (opcional)
                    <input maxLength={500} onChange={(event) => setResourceDescription(event.target.value)} value={resourceDescription} />
                  </label>
                </div>
                <div className="form-actions"><span className="local-hint">Sem custo extra: suba o arquivo no Google Drive (grátis), compartilhe como “qualquer pessoa com o link” e cole o link aqui; ou coloque o arquivo em <code>public/recursos/</code> no repositório e use <code>recursos/nome-do-arquivo.pdf</code>. PDFs, imagens e vídeos do Drive e do YouTube/Vimeo abrem dentro da plataforma para o aluno ler e assistir.</span><button className="button button-outline" disabled={!resourceUrl.trim()} onClick={addModuleResource} type="button"><Plus size={15} /> Adicionar por URL</button></div>
                {resourceUrl.trim() && (isLocalResourcePath(resourceUrl) || /^https?:\/\//i.test(resourceUrl.trim())) && (
                  <div className="resource-preview">
                    <p className="local-hint">Pré-visualização do recurso (como o aluno verá):</p>
                    <ModuleResourceViewer resource={{ id: 'preview', title: resourceTitle.trim() || 'Pré-visualização', kind: resourceKind === 'auto' ? detectResourceKind(resourceUrl) : resourceKind, url: resourceUrl, ...(resourceDescription.trim() ? { description: resourceDescription } : {}) }} />
                  </div>
                )}
              </div>
            </form>}
            {session.profile.role === 'admin' && <button className="text-button" onClick={() => setShowArchivedModules((value) => !value)}>{showArchivedModules ? 'Ocultar arquivados' : 'Ver arquivados'}</button>}
            <section className="panel firebase-data-panel">
              {visibleModules.map((module) => (
                <div className="module-row" key={module.id}>
                  <div className="module-number">{String(module.position).padStart(2, '0')}</div>
                  <button className="module-info module-info-open" onClick={() => setSelectedModuleId(module.id)} type="button">
                    <strong>{module.title}</strong>
                  </button>
                  <div className="module-status">{module.archived ? 'Arquivado' : module.published ? 'Disponível' : 'Rascunho'}</div>
                  {session.profile.role === 'admin' && <>
                    <button className="button button-outline button-small" disabled={module.archived} onClick={() => editModule(module)} type="button">Editar</button>
                    <button className="button button-outline button-small" onClick={() => {
                      const verb = module.archived ? 'restaurar' : 'arquivar'
                      if (!window.confirm(`Deseja ${verb} o módulo “${module.title}”? Os dados vinculados serão preservados.`)) return
                      void repository.setModuleArchived?.(module.id, !module.archived).then(setAcademy).catch((archiveError: unknown) => setError(archiveError instanceof Error ? archiveError.message : 'Não foi possível alterar o módulo.'))
                    }} type="button">{module.archived ? 'Restaurar' : 'Arquivar'}</button>
                    <button className="button button-danger button-small" onClick={() => {
                      if (!window.confirm(`Excluir o módulo “${module.title}”? O módulo será removido das listagens; histórico de atividades vinculadas será preservado.`)) return
                      void repository.deleteModule?.(module.id).then(setAcademy).catch((deleteError: unknown) => setError(deleteError instanceof Error ? deleteError.message : 'Não foi possível excluir o módulo.'))
                    }} type="button">Excluir</button>
                  </>}
                </div>
              ))}
              {academy.modules.filter((module) => !module.deletedAt && (showArchivedModules || !module.archived)).length === 0 && <p className="empty-state">Nenhum módulo nesta lista.</p>}
              {session.profile.role === 'admin' && <p className="local-hint">Excluir oculta o módulo e preserva atividades e histórico vinculados.</p>}
            </section>
            </>)}
          </div>
        ) : (
          <div className="page-content">
            <div className="lab-heading"><div className="eyebrow">{session.profile.role === 'admin' ? 'VISÃO CONSOLIDADA' : 'HISTÓRICO INDIVIDUAL'}</div><h1>Desempenho</h1><p>{session.profile.role === 'admin' ? 'Indicadores e histórico das atividades carregadas para correção.' : 'Avaliações e tentativas vinculadas à conta ativa.'}</p></div>
            {session.profile.role === 'admin' && <section aria-label="Indicadores consolidados" className="stat-grid"><StatCard label="ALUNOS ATIVOS" value={String(profiles.filter((profile) => profile.active).length).padStart(2, '0')} icon={<UserRound size={19} />} /><StatCard label="TENTATIVAS" value={String(academy.submissions.length).padStart(2, '0')} icon={<Activity size={19} />} /><StatCard label="AGUARDANDO CORREÇÃO" value={String(pendingCount).padStart(2, '0')} icon={<GraduationCap size={19} />} /><StatCard label="MÉDIA DAS AVALIAÇÕES" value={average} icon={<BookOpen size={19} />} /></section>}
            {session.profile.role === 'admin' && <button className="button button-outline button-small" onClick={() => void loadProfiles()}>Atualizar indicadores de alunos</button>}
            <section className="panel firebase-data-panel">
              {academy.submissions.slice().sort((left, right) => (right.submittedAt ?? right.createdAt).localeCompare(left.submittedAt ?? left.createdAt)).map((submission) => {
                const evaluation = academy.evaluations.find((item) => item.submissionId === submission.id && item.studentId === submission.studentId)
                const student = session.profile.role === 'admin' ? profiles.find((profile) => profile.id === submission.studentId) : session.profile
                return <details className="performance-detail" key={`${submission.studentId}__${submission.id}`}><summary className="activity-row"><div className="activity-type-icon"><GraduationCap size={17} /></div><div className="activity-copy"><strong>{submission.snapshot.title}</strong><span>{student?.displayName ?? `UID ${submission.studentId}`} · Tentativa {submission.attempt} · {new Date(submission.submittedAt ?? submission.createdAt).toLocaleDateString('pt-BR')}</span></div><span className="activity-due">{evaluation ? `${evaluation.score.toFixed(1)} / 10` : statusLabelForPortal(submission.status)}</span></summary><div className="performance-answers">{submission.snapshot.questions.map((question, index) => { const answer = evaluation?.answers.find((item) => item.questionId === question.id); return <article key={question.id}><h3>{String(index + 1).padStart(2, '0')} · {question.prompt}</h3><p className="locked-answer">{submission.answers[question.id] || 'Sem resposta.'}</p>{evaluation && <p className="individual-feedback"><strong>Nota:</strong> {answer?.awardedPoints ?? 0} / {question.points} pontos{answer?.feedback ? ` · Feedback: ${answer.feedback}` : ''}</p>}</article> })}{evaluation && <div className="grade-feedback"><div className="grade-display">{evaluation.score.toFixed(1)}<span> / 10</span></div><div><strong>Feedback geral</strong><p>{evaluation.feedback || 'Sem feedback geral.'}</p></div></div>}{session.profile.role === 'admin' && <button className="button button-outline button-small" disabled={busy} onClick={() => { if (!window.confirm('Excluir esta tentativa? A nota e as respostas serão removidas e não poderão ser desfeitas.')) return; setBusy(true); void repository.deleteSubmission(submission.id, session.profile.uid, submission.studentId).then(setAcademy).catch((deleteError: unknown) => setError(deleteError instanceof Error ? deleteError.message : 'Não foi possível excluir a tentativa.')).finally(() => setBusy(false)) }}><Trash2 size={15} /> Excluir tentativa</button>}</div></details>
              })}
              {academy.submissions.length === 0 && <p className="empty-state">Nenhuma tentativa disponível para este perfil.</p>}
            </section>
          </div>
        )}
        <footer className="page-footer">
          {onLeave && <button className="reset-demo-button" onClick={() => void logout(true)}>Abrir demonstração local</button>}
        </footer>
      </main>
    </div>
  )
}

function resourceKindLabel(kind: ModuleResource['kind']): string {
  return { video: 'Vídeo', file: 'Arquivo', link: 'Link' }[kind]
}

function ModuleResourceViewer({ resource }: { resource: ModuleResource }) {
  const resolvedUrl = resolveResourceUrl(resource.url)
  const embedUrl = resourceEmbedUrl({ ...resource, url: resolvedUrl })
  const directVideo = resource.kind === 'video' && isDirectVideoUrl(resolvedUrl)
  const previewable = resource.kind === 'file' && isPreviewableFile(resolvedUrl)
  const isPdf = previewable && /\.pdf$/i.test(resolvedUrl.split(/[?#]/)[0] ?? '')
  const isImage = previewable && !isPdf
  const showDownload = isPdf || isImage || directVideo
  return (
    <article className="module-resource">
      <div className="module-resource-heading">
        {resource.kind === 'video' ? <Play size={16} /> : resource.kind === 'file' ? <FileText size={16} /> : <Link2 size={16} />}
        <div><strong>{resource.title}</strong><span>{resourceKindLabel(resource.kind)}</span></div>
      </div>
      {resource.description && <p className="module-resource-description">{resource.description}</p>}
      {embedUrl && (
        <div className="module-resource-embed">
          <iframe allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen loading="lazy" referrerPolicy="strict-origin-when-cross-origin" src={embedUrl} title={resource.title} />
        </div>
      )}
      {directVideo && <video className="module-resource-video" controls preload="metadata" src={resolvedUrl} />}
      {isPdf && <iframe className="module-resource-pdf" src={resolvedUrl} title={resource.title} />}
      {isImage && <img alt={resource.title} className="module-resource-image" loading="lazy" src={resolvedUrl} />}
      {!embedUrl && !directVideo && !previewable && (
        <a className="button button-outline button-small" href={resolvedUrl} rel="noreferrer" target="_blank">
          Abrir recurso <ExternalLink size={14} />
        </a>
      )}
      {(embedUrl || directVideo || previewable) && (
        <div className="module-resource-footer">
          {showDownload && <a className="button button-outline button-small" download href={resolvedUrl}>Baixar</a>}
          <a className="text-button" href={resolvedUrl} rel="noreferrer" target="_blank">Abrir em nova aba <ExternalLink size={13} /></a>
        </div>
      )}
    </article>
  )
}

function statusLabelForPortal(status: import('../../types/domain').Submission['status']): string {
  return { draft: 'Rascunho', submitted: 'Aguardando correção', reviewed: 'Corrigida', revision_requested: 'Revisão solicitada' }[status]
}

function StatCard({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return <article className="stat-card"><div className="stat-top"><span className="stat-icon">{icon}</span></div><div className="stat-label">{label}</div><div className="stat-value">{value}</div></article>
}
