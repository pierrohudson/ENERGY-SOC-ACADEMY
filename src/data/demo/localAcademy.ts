import type {
  AcademyEvent,
  AcademyState,
  Activity,
  ActivityInput,
  ActivitySnapshot,
  AnswerEvaluation,
  Evaluation,
  Submission,
  TrailAssignment,
  TrailItem,
  TrailItemInput,
} from '../../types/domain'
import { createDemoSeed } from './seed'

export const DEMO_STORAGE_KEY = 'energy-soc-academy-demo-v1'

function createId(): string {
  return crypto.randomUUID()
}

function timestamp(): string {
  return new Date().toISOString()
}

function clone<T>(value: T): T {
  return structuredClone(value)
}

function recordEvent(
  state: AcademyState,
  type: AcademyEvent['type'],
  actorId: string,
  entityId: string,
): AcademyState {
  return {
    ...state,
    events: [...state.events, { id: createId(), type, actorId, entityId, occurredAt: timestamp() }],
  }
}

function saveState(state: AcademyState): AcademyState {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state))
  } catch (error) {
    throw new Error(
      error instanceof Error
        ? `Não foi possível salvar a demonstração no navegador: ${error.message}`
        : 'Não foi possível salvar a demonstração no navegador.',
    )
  }
  window.dispatchEvent(new CustomEvent('academy-demo-updated'))
  return state
}

export function loadAcademyState(): AcademyState {
  const stored = localStorage.getItem(DEMO_STORAGE_KEY)
  if (!stored) {
    return saveState(createDemoSeed())
  }

  let state: unknown
  try {
    state = JSON.parse(stored)
  } catch {
    throw new Error('Os dados locais da demonstração não são válidos. Eles não foram sobrescritos.')
  }
  if (
    typeof state !== 'object' ||
    state === null ||
    !('schemaVersion' in state) ||
    state.schemaVersion !== 1 ||
    !('modules' in state) ||
    !Array.isArray(state.modules) ||
    !('activities' in state) ||
    !Array.isArray(state.activities) ||
    !('submissions' in state) ||
    !Array.isArray(state.submissions) ||
    !('evaluations' in state) ||
    !Array.isArray(state.evaluations) ||
    !('events' in state) ||
    !Array.isArray(state.events)
  ) {
    throw new Error('Versão ou formato dos dados locais incompatível. Os dados não foram sobrescritos.')
  }
  const parsed = state as AcademyState
  return {
    ...parsed,
    profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
    trailItems: Array.isArray(parsed.trailItems) ? parsed.trailItems : [],
    trailAssignments: Array.isArray(parsed.trailAssignments) ? parsed.trailAssignments : [],
  }
}

function updateState(updater: (state: AcademyState) => AcademyState): AcademyState {
  return saveState(updater(loadAcademyState()))
}

function createSnapshot(activity: Activity): ActivitySnapshot {
  return clone({
    version: activity.version,
    moduleId: activity.moduleId,
    title: activity.title,
    description: activity.description,
    context: activity.context,
    logs: activity.logs,
    questions: activity.questions,
  })
}

function validateActivity(input: ActivityInput, state: AcademyState): void {
  if (!state.modules.some((module) => module.id === input.moduleId)) {
    throw new Error('Selecione um módulo válido para a atividade.')
  }
  if (!input.title.trim()) throw new Error('Informe o título da atividade.')
  if (input.logs.some((log) => !log.rawContent.trim())) {
    throw new Error('Cada log anexado precisa ter conteúdo. Remova logs vazios ou preencha-os.')
  }
  if (input.questions.length === 0 || input.questions.some((question) => !question.prompt.trim())) {
    throw new Error('Adicione ao menos uma pergunta discursiva.')
  }
  if (input.questions.some((question) => question.criteria.some((criterion) => !criterion.trim()))) {
    throw new Error('Remova critérios vazios das perguntas.')
  }
  if (input.questions.some((question) => {
    const type = question.type ?? 'open'
    if (type !== 'open' && type !== 'single_choice') return true
    if (type === 'single_choice') {
      const options = question.options ?? []
      return options.length < 2 || options.length > 10
        || new Set(options).size !== options.length
        || options.some((option) => !option.trim())
    }
    return (question.options ?? []).length > 0
  })) {
    throw new Error('Perguntas de múltípla escolha precisam de 2 a 10 opções únicas; perguntas abertas não devem ter opções.')
  }
  const totalPoints = input.questions.reduce((sum, question) => sum + question.points, 0)
  if (input.questions.some((question) => question.points <= 0 || !Number.isFinite(question.points))) {
    throw new Error('A pontuação de cada pergunta deve ser maior que zero.')
  }
  if (Math.abs(totalPoints - 10) > 0.001) {
    throw new Error('A soma das pontuações das perguntas deve ser exatamente 10.')
  }
}

export function saveActivity(input: ActivityInput, actorId: string): AcademyState {
  return updateState((state) => {
    validateActivity(input, state)
    const existing = input.id ? state.activities.find((item) => item.id === input.id) : undefined
    const activity: Activity = {
      id: existing?.id ?? createId(),
      version: existing ? existing.version + 1 : 1,
      moduleId: input.moduleId,
      title: input.title.trim(),
      description: input.description.trim(),
      context: input.context.trim(),
      published: input.published,
      updatedAt: timestamp(),
      logs: clone(input.logs),
      questions: clone(input.questions),
    }
    const activities = existing
      ? state.activities.map((item) => (item.id === activity.id ? activity : item))
      : [...state.activities, activity]
    const updatedState = recordEvent(
      state,
      existing ? 'activity_updated' : 'activity_created',
      actorId,
      activity.id,
    )
    return { ...updatedState, activities }
  })
}

export function createDraft(activityId: string, studentId: string): AcademyState {
  return updateState((state) => {
    const activity = state.activities.find((item) => item.id === activityId && item.published)
    if (!activity) throw new Error('Esta atividade não está disponível para o aluno.')
    const previousAttempts = state.submissions.filter(
      (item) => item.activityId === activityId && item.studentId === studentId,
    )
    const latest = previousAttempts.reduce<Submission | undefined>(
      (current, submission) => (!current || submission.attempt > current.attempt ? submission : current),
      undefined,
    )
    if (latest?.status === 'draft') return state
    if (latest?.status === 'submitted') {
      throw new Error('A tentativa enviada aguarda correção.')
    }
    const submission: Submission = {
      id: createId(),
      activityId,
      studentId,
      attempt: (latest?.attempt ?? 0) + 1,
      parentSubmissionId: null,
      status: 'draft',
      snapshot: createSnapshot(activity),
      answers: {},
      reviewFeedback: null,
      createdAt: timestamp(),
      submittedAt: null,
      reviewedAt: null,
    }
    return recordEvent(
      { ...state, submissions: [...state.submissions, submission] },
      'submission_created',
      studentId,
      submission.id,
    )
  })
}

export function startRevision(submissionId: string, studentId: string): AcademyState {
  return updateState((state) => {
    const original = state.submissions.find(
      (item) => item.id === submissionId && item.studentId === studentId,
    )
    if (!original || original.status !== 'revision_requested') {
      throw new Error('Esta tentativa não possui revisão solicitada.')
    }
    const latest = state.submissions
      .filter((item) => item.activityId === original.activityId && item.studentId === studentId)
      .reduce<Submission | undefined>(
        (current, submission) => (!current || submission.attempt > current.attempt ? submission : current),
        undefined,
      )
    if (latest?.status === 'draft') return state
    const revision: Submission = {
      id: createId(),
      activityId: original.activityId,
      studentId,
      attempt: (latest?.attempt ?? 0) + 1,
      parentSubmissionId: original.id,
      status: 'draft',
      snapshot: clone(original.snapshot),
      answers: clone(original.answers),
      reviewFeedback: null,
      createdAt: timestamp(),
      submittedAt: null,
      reviewedAt: null,
    }
    return recordEvent(
      { ...state, submissions: [...state.submissions, revision] },
      'submission_created',
      studentId,
      revision.id,
    )
  })
}

export function saveDraftAnswer(
  submissionId: string,
  questionId: string,
  answer: string,
  studentId: string,
): AcademyState {
  return updateState((state) => {
    const submission = state.submissions.find(
      (item) => item.id === submissionId && item.studentId === studentId,
    )
    if (!submission || submission.status !== 'draft') {
      throw new Error('Somente rascunhos próprios podem ser editados.')
    }
    if (!submission.snapshot.questions.some((question) => question.id === questionId)) {
      throw new Error('A pergunta não pertence a esta tentativa.')
    }
    return recordEvent(
      {
        ...state,
        submissions: state.submissions.map((item) =>
          item.id === submissionId
            ? { ...item, answers: { ...item.answers, [questionId]: answer } }
            : item,
        ),
      },
      'draft_saved',
      studentId,
      submissionId,
    )
  })
}

export function submitDraft(submissionId: string, studentId: string): AcademyState {
  return updateState((state) => {
    const submission = state.submissions.find(
      (item) => item.id === submissionId && item.studentId === studentId,
    )
    if (!submission || submission.status !== 'draft') {
      throw new Error('Somente um rascunho próprio pode ser enviado.')
    }
    if (submission.snapshot.questions.some((question) => !submission.answers[question.id]?.trim())) {
      throw new Error('Responda todas as perguntas antes de enviar.')
    }
    const submissions = state.submissions.map((item) =>
      item.id === submissionId
        ? { ...item, answers: Object.freeze({ ...item.answers }), status: 'submitted' as const, submittedAt: timestamp() }
        : item,
    )
    return recordEvent({ ...state, submissions }, 'submission_sent', studentId, submissionId)
  })
}

function validateAnswerEvaluations(
  submission: Submission,
  answerEvaluations: AnswerEvaluation[],
): { totalPoints: number; awardedPoints: number } {
  const questionIds = new Set(submission.snapshot.questions.map((question) => question.id))
  if (
    answerEvaluations.length !== questionIds.size ||
    answerEvaluations.some((item) => !questionIds.has(item.questionId))
  ) {
    throw new Error('Informe uma avaliação para cada pergunta desta tentativa.')
  }
  for (const question of submission.snapshot.questions) {
    const answerEvaluation = answerEvaluations.find((item) => item.questionId === question.id)
    if (
      !answerEvaluation ||
      !Number.isFinite(answerEvaluation.awardedPoints) ||
      answerEvaluation.awardedPoints < 0 ||
      answerEvaluation.awardedPoints > question.points
    ) {
      throw new Error(`A pontuação de "${question.prompt}" deve ficar entre 0 e ${question.points}.`)
    }
  }
  return {
    totalPoints: submission.snapshot.questions.reduce((sum, question) => sum + question.points, 0),
    awardedPoints: answerEvaluations.reduce((sum, answer) => sum + answer.awardedPoints, 0),
  }
}

export function evaluateSubmission(
  submissionId: string,
  actorId: string,
  answerEvaluations: AnswerEvaluation[],
  feedback: string,
): AcademyState {
  return updateState((state) => {
    const submission = state.submissions.find((item) => item.id === submissionId)
    if (!submission) {
      throw new Error('Esta tentativa não existe.')
    }
    if (state.evaluations.some((item) => item.submissionId === submissionId)) {
      throw new Error('Esta tentativa já foi corrigida. As avaliações são preservadas.')
    }
    if (submission.status !== 'submitted') {
      throw new Error('Esta tentativa não está aguardando correção.')
    }
    const { totalPoints, awardedPoints } = validateAnswerEvaluations(submission, answerEvaluations)
    const evaluation: Evaluation = {
      id: createId(),
      submissionId,
      studentId: submission.studentId,
      score: Math.round((awardedPoints / totalPoints) * 100) / 10,
      totalPoints,
      feedback: feedback.trim(),
      answers: clone(answerEvaluations),
      evaluatedAt: timestamp(),
    }
    return recordEvent(
      {
        ...state,
        submissions: state.submissions.map((item) =>
          item.id === submissionId ? { ...item, status: 'reviewed', reviewedAt: evaluation.evaluatedAt } : item,
        ),
        evaluations: [...state.evaluations, evaluation],
      },
      'evaluation_created',
      actorId,
      submissionId,
    )
  })
}

export function updateEvaluation(
  submissionId: string,
  actorId: string,
  answerEvaluations: AnswerEvaluation[],
  feedback: string,
  revisionRequested = false,
): AcademyState {
  return updateState((state) => {
    const submission = state.submissions.find((item) => item.id === submissionId)
    if (!submission) throw new Error('Esta tentativa não existe.')
    const existing = state.evaluations.find((item) => item.submissionId === submissionId)
    if (!existing || submission.status === 'submitted') {
      throw new Error('Esta tentativa ainda não foi corrigida.')
    }
    const { totalPoints, awardedPoints } = validateAnswerEvaluations(submission, answerEvaluations)
    const evaluation: Evaluation = {
      ...existing,
      score: Math.round((awardedPoints / totalPoints) * 100) / 10,
      totalPoints,
      feedback: feedback.trim(),
      answers: clone(answerEvaluations),
      evaluatedAt: timestamp(),
    }
    return recordEvent(
      {
        ...state,
        submissions: state.submissions.map((item) =>
          item.id === submissionId
            ? {
                ...item,
                status: revisionRequested ? 'revision_requested' as const : 'reviewed' as const,
                reviewFeedback: revisionRequested ? feedback.trim() : null,
                reviewedAt: evaluation.evaluatedAt,
              }
            : item,
        ),
        evaluations: state.evaluations.map((item) => (item.id === existing.id ? evaluation : item)),
      },
      'evaluation_updated',
      actorId,
      submissionId,
    )
  })
}

export function deleteEvaluation(submissionId: string, actorId: string): AcademyState {
  return updateState((state) => {
    const submission = state.submissions.find((item) => item.id === submissionId)
    if (!submission) throw new Error('Esta tentativa não existe.')
    if (!state.evaluations.some((item) => item.submissionId === submissionId)) {
      throw new Error('Esta tentativa ainda não foi corrigida.')
    }
    return recordEvent(
      {
        ...state,
        submissions: state.submissions.map((item) =>
          item.id === submissionId
            ? { ...item, status: 'submitted' as const, reviewFeedback: null, reviewedAt: null }
            : item,
        ),
        evaluations: state.evaluations.filter((item) => item.submissionId !== submissionId),
      },
      'evaluation_deleted',
      actorId,
      submissionId,
    )
  })
}

export function deleteSubmission(submissionId: string, actorId: string): AcademyState {
  return updateState((state) => {
    const submission = state.submissions.find((item) => item.id === submissionId)
    if (!submission) throw new Error('Esta tentativa não existe.')
    return recordEvent(
      {
        ...state,
        submissions: state.submissions.filter((item) => item.id !== submissionId),
        evaluations: state.evaluations.filter((item) => item.submissionId !== submissionId),
      },
      'submission_deleted',
      actorId,
      submissionId,
    )
  })
}

export function createTrailItem(input: TrailItemInput, actorId: string, studentIds: string[]): AcademyState {
  return updateState((state) => {
    if (!input.title.trim()) throw new Error('Informe o título do item da trilha.')
    if (input.kind === 'module') {
      if (!input.moduleId || !state.modules.some((module) => module.id === input.moduleId)) {
        throw new Error('Selecione um módulo válido da plataforma.')
      }
    } else if (input.kind !== 'course') {
      throw new Error('Tipo de item da trilha inválido.')
    }
    const item: TrailItem = {
      id: input.id ?? createId(),
      kind: input.kind,
      title: input.title.trim(),
      provider: input.provider?.trim() || null,
      url: input.url?.trim() || null,
      moduleId: input.kind === 'module' ? input.moduleId ?? null : null,
      position: Number.isFinite(input.position) ? input.position : 0,
      createdAt: timestamp(),
    }
    const assignments = uniqueStudentIds(studentIds).map((studentId) => buildTrailAssignment(item, studentId))
    return recordEvent(
      { ...state, trailItems: [...state.trailItems, item], trailAssignments: [...state.trailAssignments, ...assignments] },
      'trail_item_created',
      actorId,
      item.id,
    )
  })
}

export function assignTrailItem(trailItemId: string, actorId: string, studentIds: string[]): AcademyState {
  return updateState((state) => {
    const item = state.trailItems.find((candidate) => candidate.id === trailItemId)
    if (!item) throw new Error('Este item da trilha não existe.')
    const assignments = uniqueStudentIds(studentIds)
      .filter((studentId) => !state.trailAssignments.some((entry) => entry.trailItemId === trailItemId && entry.studentId === studentId))
      .map((studentId) => buildTrailAssignment(item, studentId))
    if (assignments.length === 0) return state
    return recordEvent(
      { ...state, trailAssignments: [...state.trailAssignments, ...assignments] },
      'trail_assigned',
      actorId,
      trailItemId,
    )
  })
}

export function unassignTrailAssignment(trailItemId: string, studentId: string, actorId: string): AcademyState {
  return updateState((state) => {
    if (!state.trailAssignments.some((entry) => entry.trailItemId === trailItemId && entry.studentId === studentId)) {
      throw new Error('Este aluno não possui este item na trilha.')
    }
    return recordEvent(
      {
        ...state,
        trailAssignments: state.trailAssignments.filter(
          (entry) => !(entry.trailItemId === trailItemId && entry.studentId === studentId),
        ),
      },
      'trail_unassigned',
      actorId,
      trailItemId,
    )
  })
}

export function submitTrailCertificate(
  trailItemId: string,
  studentId: string,
  certificateUrl: string,
  certificateName: string | null = null,
): AcademyState {
  return updateState((state) => {
    const assignment = state.trailAssignments.find(
      (entry) => entry.trailItemId === trailItemId && entry.studentId === studentId,
    )
    if (!assignment) throw new Error('Este item não está na sua trilha.')
    if (assignment.kind !== 'course') throw new Error('Certificado é enviado apenas para cursos externos.')
    if (!certificateUrl.trim()) throw new Error('Informe o link ou envie o arquivo do certificado.')
    return recordEvent(
      {
        ...state,
        trailAssignments: state.trailAssignments.map((entry) =>
          entry.trailItemId === trailItemId && entry.studentId === studentId
            ? {
                ...entry,
                status: 'submitted' as const,
                certificateUrl: certificateUrl.trim(),
                certificateName: certificateName?.trim() || null,
                submittedAt: timestamp(),
                reviewedAt: null,
                reviewedBy: null,
              }
            : entry,
        ),
      },
      'trail_certificate_submitted',
      studentId,
      trailItemId,
    )
  })
}

export function reviewTrailAssignment(
  trailItemId: string,
  studentId: string,
  actorId: string,
  completed: boolean,
): AcademyState {
  return updateState((state) => {
    const assignment = state.trailAssignments.find(
      (entry) => entry.trailItemId === trailItemId && entry.studentId === studentId,
    )
    if (!assignment) throw new Error('Este aluno não possui este item na trilha.')
    return recordEvent(
      {
        ...state,
        trailAssignments: state.trailAssignments.map((entry) =>
          entry.trailItemId === trailItemId && entry.studentId === studentId
            ? {
                ...entry,
                status: completed ? 'completed' as const : 'pending' as const,
                reviewedAt: timestamp(),
                reviewedBy: actorId,
              }
            : entry,
        ),
      },
      'trail_reviewed',
      actorId,
      trailItemId,
    )
  })
}

function uniqueStudentIds(studentIds: string[]): string[] {
  return [...new Set(studentIds.map((id) => id.trim()).filter(Boolean))]
}

function buildTrailAssignment(item: TrailItem, studentId: string): TrailAssignment {
  return {
    id: `${item.id}__${studentId}`,
    trailItemId: item.id,
    studentId,
    kind: item.kind,
    title: item.title,
    provider: item.provider,
    url: item.url,
    moduleId: item.moduleId,
    status: 'pending',
    certificateUrl: null,
    certificateName: null,
    assignedAt: timestamp(),
    submittedAt: null,
    reviewedAt: null,
    reviewedBy: null,
  }
}

export function requestRevision(
  submissionId: string,
  actorId: string,
  feedback: string,
): AcademyState {
  return updateState((state) => {
    const submission = state.submissions.find((item) => item.id === submissionId)
    if (!submission || submission.status !== 'submitted') {
      throw new Error('A revisão só pode ser solicitada para uma tentativa aguardando correção.')
    }
    if (state.evaluations.some((item) => item.submissionId === submissionId)) {
      throw new Error('Esta tentativa já foi corrigida.')
    }
    return recordEvent(
      {
        ...state,
        submissions: state.submissions.map((item) =>
          item.id === submissionId
            ? {
                ...item,
                status: 'revision_requested',
                reviewFeedback: feedback.trim(),
                reviewedAt: timestamp(),
              }
            : item,
        ),
      },
      'revision_requested',
      actorId,
      submissionId,
    )
  })
}

export function clearDemoData(): AcademyState {
  return saveState(createDemoSeed())
}
