import { beforeEach, describe, expect, it } from 'vitest'
import {
  createDraft,
  DEMO_STORAGE_KEY,
  evaluateSubmission,
  loadAcademyState,
  requestRevision,
  saveActivity,
  saveDraftAnswer,
  startRevision,
  submitDraft,
  updateEvaluation,
  deleteEvaluation,
  deleteSubmission,
  createTrailItem,
  assignTrailItem,
  unassignTrailAssignment,
  submitTrailCertificate,
  reviewTrailAssignment,
} from './localAcademy'

const STUDENT = 'demo-student'
const INSTRUCTOR = 'demo-instructor'

function answerEveryQuestion(submissionId: string) {
  let state = loadAcademyState()
  const submission = state.submissions.find((item) => item.id === submissionId)
  if (!submission) throw new Error('test submission missing')
  for (const question of submission.snapshot.questions) {
    state = saveDraftAnswer(submissionId, question.id, `Fato observado para ${question.id}.`, STUDENT)
  }
  return submitDraft(submissionId, STUDENT)
}

describe('local demonstration repository', () => {
  beforeEach(() => {
    localStorage.clear()
    loadAcademyState()
  })

  it('accepts a theoretical activity without logs and multiple question types', () => {
    const initial = loadAcademyState()
    const state = saveActivity({
      moduleId: initial.modules[0]!.id,
      title: 'Teoria fictícia sem evidência',
      description: '',
      context: 'Discussão conceitual fictícia.',
      published: true,
      logs: [],
      questions: [
        { id: 'q-theory-1', prompt: 'Questão conceitual?', points: 5, criteria: ['Explica o conceito.'] },
        { id: 'q-theory-2', prompt: 'Questão prática?', points: 5, criteria: ['Relaciona evidências.'] },
      ],
    }, INSTRUCTOR)
    const activity = state.activities.find((item) => item.title === 'Teoria fictícia sem evidência')
    expect(activity?.logs).toEqual([])
    expect(activity?.questions).toHaveLength(2)
  })

  it('keeps exact original logs and activity version snapshots across edits and reloads', () => {
    const state = loadAcademyState()
    const original = state.activities[0]
    const originalRaw = original.logs[0].rawContent
    const draft = createDraft(original.id, STUDENT).submissions[0]

    saveActivity({
      id: original.id,
      moduleId: original.moduleId,
      title: 'Versão editada',
      description: original.description,
      context: original.context,
      published: true,
      logs: original.logs.map((log) => ({ ...log, rawContent: `${log.rawContent}\n  ` })),
      questions: original.questions,
    }, INSTRUCTOR)

    const reloaded = loadAcademyState()
    expect(reloaded.activities[0].version).toBe(2)
    expect(reloaded.activities[0].logs[0].rawContent).toBe(`${originalRaw}\n  `)
    expect(reloaded.submissions.find((item) => item.id === draft.id)?.snapshot.version).toBe(1)
    expect(reloaded.submissions.find((item) => item.id === draft.id)?.snapshot.logs[0].rawContent).toBe(originalRaw)
    const stored = JSON.parse(localStorage.getItem(DEMO_STORAGE_KEY) ?? '{}') as typeof reloaded
    expect(stored.submissions[0].snapshot.logs[0].rawContent).toBe(originalRaw)
  })

  it('saves theoretical activities with no logs and optional criteria in the original snapshot', () => {
    const moduleId = loadAcademyState().modules[0].id
    const saved = saveActivity({
      moduleId,
      title: 'Atividade teórica fictícia',
      description: '',
      context: 'Contexto sem logs.',
      published: true,
      logs: [],
      questions: [
        { id: 'concept', prompt: 'Explique o conceito.', points: 6, criteria: [] },
        { id: 'action', prompt: 'Indique a ação adequada.', points: 4, criteria: ['Justifica com o contexto.'] },
      ],
    }, INSTRUCTOR)

    const activity = saved.activities.find((item) => item.title === 'Atividade teórica fictícia')
    expect(activity?.logs).toEqual([])
    expect(activity?.questions[0].criteria).toEqual([])
    const submission = createDraft(activity!.id, STUDENT).submissions[0]
    expect(submission.snapshot.logs).toEqual([])
    expect(submission.snapshot.questions.map((question) => question.id)).toEqual(['concept', 'action'])
  })

  it('makes sent answers and manual evaluations immutable and persists the reviewed attempt', () => {
    const activity = loadAcademyState().activities[0]
    const draft = createDraft(activity.id, STUDENT).submissions[0]
    const submitted = answerEveryQuestion(draft.id)
    const sentAttempt = submitted.submissions.find((item) => item.id === draft.id)
    expect(sentAttempt?.status).toBe('submitted')
    expect(() => saveDraftAnswer(draft.id, activity.questions[0].id, 'alterado', STUDENT)).toThrow(/rascunhos próprios/)

    const scoring = activity.questions.map((question) => ({
      questionId: question.id,
      awardedPoints: question.points,
      feedback: 'Critério atendido.',
    }))
    const reviewed = evaluateSubmission(draft.id, INSTRUCTOR, scoring, 'Boa análise, baseada em evidências.')
    expect(reviewed.evaluations[0].score).toBe(10)
    expect(() => evaluateSubmission(draft.id, INSTRUCTOR, scoring, 'Tentativa de alteração.')).toThrow(/já foi corrigida/)

    const reloaded = loadAcademyState()
    expect(reloaded.submissions.find((item) => item.id === draft.id)?.status).toBe('reviewed')
    expect(reloaded.evaluations.find((item) => item.submissionId === draft.id)?.feedback).toBe('Boa análise, baseada em evidências.')
    expect(reloaded.submissions.find((item) => item.id === draft.id)?.answers[activity.questions[0].id]).toContain('Fato observado')
  })

  it('allows editing and deleting an evaluation after grading', () => {
    const activity = loadAcademyState().activities[0]
    const draft = createDraft(activity.id, STUDENT).submissions[0]
    answerEveryQuestion(draft.id)
    const scoring = activity.questions.map((question) => ({
      questionId: question.id,
      awardedPoints: question.points,
      feedback: 'Critério atendido.',
    }))
    evaluateSubmission(draft.id, INSTRUCTOR, scoring, 'Boa análise.')
    const updated = updateEvaluation(draft.id, INSTRUCTOR, scoring.map((item) => ({ ...item, awardedPoints: 0 })), 'Revisado.')
    expect(updated.evaluations.find((item) => item.submissionId === draft.id)?.score).toBe(0)
    expect(updated.evaluations.find((item) => item.submissionId === draft.id)?.feedback).toBe('Revisado.')
    expect(updated.submissions.find((item) => item.id === draft.id)?.status).toBe('reviewed')
    const deleted = deleteEvaluation(draft.id, INSTRUCTOR)
    expect(deleted.evaluations.some((item) => item.submissionId === draft.id)).toBe(false)
    expect(deleted.submissions.find((item) => item.id === draft.id)?.status).toBe('submitted')
    expect(() => deleteEvaluation(draft.id, INSTRUCTOR)).toThrow(/ainda não foi corrigida/)
  })

  it('deletes a submitted attempt together with its evaluation', () => {
    const activity = loadAcademyState().activities[0]
    const draft = createDraft(activity.id, STUDENT).submissions[0]
    answerEveryQuestion(draft.id)
    const scoring = activity.questions.map((question) => ({
      questionId: question.id,
      awardedPoints: question.points,
      feedback: 'Critério atendido.',
    }))
    evaluateSubmission(draft.id, INSTRUCTOR, scoring, 'Boa análise.')
    const deleted = deleteSubmission(draft.id, INSTRUCTOR)
    expect(deleted.submissions.some((item) => item.id === draft.id)).toBe(false)
    expect(deleted.evaluations.some((item) => item.submissionId === draft.id)).toBe(false)
    expect(() => deleteSubmission(draft.id, INSTRUCTOR)).toThrow(/não existe/)
  })

  it('creates a new immutable attempt when the instructor requests a revision', () => {
    const activity = loadAcademyState().activities[0]
    const originalDraft = createDraft(activity.id, STUDENT).submissions[0]
    const sent = answerEveryQuestion(originalDraft.id)
    const requested = requestRevision(originalDraft.id, INSTRUCTOR, 'Investigue também o resultado do bloqueio.')
    const original = requested.submissions.find((item) => item.id === originalDraft.id)

    expect(original?.status).toBe('revision_requested')
    expect(original?.reviewFeedback).toContain('Investigue')
    expect(requested.evaluations).toHaveLength(0)

    const revised = startRevision(originalDraft.id, STUDENT)
    const secondAttempt = revised.submissions.find((item) => item.parentSubmissionId === originalDraft.id)
    expect(secondAttempt?.attempt).toBe(2)
    expect(secondAttempt?.answers).toEqual(sent.submissions.find((item) => item.id === originalDraft.id)?.answers)
    expect(secondAttempt?.snapshot).toEqual(original?.snapshot)
    expect(loadAcademyState().submissions).toHaveLength(2)
  })

  it('creates a trail item for selected students, accepts a certificate and marks it completed', () => {
    const created = createTrailItem(
      { kind: 'course', title: 'Curso fictício de SOC', provider: 'Plataforma fictícia', url: 'https://exemplo.invalid/curso', position: 1 },
      INSTRUCTOR,
      [STUDENT, 'demo-student-2', STUDENT],
    )
    const item = created.trailItems.find((entry) => entry.title === 'Curso fictício de SOC')
    expect(item).toBeDefined()
    expect(created.trailAssignments.filter((entry) => entry.trailItemId === item!.id)).toHaveLength(2)
    expect(created.trailAssignments.every((entry) => entry.status === 'pending')).toBe(true)

    const submitted = submitTrailCertificate(item!.id, STUDENT, 'https://exemplo.invalid/certificado.pdf', 'certificado.pdf')
    expect(submitted.trailAssignments.find((entry) => entry.trailItemId === item!.id && entry.studentId === STUDENT)?.status).toBe('submitted')
    expect(() => submitTrailCertificate(item!.id, 'demo-student-2', '')).toThrow(/link ou envie/)

    const reviewed = reviewTrailAssignment(item!.id, STUDENT, INSTRUCTOR, true)
    expect(reviewed.trailAssignments.find((entry) => entry.trailItemId === item!.id && entry.studentId === STUDENT)?.status).toBe('completed')
    const unreviewed = reviewTrailAssignment(item!.id, STUDENT, INSTRUCTOR, false)
    expect(unreviewed.trailAssignments.find((entry) => entry.trailItemId === item!.id && entry.studentId === STUDENT)?.status).toBe('pending')

    const assigned = assignTrailItem(item!.id, INSTRUCTOR, ['demo-student-3'])
    expect(assigned.trailAssignments.filter((entry) => entry.trailItemId === item!.id)).toHaveLength(3)
    const unassigned = unassignTrailAssignment(item!.id, 'demo-student-3', INSTRUCTOR)
    expect(unassigned.trailAssignments.some((entry) => entry.trailItemId === item!.id && entry.studentId === 'demo-student-3')).toBe(false)
  })

  it('requires a valid module for module trail items and rejects certificates on modules', () => {
    const moduleId = loadAcademyState().modules[0]!.id
    expect(() => createTrailItem({ kind: 'module', title: 'Módulo fictício', position: 0 }, INSTRUCTOR, [STUDENT])).toThrow(/módulo válido/)
    const created = createTrailItem({ kind: 'module', title: 'Módulo fictício', moduleId, position: 0 }, INSTRUCTOR, [STUDENT])
    const item = created.trailItems.find((entry) => entry.title === 'Módulo fictício')
    expect(item).toBeDefined()
    expect(() => submitTrailCertificate(item!.id, STUDENT, 'https://exemplo.invalid/cert.pdf')).toThrow(/cursos externos/)
  })
})
