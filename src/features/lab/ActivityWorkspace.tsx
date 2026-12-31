import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardCheck,
  FileJson,
  FileText,
  LockKeyhole,
  Plus,
  Save,
  Send,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import LogViewer from './LogViewer'
import type {
  AcademyState,
  Activity,
  ActivityInput,
  ActivityLog,
  ActivityQuestion,
  AnswerEvaluation,
  Submission,
  UserRole,
} from '../../types/domain'
import type { AcademyOperations } from '../../data/repositories/academyRepository'

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}

function activityInput(activity?: Activity, defaultModuleId = 'module-logs'): ActivityInput {
  return activity
    ? {
        id: activity.id,
        moduleId: activity.moduleId,
        title: activity.title,
        description: activity.description,
        context: activity.context,
        published: activity.published,
        logs: structuredClone(activity.logs),
        questions: structuredClone(activity.questions),
      }
    : {
        moduleId: defaultModuleId,
        title: '',
        description: '',
        context: '',
        published: false,
        logs: [],
        questions: [{ id: newId('question'), prompt: '', points: 10, criteria: [], type: 'open', options: [] }],
      }
}

export default function ActivityWorkspace({
  role,
  state,
  darkMode,
  onChange,
  onError,
  operations,
  actorId,
  allowIndependentAttempts = false,
  persistenceMode,
}: {
  role: UserRole
  state: AcademyState
  darkMode: boolean
  onChange: (state: AcademyState) => void
  onError: (message: string | null) => void
  operations: AcademyOperations
  actorId: string
  allowIndependentAttempts?: boolean
  persistenceMode: 'demo' | 'firebase'
}) {
  const [selectedActivityId, setSelectedActivityId] = useState('')
  const [showArchivedActivities, setShowArchivedActivities] = useState(false)
  const [editingActivity, setEditingActivity] = useState<ActivityInput | null>(null)
  const [selectedSubmissionId, setSelectedSubmissionId] = useState('')
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [studentActivityId, setStudentActivityId] = useState('')
  const [studentSubmissionId, setStudentSubmissionId] = useState('')
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [evaluationScores, setEvaluationScores] = useState<Record<string, string>>({})
  const [evaluationNotes, setEvaluationNotes] = useState<Record<string, string>>({})
  const [generalFeedback, setGeneralFeedback] = useState('')
  const [savedNotice, setSavedNotice] = useState('')
  const actions = operations
  const activeActorId = actorId

  const submittedSubmissions = state.submissions.filter((item) => item.status === 'submitted')
  const studentSubmissions = state.submissions
    .filter((item) => item.studentId === activeActorId)
    .sort((left, right) => right.attempt - left.attempt)
  const pendingRevision = studentSubmissions.find(
    (item) =>
      item.status === 'revision_requested' &&
      !studentSubmissions.some((child) => child.parentSubmissionId === item.id),
  )
  const currentStudentDraft = studentSubmissions.find(
    (item) => item.activityId === studentActivityId && item.status === 'draft',
  )
  const latestStudentAttempt = studentSubmissions.find((item) => item.activityId === studentActivityId)
  const activeStudentSubmission =
    studentSubmissions.find((item) => item.id === studentSubmissionId) ??
    currentStudentDraft ??
    latestStudentAttempt
  const studentActivity = state.activities.find((item) => item.id === studentActivityId)

  useEffect(() => {
    if (!selectedActivityId && state.activities.length > 0) setSelectedActivityId(state.activities[0].id)
  }, [selectedActivityId, state.activities])

  useEffect(() => {
    if (!studentActivityId) {
      const firstPublished = state.activities.find((activity) => activity.published)
      if (firstPublished) setStudentActivityId(firstPublished.id)
    }
  }, [state.activities, studentActivityId])

  useEffect(() => {
    setAnswers(activeStudentSubmission?.answers ?? {})
  }, [activeStudentSubmission?.id])

  const moduleNames = useMemo(
    () => new Map(state.modules.map((module) => [module.id, module.title])),
    [state.modules],
  )

  function run(action: () => AcademyState | Promise<AcademyState>, onSuccess?: (state: AcademyState) => void): void {
    const complete = (updated: AcademyState) => {
      onChange(updated)
      onError(null)
      setSavedNotice('')
      onSuccess?.(updated)
    }
    try {
      const result = action()
      if (result instanceof Promise) {
        void result.then(complete).catch((error: unknown) => {
          onError(error instanceof Error ? error.message : 'Não foi possível concluir a operação.')
        })
      } else {
        complete(result)
      }
    } catch (error) {
      onError(error instanceof Error ? error.message : 'Não foi possível concluir a operação.')
    }
  }

  async function importLog(file: File, logId: string) {
    try {
      const format = file.name.toLocaleLowerCase().endsWith('.json') ? 'json' : 'text'
      const rawContent = await file.text()
      if (format === 'json') {
        try {
          JSON.parse(rawContent)
        } catch {
          onError('O arquivo .json não contém JSON válido. O conteúdo original não foi alterado.')
          return
        }
      }
      setEditingActivity((current) =>
        current
          ? {
              ...current,
              logs: current.logs.map((log) =>
                log.id === logId ? { ...log, title: file.name, format, rawContent } : log,
              ),
            }
          : current,
      )
      onError(null)
    } catch (error) {
      onError(error instanceof Error ? `Não foi possível ler o arquivo: ${error.message}` : 'Não foi possível ler o arquivo.')
    }
  }

  function saveActivityForm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editingActivity) return
    run(() => actions.saveActivity(editingActivity, activeActorId), () => {
      setEditingActivity(null)
      setSavedNotice(
        persistenceMode === 'firebase'
          ? 'Atividade salva no Firebase.'
          : 'Atividade salva na demonstração local.',
      )
    })
  }

  function openSubmission(submission: Submission) {
    setSelectedSubmissionId(submission.id)
    setSelectedStudentId(submission.studentId)
    const evaluations = state.evaluations.find((item) => item.submissionId === submission.id && item.studentId === submission.studentId)
    setEvaluationScores(
      Object.fromEntries(
        submission.snapshot.questions.map((question) => [
          question.id,
          String(evaluations?.answers.find((answer) => answer.questionId === question.id)?.awardedPoints ?? 0),
        ]),
      ),
    )
    setEvaluationNotes(
      Object.fromEntries(
        submission.snapshot.questions.map((question) => [
          question.id,
          evaluations?.answers.find((answer) => answer.questionId === question.id)?.feedback ?? '',
        ]),
      ),
    )
    setGeneralFeedback(evaluations?.feedback ?? '')
  }

  function saveStudentDraft(submit = false) {
    if (!activeStudentSubmission) return
    run(
      () => actions.saveDraftAnswers(
        activeStudentSubmission.id,
        Object.fromEntries(activeStudentSubmission.snapshot.questions.map((question) => [
          question.id,
          answers[question.id] ?? '',
        ])),
        activeActorId,
        submit,
      ),
      () => {
        setSavedNotice(submit
          ? 'Atividade enviada para correção.'
            : persistenceMode === 'firebase' ? 'Rascunho salvo no Firebase.' : 'Rascunho salvo neste navegador.')
        if (submit) setStudentSubmissionId(activeStudentSubmission.id)
      },
    )
  }

  if (role === 'instructor') {
    if (editingActivity) {
      return (
        <div className="lab-page">
          <button className="lab-back-button" onClick={() => setEditingActivity(null)}>
            <ArrowLeft size={16} /> Voltar ao laboratório
          </button>
          <div className="lab-heading">
            <div className="eyebrow">MODO INSTRUTOR · {editingActivity.id ? 'EDIÇÃO' : 'NOVA ATIVIDADE'}</div>
            <h1>{editingActivity.id ? 'Editar atividade' : 'Criar atividade'}</h1>
            <p>As alterações criam uma nova versão. Tentativas já iniciadas mantêm seu próprio snapshot.</p>
          </div>
          <form className="panel activity-form" onSubmit={saveActivityForm}>
            <div className="form-grid">
              <label className="form-field form-span">
                Título
                <input
                  required
                  onChange={(event) => setEditingActivity({ ...editingActivity, title: event.target.value })}
                  value={editingActivity.title}
                />
              </label>
              <label className="form-field">
                Módulo
                <select
                  onChange={(event) => setEditingActivity({ ...editingActivity, moduleId: event.target.value })}
                  value={editingActivity.moduleId}
                >
                  <option disabled value="">Crie um módulo antes da atividade</option>
                  {state.modules.map((module) => <option key={module.id} value={module.id}>{module.title}</option>)}
                </select>
              </label>
              <label className="form-field">
                Disponibilidade
                <select
                  onChange={(event) => setEditingActivity({ ...editingActivity, published: event.target.value === 'published' })}
                  value={editingActivity.published ? 'published' : 'draft'}
                >
                  <option value="draft">Rascunho — não liberada</option>
                  <option value="published">Liberada para o aluno</option>
                </select>
              </label>
              <label className="form-field form-span">
                Descrição
                <textarea
                  onChange={(event) => setEditingActivity({ ...editingActivity, description: event.target.value })}
                  rows={2}
                  value={editingActivity.description}
                />
              </label>
              <label className="form-field form-span">
                Contextualização
                <textarea
                  onChange={(event) => setEditingActivity({ ...editingActivity, context: event.target.value })}
                  rows={3}
                  value={editingActivity.context}
                />
              </label>
            </div>

            <section className="editor-section">
              <div className="editor-section-heading">
                <div><FileText size={17} /><div><strong>Logs de investigação <span className="optional-label">(opcional)</span></strong><span>Adicione logs para atividades práticas; atividades teóricas podem ficar sem logs.</span></div></div>
                <button
                  className="button button-outline button-small"
                  onClick={() => setEditingActivity({
                    ...editingActivity,
                    logs: [...editingActivity.logs, { id: newId('log'), title: 'novo-log.txt', format: 'text', rawContent: '' }],
                  })}
                  type="button"
                ><Plus size={14} /> Adicionar log</button>
              </div>
              {editingActivity.logs.length === 0 && <p className="empty-state">Nenhum log anexado. Esta atividade pode ser teórica.</p>}
              {editingActivity.logs.map((log) => (
                <LogEditor
                  key={log.id}
                  log={log}
                  onImport={(file) => { void importLog(file, log.id) }}
                  onRemove={() => setEditingActivity({
                    ...editingActivity,
                    logs: editingActivity.logs.filter((item) => item.id !== log.id),
                  })}
                  onUpdate={(updatedLog) => setEditingActivity({
                    ...editingActivity,
                    logs: editingActivity.logs.map((item) => item.id === log.id ? updatedLog : item),
                  })}
                />
              ))}
            </section>

            <section className="editor-section">
              <div className="editor-section-heading">
                <div><ClipboardCheck size={17} /><div><strong>Perguntas e critérios</strong><span>Questões discursivas; pontuação total obrigatória: 10 pontos.</span></div></div>
                <button
                  className="button button-outline button-small"
                  onClick={() => setEditingActivity({
                    ...editingActivity,
                    questions: [...editingActivity.questions, { id: newId('question'), prompt: '', points: 1, criteria: [], type: 'open', options: [] }],
                  })}
                  type="button"
                ><Plus size={14} /> Adicionar pergunta</button>
              </div>
              {editingActivity.questions.map((question, index) => (
                <QuestionEditor
                  index={index}
                  key={question.id}
                  question={question}
                  onRemove={() => setEditingActivity({
                    ...editingActivity,
                    questions: editingActivity.questions.filter((item) => item.id !== question.id),
                  })}
                  onUpdate={(updated) => setEditingActivity({
                    ...editingActivity,
                    questions: editingActivity.questions.map((item) => item.id === question.id ? updated : item),
                  })}
                />
              ))}
              <div className={`points-total ${Math.abs(editingActivity.questions.reduce((sum, question) => sum + question.points, 0) - 10) < 0.001 ? 'points-valid' : ''}`}>
                Total: {editingActivity.questions.reduce((sum, question) => sum + question.points, 0)} / 10 pontos
              </div>
            </section>
            <div className="form-actions">
              <span className="local-hint"><LockKeyhole size={14} /> {persistenceMode === 'firebase' ? 'Critérios privados; persistido no Firebase.' : 'Persistido somente neste navegador.'}</span>
              <button className="button button-outline" onClick={() => setEditingActivity(null)} type="button">Cancelar</button>
              <button className="button button-primary" type="submit"><Save size={15} /> Salvar atividade</button>
            </div>
          </form>
        </div>
      )
    }

    const reviewingSubmission = state.submissions.find((item) => item.id === selectedSubmissionId && item.studentId === selectedStudentId)
    if (reviewingSubmission) {
      const existingEvaluation = state.evaluations.find((item) => item.submissionId === reviewingSubmission.id && item.studentId === reviewingSubmission.studentId)
      return (
        <div className="lab-page">
          <button className="lab-back-button" onClick={() => { setSelectedSubmissionId(''); setSelectedStudentId('') }}><ArrowLeft size={16} /> Voltar à gestão</button>
          <div className="lab-heading">
            <div className="eyebrow">MODO INSTRUTOR · CORREÇÃO MANUAL</div>
            <h1>{reviewingSubmission.snapshot.title}</h1>
            <p>Tentativa {reviewingSubmission.attempt} · {reviewingSubmission.submittedAt ? new Date(reviewingSubmission.submittedAt).toLocaleString('pt-BR') : 'data não informada'}</p>
          </div>
          <div className="review-grid">
            <div className="review-answer-list">
              {reviewingSubmission.snapshot.questions.map((question, index) => {
                return (
                  <section className="panel answer-review-card" key={question.id}>
                    <div className="question-title"><span>{String(index + 1).padStart(2, '0')}</span><strong>{question.prompt}</strong></div>
                    <div className="student-answer">{reviewingSubmission.answers[question.id] || 'Sem resposta.'}</div>
                    <div className="criteria-box"><strong>Critérios de avaliação</strong><ul>{question.criteria.map((criterion) => <li key={criterion}>{criterion}</li>)}</ul></div>
                    <div className="review-scoring">
                      <label className="form-field">Pontos (máx. {question.points})
                        <input
                          max={question.points}
                          min={0}
                          onChange={(event) => setEvaluationScores({ ...evaluationScores, [question.id]: event.target.value })}
                          step="0.1"
                          type="number"
                          value={evaluationScores[question.id] ?? '0'}
                        />
                      </label>
                      <label className="form-field">Comentário individual
                        <textarea
                          onChange={(event) => setEvaluationNotes({ ...evaluationNotes, [question.id]: event.target.value })}
                          rows={2}
                          value={evaluationNotes[question.id] ?? ''}
                        />
                      </label>
                    </div>
                  </section>
                )
              })}
            </div>
            <aside className="panel review-sidebar">
              <div className="eyebrow">AVALIAÇÃO</div>
              <h2>{existingEvaluation ? `${existingEvaluation.score.toFixed(1)} / 10` : 'Correção manual'}</h2>
              <label className="form-field">Feedback geral
                <textarea onChange={(event) => setGeneralFeedback(event.target.value)} rows={5} value={generalFeedback} />
              </label>
              {existingEvaluation ? (
                <>
                  <button
                    className="button button-primary button-full"
                    onClick={() => {
                      const scores: AnswerEvaluation[] = reviewingSubmission.snapshot.questions.map((question) => ({
                        questionId: question.id,
                        awardedPoints: Number(evaluationScores[question.id] ?? 0),
                        feedback: evaluationNotes[question.id] ?? '',
                      }))
                      run(() => actions.updateEvaluation(reviewingSubmission.id, activeActorId, scores, generalFeedback, reviewingSubmission.studentId), () => {
                        setSelectedSubmissionId('')
                        setSelectedStudentId('')
                      })
                    }}
                  ><Check size={15} /> Salvar alterações</button>
                  <div className="review-divider">OU</div>
                  <button
                    className="button button-outline button-full"
                    onClick={() => {
                      if (!generalFeedback.trim()) {
                        onError('Escreva um feedback antes de solicitar revisão.')
                        return
                      }
                      const scores: AnswerEvaluation[] = reviewingSubmission.snapshot.questions.map((question) => ({
                        questionId: question.id,
                        awardedPoints: Number(evaluationScores[question.id] ?? 0),
                        feedback: evaluationNotes[question.id] ?? '',
                      }))
                      run(() => actions.updateEvaluation(reviewingSubmission.id, activeActorId, scores, generalFeedback, reviewingSubmission.studentId, true), () => {
                        setSelectedSubmissionId('')
                        setSelectedStudentId('')
                      })
                    }}
                  >Solicitar nova tentativa</button>
                  <button
                    className="button button-danger button-full"
                    onClick={() => {
                      if (!window.confirm('Excluir esta avaliação? A tentativa volta para a fila de correção.')) return
                      run(() => actions.deleteEvaluation(reviewingSubmission.id, activeActorId, reviewingSubmission.studentId), () => {
                        setSelectedSubmissionId('')
                        setSelectedStudentId('')
                      })
                    }}
                  >Excluir avaliação</button>
                  <p className="review-warning">Você pode editar nota e comentários a qualquer momento. Excluir devolve a tentativa à fila.</p>
                </>
              ) : (
                <>
                  <button
                    className="button button-primary button-full"
                    onClick={() => {
                      const scores: AnswerEvaluation[] = reviewingSubmission.snapshot.questions.map((question) => ({
                        questionId: question.id,
                        awardedPoints: Number(evaluationScores[question.id] ?? 0),
                        feedback: evaluationNotes[question.id] ?? '',
                      }))
                      run(() => actions.evaluateSubmission(reviewingSubmission.id, activeActorId, scores, generalFeedback, reviewingSubmission.studentId), () => {
                        setSelectedSubmissionId('')
                        setSelectedStudentId('')
                      })
                    }}
                  ><Check size={15} /> Salvar nota e feedback</button>
                  <div className="review-divider">OU</div>
                  <button
                    className="button button-outline button-full"
                    onClick={() => {
                      if (!generalFeedback.trim()) {
                        onError('Escreva um feedback antes de solicitar revisão.')
                        return
                      }
                      const scores: AnswerEvaluation[] = reviewingSubmission.snapshot.questions.map((question) => ({
                        questionId: question.id,
                        awardedPoints: Number(evaluationScores[question.id] ?? 0),
                        feedback: evaluationNotes[question.id] ?? '',
                      }))
                      run(() => actions.requestRevision(reviewingSubmission.id, activeActorId, scores, generalFeedback, reviewingSubmission.studentId), () => {
                        setSelectedSubmissionId('')
                        setSelectedStudentId('')
                      })
                    }}
                  >Solicitar nova tentativa</button>
                  <p className="review-warning">A avaliação registrada pode ser editada ou excluída depois, a qualquer momento.</p>
                </>
              )}
            </aside>
          </div>
        </div>
      )
    }

    return (
      <div className="lab-page">
        <div className="lab-heading lab-heading-row">
          <div><div className="eyebrow">MODO INSTRUTOR · LABORATÓRIO</div><h1>Atividades</h1><p>Crie, edite, libere e corrija atividades de treinamento.</p></div>
          <button className="button button-primary" disabled={state.modules.length === 0} onClick={() => setEditingActivity(activityInput(undefined, state.modules[0]?.id ?? ''))}><Plus size={16} /> Nova atividade</button>
        </div>
        {savedNotice && <div className="success-message"><Check size={16} /> {savedNotice}</div>}
        {persistenceMode === 'firebase' && <button className="text-button" onClick={() => setShowArchivedActivities((value) => !value)}>{showArchivedActivities ? 'Ocultar arquivadas' : 'Ver arquivadas'}</button>}
        <section className="panel activity-list-panel">
          <div className="list-heading"><div>ATIVIDADE / MÓDULO</div><div>VERSÃO</div><div>LIBERAÇÃO</div><div>AGUARDANDO CORREÇÃO</div><div /></div>
          {state.activities.filter((activity) => !activity.deletedAt && (showArchivedActivities || !activity.archived)).map((activity) => (
            <div className="activity-list-row" key={activity.id}>
              <div className="activity-list-main"><strong>{activity.title}</strong><span>{moduleNames.get(activity.moduleId) ?? 'Módulo removido'} · {activity.questions.length} perguntas · {activity.logs.length} logs</span></div>
              <span className="version-badge">v{activity.version}</span>
              <span className={activity.archived ? 'draft-badge' : activity.published ? 'published-badge' : 'draft-badge'}>{activity.archived ? 'Arquivada' : activity.published ? 'Liberada' : 'Rascunho'}</span>
              <span className="queue-count">{state.submissions.filter((item) => item.activityId === activity.id && item.status === 'submitted').length}</span>
              <button className="button button-outline button-small" disabled={activity.archived} onClick={() => setEditingActivity(activityInput(activity))}>Editar</button>
              {persistenceMode === 'firebase' && <>
                <button className="button button-outline button-small" onClick={() => {
                  const verb = activity.archived ? 'restaurar' : 'arquivar'
                  if (!window.confirm(`Deseja ${verb} a atividade “${activity.title}”? Respostas, notas e histórico serão preservados.`)) return
                  run(() => actions.setActivityArchived?.(activity.id, !activity.archived) ?? Promise.reject(new Error('Operação de arquivamento indisponível.')))
                }}>{activity.archived ? 'Restaurar' : 'Arquivar'}</button>
                <button className="button button-danger button-small" onClick={() => {
                  if (!window.confirm(`Excluir “${activity.title}” da listagem? A atividade será ocultada, mas respostas, notas e histórico existente serão preservados.`)) return
                  run(() => actions.deleteActivity?.(activity.id) ?? Promise.reject(new Error('Operação de exclusão indisponível.')))
                }}>Excluir</button>
              </>}
            </div>
          ))}
          {state.activities.filter((activity) => showArchivedActivities || !activity.archived).length === 0 && <p className="empty-state">Nenhuma atividade nesta lista.</p>}
          <p className="local-hint">Excluir oculta novas tentativas, preservando versões, respostas, notas e histórico existentes.</p>
        </section>
        <section className="panel correction-panel">
          <div className="panel-heading"><div><div className="eyebrow">FILA DE CORREÇÃO</div><h2>Respostas enviadas</h2></div><span className="queue-count">{submittedSubmissions.length}</span></div>
          {submittedSubmissions.length === 0 ? (
            <p className="empty-state">Nenhuma tentativa aguardando correção.</p>
          ) : submittedSubmissions.map((submission) => (
            <div className="correction-row" key={`${submission.studentId}__${submission.id}`}>
              <div><strong>{submission.snapshot.title}</strong><span>{persistenceMode === 'firebase' ? (state.profiles.find((profile) => profile.id === submission.studentId)?.displayName ?? `UID ${submission.studentId}`) : 'Aluno demonstração'} · Tentativa {submission.attempt} · {submission.submittedAt ? new Date(submission.submittedAt).toLocaleString('pt-BR') : ''}</span></div>
              <button className="button button-primary button-small" onClick={() => openSubmission(submission)}>Corrigir <ArrowRight size={14} /></button>
            </div>
          ))}
        </section>
        <section className="panel correction-panel">
          <div className="panel-heading"><div><div className="eyebrow">CORRIGIDAS</div><h2>Tentativas corrigidas</h2></div></div>
          {state.submissions.filter((item) => item.status === 'reviewed' || item.status === 'revision_requested').length === 0 ? (
            <p className="empty-state">Nenhuma tentativa corrigida ainda.</p>
          ) : state.submissions.filter((item) => item.status === 'reviewed' || item.status === 'revision_requested').map((submission) => {
            const evaluation = state.evaluations.find((item) => item.submissionId === submission.id && item.studentId === submission.studentId)
            return (
              <div className="correction-row" key={`${submission.studentId}__${submission.id}`}>
                <div><strong>{submission.snapshot.title}</strong><span>{persistenceMode === 'firebase' ? (state.profiles.find((profile) => profile.id === submission.studentId)?.displayName ?? `UID ${submission.studentId}`) : 'Aluno demonstração'} · Tentativa {submission.attempt} · {submission.status === 'revision_requested' ? 'Revisão solicitada' : evaluation ? `${evaluation.score.toFixed(1)} / 10` : 'Corrigida'}</span></div>
                <button className="button button-outline button-small" onClick={() => openSubmission(submission)}>Editar correção <ArrowRight size={14} /></button>
              </div>
            )
          })}
        </section>
        <div className="lab-safety-note"><ShieldCheck size={16} /> {persistenceMode === 'firebase' ? 'Conteúdo e tentativas são carregados do Firestore autorizado.' : 'Conteúdo e tentativas de demonstração ficam armazenados localmente neste navegador.'}</div>
      </div>
    )
  }

  if (studentActivity) {
    const studentEvaluation = activeStudentSubmission
      ? state.evaluations.find((item) => item.submissionId === activeStudentSubmission.id && item.studentId === activeStudentSubmission.studentId)
      : undefined
    const isEditable = activeStudentSubmission?.status === 'draft'
    return (
      <div className="lab-page">
        <div className="lab-heading">
          <div className="eyebrow">MODO ALUNO · LABORATÓRIO</div>
          <h1>{activeStudentSubmission?.snapshot.title ?? studentActivity.title}</h1>
          <p>{activeStudentSubmission?.snapshot.description ?? studentActivity.description}</p>
        </div>
        {savedNotice && <div className="success-message"><Check size={16} /> {savedNotice}</div>}
        <div className="student-layout">
          <div className="student-main">
            <section className="panel context-panel">
              <div className="eyebrow">CONTEXTO DO EXERCÍCIO</div>
              <p>{activeStudentSubmission?.snapshot.context ?? studentActivity.context}</p>
              <div className="snapshot-meta">Versão do conteúdo: v{activeStudentSubmission?.snapshot.version ?? studentActivity.version}</div>
            </section>
            {(activeStudentSubmission?.snapshot.logs ?? studentActivity.logs).length > 0 && (
              <section className="panel student-log-panel">
                <div className="panel-heading"><div><div className="eyebrow">EVIDÊNCIAS</div><h2>Logs da atividade</h2></div></div>
                <LogViewer darkMode={darkMode} logs={activeStudentSubmission?.snapshot.logs ?? studentActivity.logs} />
              </section>
            )}
            {activeStudentSubmission && (
              <section className="panel student-answers-panel">
                <div className="panel-heading"><div><div className="eyebrow">ANÁLISE</div><h2>{isEditable ? 'Suas respostas' : `Tentativa ${activeStudentSubmission.attempt}`}</h2></div>
                  <span className={`submission-state state-${activeStudentSubmission.status}`}>{statusLabel(activeStudentSubmission.status)}</span>
                </div>
                <div className="student-question-list">
                  {activeStudentSubmission.snapshot.questions.map((question, index) => {
                    const earned = studentEvaluation?.answers.find((item) => item.questionId === question.id)
                    return (
                      <div className="student-question" key={question.id}>
                        <label className="student-question-label" htmlFor={`answer-${question.id}`}>
                          <span>{String(index + 1).padStart(2, '0')}</span><strong>{question.prompt}</strong><small>{question.points} {question.points === 1 ? 'ponto' : 'pontos'}</small>
                        </label>
                        {isEditable ? (
                          question.type === 'single_choice' ? (
                            <select
                              id={`answer-${question.id}`}
                              onChange={(event) => setAnswers({ ...answers, [question.id]: event.target.value })}
                              value={answers[question.id] ?? ''}
                            >
                              <option value="">Selecione uma opção</option>
                              {(question.options ?? []).map((option) => (
                                <option key={option} value={option}>{option}</option>
                              ))}
                            </select>
                          ) : (
                          <textarea
                            id={`answer-${question.id}`}
                            onChange={(event) => setAnswers({ ...answers, [question.id]: event.target.value })}
                            placeholder="Escreva sua análise com suas próprias palavras e cite as evidências do log..."
                            rows={3}
                            value={answers[question.id] ?? ''}
                          />
                          )
                                                ) : (
                          <div className="locked-answer" id={`answer-${question.id}`}>{activeStudentSubmission.answers[question.id] || 'Sem resposta.'}</div>
                        )}
                        {studentEvaluation && <div className="individual-feedback"><strong>Nota:</strong> {earned?.awardedPoints ?? 0} / {question.points} pontos{earned?.feedback ? <> · <strong>Feedback:</strong> {earned.feedback}</> : null}</div>}
                      </div>
                    )
                  })}
                </div>
                {studentEvaluation && (
                  <div className="grade-feedback">
                    <div className="grade-display">{studentEvaluation.score.toFixed(1)}<span> / 10</span></div>
                    <div><strong>Feedback do instrutor</strong><p>{studentEvaluation.feedback || 'Sem feedback geral.'}</p></div>
                  </div>
                )}
                {activeStudentSubmission.status === 'revision_requested' && activeStudentSubmission.reviewFeedback && (
                  <div className="revision-feedback"><strong>Revisão solicitada pelo instrutor</strong><p>{activeStudentSubmission.reviewFeedback}</p></div>
                )}
                {isEditable && (
                  <div className="student-actions">
                    <button className="button button-outline" onClick={() => saveStudentDraft(false)}><Save size={15} /> Salvar rascunho</button>
                    <button className="button button-primary" onClick={() => {
                      if (!window.confirm('Enviar respostas para correção? Depois do envio, esta tentativa não poderá ser editada.')) return
                      saveStudentDraft(true)
                    }}><Send size={15} /> Enviar para correção</button>
                  </div>
                )}
              </section>
            )}
            {!activeStudentSubmission && (
              <section className="panel start-activity-panel">
                {studentActivity.logs.length > 0 ? <p>Leia os logs, responda às perguntas e justifique suas conclusões com evidências.</p> : <p>Responda às perguntas com base no contexto do exercício.</p>}
                <button className="button button-primary" onClick={() => run(
                  () => actions.createDraft(studentActivity.id, activeActorId),
                  (next) => {
                    const draft = next.submissions.find((item) => item.activityId === studentActivity.id && item.studentId === activeActorId && item.status === 'draft')
                    if (draft) setStudentSubmissionId(draft.id)
                  },
                )}><ArrowRight size={15} /> Iniciar atividade</button>
              </section>
            )}
          </div>
          <aside className="student-aside">
            <section className="panel activity-switcher">
              <div className="eyebrow">ATIVIDADES LIBERADAS</div>
              {state.activities.filter((item) => item.published).map((activity) => (
                <button
                  aria-current={studentActivityId === activity.id ? 'true' : undefined}
                  className="available-activity"
                  key={activity.id}
                  onClick={() => { setStudentActivityId(activity.id); setStudentSubmissionId(''); setSavedNotice('') }}
                >
                  <span>{activity.title}</span><small>{moduleNames.get(activity.moduleId)}</small>
                </button>
              ))}
            </section>
            <section className="panel attempt-history">
              <div className="eyebrow">HISTÓRICO DE TENTATIVAS</div>
              {studentSubmissions.filter((item) => item.activityId === studentActivityId).length === 0 ? (
                <p>Nenhuma tentativa iniciada.</p>
              ) : studentSubmissions.filter((item) => item.activityId === studentActivityId).map((submission) => {
                const evaluation = state.evaluations.find((item) => item.submissionId === submission.id && item.studentId === submission.studentId)
                return (
                  <button aria-label={`Abrir tentativa ${submission.attempt}${evaluation ? `, nota ${evaluation.score.toFixed(1)} de 10` : `, ${statusLabel(submission.status)}`}`} className={`attempt-row ${activeStudentSubmission?.id === submission.id ? 'attempt-row-active' : ''}`} key={submission.id} onClick={() => setStudentSubmissionId(submission.id)}>
                    <span><strong>Tentativa {submission.attempt}</strong><small>Versão v{submission.snapshot.version} · {new Date(submission.createdAt).toLocaleDateString('pt-BR')}</small></span>
                    <span className="attempt-grade">{evaluation ? `${evaluation.score.toFixed(1)}/10` : statusLabel(submission.status)}</span>
                  </button>
                )

              })}
              {pendingRevision?.activityId === studentActivityId && (
                <button className="button button-outline button-full revision-button" onClick={() => {
                  const requested = pendingRevision
                  if (!requested) return
                  run(() => actions.startRevision(requested.id, activeActorId), (next) => {
                    const draft = next.submissions.find((item) => item.parentSubmissionId === requested.id && item.status === 'draft')
                    if (draft) setStudentSubmissionId(draft.id)
                  })
                }}><ArrowRight size={14} /> Iniciar revisão solicitada</button>
              )}
              {allowIndependentAttempts && studentSubmissions.some((item) => item.activityId === studentActivityId && item.status === 'reviewed') && (
                <button className="button button-outline button-full revision-button" onClick={() => run(
                  () => actions.createDraft(studentActivityId, activeActorId),
                  (next) => {
                  const draft = next.submissions.find((item) => item.activityId === studentActivityId && item.studentId === activeActorId && item.status === 'draft')
                  if (draft) setStudentSubmissionId(draft.id)
                  },
                )}><Plus size={14} /> Nova tentativa</button>
              )}
            </section>
            <div className="lab-safety-note"><LockKeyhole size={14} /> {persistenceMode === 'firebase' ? 'Acesso protegido pelas Firestore Security Rules.' : 'Demonstração local: sem conta real ou segurança de produção.'}</div>
          </aside>
        </div>
      </div>
    )
  }

  return (
    <div className="lab-page">
      <div className="lab-heading"><div className="eyebrow">MODO ALUNO · LABORATÓRIO</div><h1>Atividades disponíveis</h1><p>Atividades liberadas pelo instrutor para esta trilha.</p></div>
      <section className="panel activity-list-panel">
        {state.activities.filter((activity) => activity.published && !activity.deletedAt).map((activity) => (
          <button className="available-activity" key={activity.id} onClick={() => setStudentActivityId(activity.id)}>
            <span>{activity.title}</span><small>{moduleNames.get(activity.moduleId)} · {activity.questions.length} perguntas · {activity.logs.length} logs</small>
          </button>
        ))}
        {state.activities.every((activity) => !activity.published) && <p className="empty-state">Ainda não há atividades liberadas.</p>}
      </section>
    </div>
  )
}

function statusLabel(status: Submission['status']): string {
  const labels: Record<Submission['status'], string> = {
    draft: 'Rascunho',
    submitted: 'Aguardando correção',
    reviewed: 'Corrigida',
    revision_requested: 'Revisão solicitada',
  }
  return labels[status]
}

function LogEditor({
  log,
  onUpdate,
  onRemove,
  onImport,
}: {
  log: ActivityLog
  onUpdate: (log: ActivityLog) => void
  onRemove: () => void
  onImport: (file: File) => void
}) {
  return (
    <div className="log-editor">
      <div className="log-editor-heading">
        {log.format === 'json' ? <FileJson size={15} /> : <FileText size={15} />}
        <input aria-label="Nome do arquivo de log" onChange={(event) => onUpdate({ ...log, title: event.target.value })} value={log.title} />
        <label className="button button-outline button-small import-button">
          <Upload size={13} /> Importar JSON/TXT
          <input
            accept=".json,.txt,application/json,text/plain"
            aria-label={`Importar arquivo para ${log.title}`}
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) onImport(file)
              event.target.value = ''
            }}
            type="file"
          />
        </label>
        <button aria-label={`Remover ${log.title}`} className="icon-button remove-log" onClick={onRemove} type="button">×</button>
      </div>
      <textarea
        aria-label={`Conteúdo original de ${log.title}`}
        className="log-edit-area"
        onChange={(event) => onUpdate({ ...log, rawContent: event.target.value })}
        placeholder="Cole aqui o conteúdo fictício do log..."
        rows={Math.min(12, Math.max(5, log.rawContent.split('\n').length))}
        spellCheck={false}
        value={log.rawContent}
      />
      <span className="original-log-note">Importação preserva exatamente os bytes decodificados como texto; o visualizador nunca executa HTML.</span>
    </div>
  )
}

function QuestionEditor({
  question,
  index,
  onUpdate,
  onRemove,
}: {
  question: ActivityQuestion
  index: number
  onUpdate: (question: ActivityQuestion) => void
  onRemove: () => void
}) {
  const isChoice = question.type === 'single_choice'
  return (
    <div className="question-editor">
      <div className="question-editor-head"><span>Pergunta {index + 1}</span><button aria-label={`Remover pergunta ${index + 1}`} className="remove-text-button" onClick={onRemove} type="button">Remover</button></div>
      <label className="form-field">Tipo de pergunta
        <select
          onChange={(event) => onUpdate({
            ...question,
            type: event.target.value === 'single_choice' ? 'single_choice' : 'open',
            options: event.target.value === 'single_choice' ? (question.options ?? []) : [],
          })}
          value={question.type ?? 'open'}
        >
          <option value="open">Aberta (resposta livre)</option>
          <option value="single_choice">Múltípla escolha</option>
        </select>
      </label>
      <label className="form-field">{isChoice ? 'Enunciado' : 'Enunciado discursivo'}
        <textarea onChange={(event) => onUpdate({ ...question, prompt: event.target.value })} required rows={2} value={question.prompt} />
      </label>
      {isChoice ? (
        <label className="form-field">Opções de resposta <span>uma opção por linha, de 2 a 10</span>
          <textarea
            onChange={(event) => onUpdate({ ...question, options: event.target.value.split('\n').filter(Boolean) })}
            rows={3}
            value={(question.options ?? []).join('\n')}
          />
        </label>
      ) : (
        <div className="question-editor-bottom">
          <label className="form-field">Pontos
            <input max={10} min={0.1} onChange={(event) => onUpdate({ ...question, points: Number(event.target.value) })} required step="0.1" type="number" value={question.points} />
          </label>
          <label className="form-field criteria-field">Critérios de avaliação <span>um critério por linha, opcionais</span>
            <textarea
              onChange={(event) => onUpdate({ ...question, criteria: event.target.value.split('\n').filter(Boolean) })}
              rows={2}
              value={question.criteria.join('\n')}
            />
          </label>
        </div>
      )}
    </div>
  )
}
