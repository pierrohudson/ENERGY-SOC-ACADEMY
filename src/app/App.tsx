import { useEffect, useState } from 'react'
import {
  Activity,
  ArrowRight,
  BookOpen,
  GraduationCap,
  LayoutDashboard,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  Users,
  X,
  Zap,
} from 'lucide-react'
import DemoActivityWorkspace from '../features/lab/DemoActivityWorkspace'
import FirebasePortal from '../features/auth/FirebasePortal'
import { clearDemoData, loadAcademyState } from '../data/demo/localAcademy'
import type { AcademyState, UserRole } from '../types/domain'

type PageId = 'overview' | 'path' | 'activities' | 'progress'
type LoadedState = { academy: AcademyState | null; error: string | null }

const navigation: { id: PageId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Visão geral', icon: LayoutDashboard },
  { id: 'path', label: 'Trilha de formação', icon: BookOpen },
  { id: 'activities', label: 'Laboratório', icon: Activity },
  { id: 'progress', label: 'Desempenho', icon: GraduationCap },
]

function readInitialState(): LoadedState {
  try {
    return { academy: loadAcademyState(), error: null }
  } catch (error) {
    return {
      academy: null,
      error: error instanceof Error ? error.message : 'Não foi possível carregar a demonstração local.',
    }
  }
}

export default function App() {
  const [mode, setMode] = useState<'demo' | 'firebase'>('demo')
  return mode === 'firebase'
    ? <FirebasePortal onLeave={() => setMode('demo')} />
    : <DemoApp onEnterFirebase={() => setMode('firebase')} />
}

function DemoApp({ onEnterFirebase }: { onEnterFirebase: () => void }) {
  const [activePage, setActivePage] = useState<PageId>('overview')
  const [role, setRole] = useState<UserRole>('student')
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('energy-soc-theme') === 'dark')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [loaded, setLoaded] = useState<LoadedState>(readInitialState)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode)
    localStorage.setItem('energy-soc-theme', darkMode ? 'dark' : 'light')
  }, [darkMode])

  useEffect(() => {
    const refresh = () => setLoaded(readInitialState())
    window.addEventListener('academy-demo-updated', refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener('academy-demo-updated', refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])

  const activeLabel =
    activePage === 'activities' && role === 'instructor'
      ? 'Gestão de atividades'
      : navigation.find((item) => item.id === activePage)?.label

  function navigate(page: PageId) {
    setActivePage(page)
    setMobileMenuOpen(false)
    setError(null)
  }

  function persistState(academy: AcademyState) {
    setLoaded({ academy, error: null })
  }

  function resetDemo() {
    if (!window.confirm('Apagar as alterações locais e restaurar os dados fictícios iniciais?')) return
    try {
      setLoaded({ academy: clearDemoData(), error: null })
      setError(null)
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : 'Não foi possível reiniciar a demonstração.')
    }
  }

  return (
    <div className="app-shell">
      {mobileMenuOpen && (
        <button aria-label="Fechar menu" className="sidebar-backdrop" onClick={() => setMobileMenuOpen(false)} />
      )}
      <aside className={`sidebar ${mobileMenuOpen ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark relative" aria-hidden="true">
            <ShieldCheck size={23} strokeWidth={2.2} />
            <Zap className="brand-zap" size={11} fill="currentColor" />
          </div>
          <div className="brand-copy"><strong>Energy SOC</strong><span>ACADEMY</span></div>
          <button aria-label="Fechar menu" className="icon-button mobile-close" onClick={() => setMobileMenuOpen(false)}><X size={19} /></button>
        </div>
        <div className="workspace-switcher">
          <div className="workspace-avatar">ES</div>
          <div className="workspace-copy"><span>ES Academy</span><small>Ambiente de demonstração</small></div>
        </div>
        <div className="nav-caption">APRENDIZAGEM</div>
        <nav aria-label="Navegação principal" className="main-nav">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button aria-current={activePage === id ? 'page' : undefined} className={`nav-item ${activePage === id ? 'nav-item-active' : ''}`} key={id} onClick={() => navigate(id)}>
              <Icon size={18} /><span>{label}</span>
              {id === 'activities' && loaded.academy && <span className="nav-count">{loaded.academy.activities.filter((item) => item.published).length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="demo-sidebar-note"><ShieldCheck size={16} /><span>Dados fictícios<br />armazenados neste navegador</span></div>
          <div className="profile-card">
            <div className="profile-avatar">{role === 'student' ? 'AD' : 'ID'}</div>
            <div className="profile-copy"><strong>{role === 'student' ? 'Aluno demonstração' : 'Instrutor demonstração'}</strong><span>Perfil fictício · sem autenticação</span></div>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button aria-label="Abrir menu" className="icon-button mobile-menu-button" onClick={() => setMobileMenuOpen(true)}><Menu size={21} /></button>
          <div className="breadcrumb"><span>Academy</span><span className="breadcrumb-separator">/</span><strong>{activeLabel}</strong></div>
          <div className="topbar-actions">
            <div className="demo-pill"><span /> MODO DE DEMONSTRAÇÃO LOCAL</div>
            <button className="button button-outline button-small" onClick={onEnterFirebase}>Entrar com Firebase</button>
            <label className="role-switcher">Visualizar como
              <select aria-label="Perfil de demonstração" onChange={(event) => { setRole(event.target.value as UserRole); setError(null) }} value={role}>
                <option value="student">Aluno</option>
                <option value="instructor">Instrutor</option>
              </select>
            </label>
            <button aria-label={darkMode ? 'Ativar tema claro' : 'Ativar tema escuro'} className="icon-button theme-toggle" onClick={() => setDarkMode((value) => !value)}>
              {darkMode ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </header>

        {error && <div className="error-message" role="alert">{error}</div>}
        {loaded.error ? (
          <div className="fatal-demo-error" role="alert">
            <ShieldCheck size={23} /><h1>Não foi possível abrir os dados locais</h1><p>{loaded.error}</p>
            <button className="button button-outline" onClick={resetDemo}>Restaurar dados fictícios</button>
          </div>
        ) : loaded.academy ? activePage === 'activities' ? (
          <DemoActivityWorkspace darkMode={darkMode} role={role} state={loaded.academy} onChange={persistState} onError={setError} />
        ) : activePage === 'overview' ? (
          <Dashboard role={role} state={loaded.academy} onNavigate={navigate} />
        ) : (
          <PlaceholderPage title={activeLabel ?? 'Aprendizagem'} page={activePage} onNavigate={navigate} />
        ) : null}
        <footer className="page-footer">
          <span>Energy SOC Academy <span className="footer-dot">·</span> Fase 2 · dados fictícios</span>
          <button className="reset-demo-button" onClick={resetDemo}>Restaurar demonstração</button>
        </footer>
      </main>
    </div>
  )
}

function Dashboard({
  role,
  state,
  onNavigate,
}: {
  role: UserRole
  state: AcademyState
  onNavigate: (page: PageId) => void
}) {
  const availableActivities = state.activities.filter((activity) => activity.published)
  const pendingCount = state.submissions.filter((submission) => submission.status === 'submitted').length
  const reviewedCount = state.evaluations.filter((evaluation) => {
    return state.submissions.some((submission) => submission.id === evaluation.submissionId)
  }).length
  const average = state.evaluations.length
    ? (state.evaluations.reduce((sum, evaluation) => sum + evaluation.score, 0) / state.evaluations.length).toFixed(1)
    : '—'
  const modules = state.modules.slice().sort((left, right) => left.position - right.position)

  return (
    <div className="page-content">
      <div className="welcome-row">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" /> AMBIENTE LOCAL · DADOS FICTÍCIOS</div>
          <h1>Olá, {role === 'student' ? 'analista' : 'instrutor'}<span className="accent">.</span></h1>
          <p className="welcome-subtitle">Aprender a investigar começa com uma boa pergunta. Vamos avançar?</p>
        </div>
        <button className="button button-primary" onClick={() => onNavigate('activities')}>
          {role === 'student' ? 'Ver atividades' : 'Gerenciar atividades'} <ArrowRight size={17} />
        </button>
      </div>
      <section aria-label="Resumo da formação" className="stat-grid">
        <StatCard label={role === 'student' ? 'ATIVIDADES DISPONÍVEIS' : 'ATIVIDADES CADASTRADAS'} value={String(role === 'student' ? availableActivities.length : state.activities.length).padStart(2, '0')} detail="Salvas localmente neste navegador" icon={<Activity size={19} />} />
        <StatCard label={role === 'student' ? 'TENTATIVAS CONCLUÍDAS' : 'AGUARDANDO CORREÇÃO'} value={String(role === 'student' ? reviewedCount : pendingCount).padStart(2, '0')} detail={role === 'student' ? 'Com feedback do instrutor' : 'Respostas enviadas pelo aluno fictício'} icon={<GraduationCap size={19} />} />
        <StatCard label="MÉDIA DE DESEMPENHO" value={average} detail="Notas após correção manual" icon={<Zap size={19} />} />
      </section>
      <section className="dashboard-grid">
        <div className="panel path-panel">
          <div className="panel-heading"><div><div className="eyebrow">CONTEÚDO DISPONÍVEL</div><h2>Módulos</h2></div></div>
          <div className="module-list">
            {modules.map((module, index) => (
              <div className="module-row" key={module.id}>
                <div className={`module-number ${index === 0 ? 'module-number-current' : ''}`}>{String(module.position).padStart(2, '0')}</div>
                <div className="module-info"><strong>{module.title}</strong><span>{state.activities.filter((activity) => activity.moduleId === module.id && activity.published).length} atividades liberadas</span></div>
                <div className={`module-status status-${index}`}>{module.published ? 'Disponível' : 'Rascunho'}</div>
              </div>
            ))}
          </div>
          <button className="path-link" onClick={() => onNavigate('activities')}>Abrir laboratório <ArrowRight size={15} /></button>
        </div>
        <div className="panel focus-panel">
          <div className="panel-heading"><div><div className="eyebrow">{role === 'student' ? 'PRÓXIMO PASSO' : 'LABORATÓRIO'}</div><h2>{role === 'student' ? 'Continue investigando' : 'Acompanhe as tentativas'}</h2></div></div>
          <div className="focus-card">
            <div className="focus-label"><span /> DEMONSTRAÇÃO <span className="focus-divider">/</span> LOCAL</div>
            <h3>{availableActivities[0]?.title ?? 'Nenhuma atividade liberada'}</h3>
            <p>{availableActivities[0]?.description ?? 'Crie e libere uma atividade no modo instrutor.'}</p>
            <button className="button button-light" onClick={() => onNavigate('activities')}>
              {role === 'student' ? 'Abrir atividade' : 'Abrir fila de correção'} <ArrowRight size={16} />
            </button>
          </div>
          <div className="focus-note"><ShieldCheck size={16} /><span>Conclusões devem ser justificadas com evidências.</span></div>
        </div>
      </section>
      <section className="bottom-grid">
        <div className="panel activity-panel">
          <div className="panel-heading"><div><div className="eyebrow">ATIVIDADES</div><h2>{role === 'student' ? 'Disponíveis para análise' : 'Fila de correção'}</h2></div><button className="text-button" onClick={() => onNavigate('activities')}>Abrir <ArrowRight size={15} /></button></div>
          {role === 'student' ? availableActivities.slice(0, 3).map((activity) => (
            <button className="activity-row" key={activity.id} onClick={() => onNavigate('activities')}>
              <div className="activity-type-icon"><ShieldCheck size={18} /></div><div className="activity-copy"><strong>{activity.title}</strong><span>{modules.find((module) => module.id === activity.moduleId)?.title ?? 'Módulo'} · {activity.logs.length} logs</span></div><span className="activity-due"><span /> Disponível</span><ArrowRight size={16} className="module-arrow" />
            </button>
          )) : state.submissions.filter((item) => item.status === 'submitted').slice(0, 3).map((submission) => (
            <div className="activity-row" key={submission.id}><div className="activity-type-icon"><Users size={18} /></div><div className="activity-copy"><strong>{submission.snapshot.title}</strong><span>Tentativa {submission.attempt} · aluno fictício</span></div><span className="activity-due"><span /> Pendente</span></div>
          ))}
          {role === 'instructor' && pendingCount === 0 && <p className="empty-state">Nenhuma tentativa aguardando correção.</p>}
        </div>
        <div className="principle-card"><div className="principle-symbol">“</div><div className="eyebrow">MENTALIDADE SOC</div><h2>Uma detecção é o começo da investigação, não a conclusão.</h2><p>Procure evidências. Registre o que sabe — e o que ainda não sabe.</p><div className="principle-rule" /><span className="principle-caption">ENERGY SOC ACADEMY <span>·</span> DEMONSTRAÇÃO</span></div>
      </section>
    </div>
  )
}

function StatCard({ label, value, detail, icon }: { label: string; value: string; detail: string; icon: React.ReactNode }) {
  return <article className="stat-card"><div className="stat-top"><span className="stat-icon">{icon}</span><span className="stat-badge">LOCAL</span></div><div className="stat-label">{label}</div><div className="stat-value">{value}</div><div className="stat-detail">{detail}</div></article>
}

function PlaceholderPage({ title, page, onNavigate }: { title: string; page: PageId; onNavigate: (page: PageId) => void }) {
  const description =
    page === 'path'
      ? 'A trilha exibe módulos demonstrativos. A gestão e o progresso avançado serão ampliados em fase posterior.'
      : 'O histórico de desempenho aparece junto às atividades após a correção manual.'
  return (
    <div className="placeholder-page">
      <div className="placeholder-icon">{page === 'path' ? <BookOpen size={23} /> : <GraduationCap size={23} />}</div>
      <div className="eyebrow">ENERGY SOC ACADEMY · DEMONSTRAÇÃO LOCAL</div>
      <h1>{title}</h1><p>{description}</p>
      <button className="button button-primary" onClick={() => onNavigate('activities')}>Ir para o laboratório <ArrowRight size={15} /></button>
      <div className="placeholder-note"><ShieldCheck size={17} /> Dados fictícios guardados somente no navegador.</div>
    </div>
  )
}
