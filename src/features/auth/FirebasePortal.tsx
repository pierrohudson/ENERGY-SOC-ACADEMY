import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  ArrowRight,
  BookOpen,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react'
import ActivityWorkspace from '../lab/ActivityWorkspace'
import { FirebaseAcademyRepository } from '../../data/firebase/firebaseAcademyRepository'
import {
  observeAuthorizedSession,
  signInWithEmailPassword,
  signOutCurrentUser,
  type FirebaseSession,
} from '../../data/firebase/authRepository'
import type { AcademyState, UserRole } from '../../types/domain'

type FirebasePage = 'overview' | 'modules' | 'activities' | 'progress'

const pages: { id: FirebasePage; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Visão geral', icon: LayoutDashboard },
  { id: 'modules', label: 'Módulos', icon: BookOpen },
  { id: 'activities', label: 'Laboratório', icon: Activity },
  { id: 'progress', label: 'Desempenho', icon: GraduationCap },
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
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
    void repository.load()
      .then((state) => {
        if (active) setAcademy(state)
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
      })
      setAcademy(state)
      setModuleId('')
      setModuleTitle('')
      setModuleDescription('')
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

  return (
    <div className="app-shell firebase-shell">
      {mobileMenuOpen && <button aria-label="Fechar menu" className="sidebar-backdrop" onClick={() => setMobileMenuOpen(false)} />}
      <aside className={`sidebar ${mobileMenuOpen ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark" aria-hidden="true"><ShieldCheck size={23} /></div>
          <div className="brand-copy"><strong>Energy SOC</strong><span>ACADEMY</span></div>
          <button aria-label="Fechar menu" className="icon-button mobile-close" onClick={() => setMobileMenuOpen(false)}><X size={19} /></button>
        </div>
        <div className="workspace-switcher">
          <div className="workspace-avatar">ES</div>
          <div className="workspace-copy"><span>ES Academy</span><small>Conectado ao Firebase</small></div>
        </div>
        <div className="nav-caption">APRENDIZAGEM</div>
        <nav aria-label="Navegação principal" className="main-nav">
          {pages.map(({ id, label, icon: Icon }) => (
            <button
              aria-current={page === id ? 'page' : undefined}
              className={`nav-item ${page === id ? 'nav-item-active' : ''}`}
              key={id}
              onClick={() => { setPage(id); setMobileMenuOpen(false) }}
            ><Icon size={18} /><span>{label}</span></button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="demo-sidebar-note"><ShieldCheck size={16} /><span>Autorização validada<br />pelas Security Rules</span></div>
          {session && <div className="profile-card">
            <div className="profile-avatar">{session.profile.displayName.slice(0, 2).toLocaleUpperCase('pt-BR')}</div>
            <div className="profile-copy"><strong>{session.profile.displayName}</strong><span>{session.profile.role === 'admin' ? 'Administrador' : 'Aluno'} · Firebase Auth</span></div>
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
            <div className="demo-pill firebase-mode-pill"><span /> MODO FIREBASE</div>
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
              <div className="eyebrow">ACESSO INDIVIDUAL · SEM CADASTRO PÚBLICO</div>
              <h1>Entrar na Academy</h1>
              <p>Use a conta provisionada manualmente no Firebase Auth. O acesso depende de um perfil ativo autorizado no Firestore.</p>
              <form className="firebase-login-form" onSubmit={(event) => void submitLogin(event)}>
                <label className="form-field">E-mail
                  <input autoComplete="username" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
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
              <div className="placeholder-note"><ShieldCheck size={17} /> Falhas de configuração ou autorização não ativam a demonstração automaticamente.</div>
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
        ) : page === 'overview' ? (
          <div className="page-content">
            <div className="welcome-row">
              <div><div className="eyebrow"><span className="eyebrow-line" /> PERFIL FIREBASE · {session.profile.role.toLocaleUpperCase('pt-BR')}</div>
                <h1>Olá, {session.profile.displayName}<span className="accent">.</span></h1>
                <p className="welcome-subtitle">Conteúdo e tentativas carregados com autorização do Firestore.</p></div>
              <button className="button button-primary" onClick={() => setPage('activities')}>Abrir laboratório <ArrowRight size={16} /></button>
            </div>
            <section aria-label="Resumo da formação" className="stat-grid">
              <StatCard label={role === 'student' ? 'ATIVIDADES DISPONÍVEIS' : 'ATIVIDADES CADASTRADAS'} value={String(role === 'student' ? academy.activities.filter((item) => item.published).length : academy.activities.length).padStart(2, '0')} detail="Firestore" icon={<Activity size={19} />} />
              <StatCard label={role === 'student' ? 'AVALIAÇÕES' : 'AGUARDANDO CORREÇÃO'} value={String(role === 'student' ? reviewedCount : pendingCount).padStart(2, '0')} detail="Tentativas autorizadas" icon={<GraduationCap size={19} />} />
              <StatCard label="MÉDIA DE DESEMPENHO" value={average} detail="Notas após correção manual" icon={<BookOpen size={19} />} />
            </section>
            <section className="panel firebase-data-panel">
              <div className="panel-heading"><div><div className="eyebrow">CONTEÚDO AUTORIZADO</div><h2>Módulos</h2></div><button className="text-button" onClick={() => setPage('modules')}>Ver módulos <ArrowRight size={15} /></button></div>
              {academy.modules.slice().sort((left, right) => left.position - right.position).map((module) => (
                <div className="module-row" key={module.id}>
                  <div className="module-number">{String(module.position).padStart(2, '0')}</div>
                  <div className="module-info"><strong>{module.title}</strong><span>{academy.activities.filter((item) => item.moduleId === module.id && item.published).length} atividades liberadas</span></div>
                  <div className="module-status">{module.published ? 'Disponível' : 'Rascunho'}</div>
                </div>
              ))}
              {academy.modules.length === 0 && <p className="empty-state">Nenhum módulo publicado está disponível para esta conta.</p>}
            </section>
          </div>
        ) : page === 'modules' ? (
          <div className="page-content">
            <div className="lab-heading"><div className="eyebrow">FIRESTORE · CONTEÚDO</div><h1>Módulos</h1><p>Módulos visíveis conforme o perfil ativo e as regras de acesso.</p></div>
            {session.profile.role === 'admin' && <form className="panel firebase-module-form" onSubmit={(event) => void saveModule(event)}>
              <div className="panel-heading"><div><div className="eyebrow">ADMINISTRAÇÃO</div><h2>{moduleId ? 'Editar módulo' : 'Novo módulo'}</h2></div>
                {moduleId && <button className="text-button" onClick={() => {
                  setModuleId('')
                  setModuleTitle('')
                  setModuleDescription('')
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
            </form>}
            <section className="panel firebase-data-panel">
              {academy.modules.slice().sort((left, right) => left.position - right.position).map((module) => (
                <div className="module-row" key={module.id}>
                  <div className="module-number">{String(module.position).padStart(2, '0')}</div>
                  <div className="module-info"><strong>{module.title}</strong><span>{module.description}</span></div>
                  <div className="module-status">{module.published ? 'Disponível' : 'Rascunho'}</div>
                  {session.profile.role === 'admin' && <button className="button button-outline button-small" onClick={() => {
                    setModuleId(module.id)
                    setModuleTitle(module.title)
                    setModuleDescription(module.description)
                    setModulePosition(String(module.position))
                    setModulePublished(module.published)
                  }}>Editar</button>}
                </div>
              ))}
              {academy.modules.length === 0 && <p className="empty-state">Nenhum módulo disponível.</p>}
            </section>
          </div>
        ) : (
          <div className="page-content">
            <div className="lab-heading"><div className="eyebrow">HISTÓRICO INDIVIDUAL</div><h1>Desempenho</h1><p>Avaliações e tentativas vinculadas à conta ativa.</p></div>
            <section className="panel firebase-data-panel">
              {academy.submissions.slice().sort((left, right) => right.attempt - left.attempt).map((submission) => {
                const evaluation = academy.evaluations.find((item) => item.submissionId === submission.id)
                return <div className="activity-row" key={submission.id}>
                  <div className="activity-type-icon"><GraduationCap size={17} /></div>
                  <div className="activity-copy"><strong>{submission.snapshot.title}</strong><span>Tentativa {submission.attempt} · {new Date(submission.createdAt).toLocaleDateString('pt-BR')}</span></div>
                  <span className="activity-due">{evaluation ? `${evaluation.score.toFixed(1)} / 10` : submission.status}</span>
                </div>
              })}
              {academy.submissions.length === 0 && <p className="empty-state">Nenhuma tentativa registrada para esta conta.</p>}
            </section>
          </div>
        )}
        <footer className="page-footer">
          <span>Energy SOC Academy <span className="footer-dot">·</span> Firebase</span>
          {onLeave && <button className="reset-demo-button" onClick={() => void logout(true)}>Abrir demonstração local</button>}
        </footer>
      </main>
    </div>
  )
}

function StatCard({ label, value, detail, icon }: { label: string; value: string; detail: string; icon: React.ReactNode }) {
  return <article className="stat-card"><div className="stat-top"><span className="stat-icon">{icon}</span><span className="stat-badge">FIREBASE</span></div><div className="stat-label">{label}</div><div className="stat-value">{value}</div><div className="stat-detail">{detail}</div></article>
}
