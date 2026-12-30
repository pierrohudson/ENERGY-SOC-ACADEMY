import { useState } from 'react'
import { Edit3, UserPlus, Users } from 'lucide-react'
import type { AcademyState, Evaluation, Profile, Submission } from '../../types/domain'

export default function StudentsAdminPage({
  profiles,
  submissions,
  evaluations,
  busy,
  onSaveProfile,
  onOpenSubmission,
}: {
  profiles: Profile[]
  submissions: Submission[]
  evaluations: Evaluation[]
  busy: boolean
  onSaveProfile: (input: { uid: string; displayName: string; active: boolean }) => Promise<AcademyState>
  onOpenSubmission: (submission: Submission) => void
}) {
  const [editing, setEditing] = useState<Profile | null>(null)
  const [uid, setUid] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [active, setActive] = useState(true)
  const [selectedUid, setSelectedUid] = useState('')
  const [saveError, setSaveError] = useState('')
  const selected = profiles.find((profile) => profile.id === selectedUid)
  const studentSubmissions = selected
    ? submissions.filter((submission) => submission.studentId === selected.id).sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    : []

  function beginCreate() {
    setEditing(null)
    setUid('')
    setDisplayName('')
    setActive(true)
    setSaveError('')
  }

  function beginEdit(profile: Profile) {
    setEditing(profile)
    setUid(profile.id)
    setDisplayName(profile.displayName)
    setActive(profile.active ?? false)
    setSaveError('')
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaveError('')
    try {
      await onSaveProfile({ uid: uid.trim(), displayName: displayName.trim(), active })
      setEditing(null)
      setUid('')
      setDisplayName('')
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Não foi possível salvar o perfil.')
    }
  }

  return (
    <div className="page-content">
      <div className="lab-heading">
        <div className="eyebrow">FIRESTORE · ADMINISTRAÇÃO</div>
        <h1>Alunos</h1>
        <p>Cadastre perfis para contas que já existem no Firebase Authentication. Esta tela não cria contas Auth.</p>
      </div>
      <form className="panel firebase-module-form" onSubmit={(event) => void save(event)}>
        <div className="panel-heading">
          <div><div className="eyebrow">PERFIL VINCULADO AO UID</div><h2>{editing ? 'Editar aluno' : 'Cadastrar aluno'}</h2></div>
          {editing && <button className="text-button" onClick={beginCreate} type="button">Cancelar edição</button>}
        </div>
        <div className="form-grid">
          <label className="form-field">UID existente do Firebase Auth
            <input autoComplete="off" disabled={Boolean(editing)} maxLength={128} onChange={(event) => setUid(event.target.value)} pattern="[A-Za-z0-9_-]{1,128}" required value={uid} />
          </label>
          <label className="form-field">Nome do aluno
            <input maxLength={120} onChange={(event) => setDisplayName(event.target.value)} required value={displayName} />
          </label>
          <label className="form-field">Acesso
            <select onChange={(event) => setActive(event.target.value === 'active')} value={active ? 'active' : 'inactive'}>
              <option value="active">Ativo</option>
              <option value="inactive">Desativado</option>
            </select>
          </label>
        </div>
        {saveError && <p className="error-message" role="alert">{saveError}</p>}
        <div className="form-actions">
          <span className="local-hint">O UID precisa corresponder a uma conta criada separadamente no Firebase Auth.</span>
          <button className="button button-primary" disabled={busy} type="submit">{busy ? 'Salvando…' : editing ? 'Salvar perfil' : <><UserPlus size={15} /> Criar perfil</>}</button>
        </div>
      </form>

      <section className="panel firebase-data-panel">
        <div className="panel-heading"><div><div className="eyebrow">PERFIS FIRESTORE</div><h2>Alunos cadastrados</h2></div><span className="queue-count">{profiles.length}</span></div>
        {profiles.map((profile) => {
          const attempts = submissions.filter((submission) => submission.studentId === profile.id)
          const graded = attempts.filter((submission) => evaluations.some((evaluation) => evaluation.submissionId === submission.id))
          return (
            <div className="student-admin-row" key={profile.id}>
              <button className="student-admin-select" onClick={() => setSelectedUid(profile.id)} type="button">
                <span className="profile-avatar"><Users size={15} /></span>
                <span><strong>{profile.displayName}</strong><small>UID {profile.id} · {attempts.length} tentativas · {graded.length} corrigidas</small></span>
                <span className={profile.active ? 'published-badge' : 'draft-badge'}>{profile.active ? 'Ativo' : 'Desativado'}</span>
              </button>
              <button aria-label={`Editar ${profile.displayName}`} className="button button-outline button-small" onClick={() => beginEdit(profile)} type="button"><Edit3 size={14} /> Editar</button>
            </div>
          )
        })}
        {profiles.length === 0 && <p className="empty-state">Nenhum perfil de aluno foi cadastrado.</p>}
      </section>

      {selected && (
        <section className="panel firebase-data-panel">
          <div className="panel-heading"><div><div className="eyebrow">DESEMPENHO INDIVIDUAL</div><h2>{selected.displayName}</h2></div><span className={selected.active ? 'published-badge' : 'draft-badge'}>{selected.active ? 'Ativo' : 'Desativado'}</span></div>
          {studentSubmissions.map((submission) => {
            const evaluation = evaluations.find((item) => item.submissionId === submission.id && item.studentId === submission.studentId)
            return (
              <button className="performance-row" key={submission.id} onClick={() => onOpenSubmission(submission)} type="button">
                <span><strong>{submission.snapshot.title}</strong><small>Tentativa {submission.attempt} · v{submission.snapshot.version} · {statusLabel(submission.status)}</small></span>
                <span>{evaluation ? `${evaluation.score.toFixed(1)} / 10` : statusLabel(submission.status)}</span>
              </button>
            )
          })}
          {studentSubmissions.length === 0 && <p className="empty-state">Este perfil ainda não tem tentativas.</p>}
        </section>
      )}
    </div>
  )
}

export function statusLabel(status: Submission['status']): string {
  const labels: Record<Submission['status'], string> = {
    draft: 'Rascunho',
    submitted: 'Aguardando correção',
    reviewed: 'Corrigida',
    revision_requested: 'Revisão solicitada',
  }
  return labels[status]
}
