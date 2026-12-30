import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import StudentsAdminPage from './StudentsAdminPage'
import { createDemoSeed } from '../../data/demo/seed'

describe('student profile administration', () => {
  it('creates a Firestore profile for a supplied Auth UID and opens individual attempt history', async () => {
    const state = createDemoSeed()
    const activity = state.activities[0]
    const submission = {
      id: 'attempt-1',
      activityId: activity.id,
      studentId: 'existing-auth-uid',
      attempt: 1,
      parentSubmissionId: null,
      status: 'reviewed' as const,
      snapshot: {
        version: 3,
        moduleId: activity.moduleId,
        title: 'Snapshot da atividade',
        description: activity.description,
        context: activity.context,
        logs: [],
        questions: [{ id: 'q1', prompt: 'Pergunta da versão antiga', points: 10, criteria: [] }],
      },
      answers: { q1: 'Resposta original.' },
      reviewFeedback: null,
      createdAt: new Date().toISOString(),
      submittedAt: new Date().toISOString(),
      reviewedAt: new Date().toISOString(),
    }
    const onSaveProfile = vi.fn().mockResolvedValue(state)
    const onOpenSubmission = vi.fn()
    render(
      <StudentsAdminPage
        busy={false}
        evaluations={[{
          id: 'final',
          submissionId: submission.id,
          studentId: submission.studentId,
          score: 8,
          totalPoints: 10,
          feedback: 'Feedback manual.',
          answers: [{ questionId: 'q1', awardedPoints: 8, feedback: 'Boa análise.' }],
          evaluatedAt: new Date().toISOString(),
        }]}
        onOpenSubmission={onOpenSubmission}
        onSaveProfile={onSaveProfile}
        profiles={[{ id: submission.studentId, displayName: 'Ana Teste', role: 'student', active: true }]}
        submissions={[submission]}
      />,
    )

    fireEvent.change(screen.getByLabelText('UID existente do Firebase Auth'), { target: { value: 'existing-auth-uid' } })
    fireEvent.change(screen.getByLabelText('Nome do aluno'), { target: { value: 'Ana Teste' } })
    fireEvent.click(screen.getByRole('button', { name: /Criar perfil/ }))
    expect(onSaveProfile).toHaveBeenCalledWith({
      uid: 'existing-auth-uid',
      displayName: 'Ana Teste',
      active: true,
    })

    fireEvent.click(screen.getByRole('button', { name: /Ana Teste.*existing-auth-uid/ }))
    expect(screen.getByRole('button', { name: /Snapshot da atividade/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Snapshot da atividade/ }))
    expect(onOpenSubmission).toHaveBeenCalledWith(submission)
  })
})
