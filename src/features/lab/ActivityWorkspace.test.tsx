import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ActivityWorkspace from './ActivityWorkspace'
import type { AcademyState } from '../../types/domain'

const state: AcademyState = {
  schemaVersion: 1,
  modules: [{ id: 'demo-module', title: 'Módulo fictício', description: 'Descrição', position: 1, published: true }],
  activities: [{
    id: 'demo-activity', version: 1, moduleId: 'demo-module', title: 'Atividade fictícia',
    description: 'Descrição', context: 'Contexto', published: true, updatedAt: '2025-01-01T00:00:00.000Z',
    logs: [], questions: [{ id: 'q1', prompt: 'Pergunta?', points: 10, criteria: [] }],
  }],
  profiles: [], submissions: [], evaluations: [], events: [],
}

const operations = {
  saveActivity: vi.fn(), createDraft: vi.fn(), startRevision: vi.fn(), saveDraftAnswers: vi.fn(),
  evaluateSubmission: vi.fn(), requestRevision: vi.fn(), setActivityArchived: vi.fn(),
  deleteActivity: vi.fn().mockResolvedValue({ ...state, activities: [] }),
}

describe('ActivityWorkspace soft deletion', () => {
  it('asks explicit confirmation and then soft-deletes an activity in Firebase mode', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<ActivityWorkspace role="instructor" state={state} darkMode={false} onChange={vi.fn()} onError={vi.fn()} operations={operations} actorId="demo-admin" persistenceMode="firebase" />)
    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }))
    expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/respostas, notas e histórico existente serão preservados/i))
    expect(operations.deleteActivity).toHaveBeenCalledWith('demo-activity')
    confirm.mockRestore()
  })
})

// All identifiers and content in this fixture are fictional.

// An existing test verifies server-side active profile authorization in Firestore Rules.

// Soft deletion only changes visibility and submission eligibility.

// Existing submission snapshots and grading history are intentionally retained.