import ActivityWorkspace from './ActivityWorkspace'
import type { AcademyOperations } from '../../data/repositories/academyRepository'
import {
  createDraft,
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
} from '../../data/demo/localAcademy'
import type { AcademyState, UserRole } from '../../types/domain'

const demoOperations: AcademyOperations = {
  saveActivity: (input, actorId) => saveActivity(input, actorId),
  createDraft: (activityId, studentId) => createDraft(activityId, studentId),
  startRevision: (submissionId, studentId) => startRevision(submissionId, studentId),
  saveDraftAnswers: (submissionId, answers, studentId, submit) => {
    let updated = loadAcademyState()
    for (const [questionId, answer] of Object.entries(answers)) {
      updated = saveDraftAnswer(submissionId, questionId, answer, studentId)
    }
    return submit ? submitDraft(submissionId, studentId) : updated
  },
  evaluateSubmission: (submissionId, actorId, answers, feedback) =>
    evaluateSubmission(submissionId, actorId, answers, feedback),
  requestRevision: (submissionId, actorId, _answers, feedback) =>
    requestRevision(submissionId, actorId, feedback),
  updateEvaluation: (submissionId, actorId, answers, feedback, _studentId, revisionRequested) =>
    updateEvaluation(submissionId, actorId, answers, feedback, revisionRequested),
  deleteEvaluation: (submissionId, actorId) => deleteEvaluation(submissionId, actorId),
  deleteSubmission: (submissionId, actorId) => deleteSubmission(submissionId, actorId),
}

export default function DemoActivityWorkspace({
  role,
  state,
  darkMode,
  onChange,
  onError,
}: {
  role: UserRole
  state: AcademyState
  darkMode: boolean
  onChange: (state: AcademyState) => void
  onError: (message: string | null) => void
}) {
  return (
    <ActivityWorkspace
      actorId={role === 'student' ? 'demo-student' : 'demo-instructor'}
      allowIndependentAttempts
      darkMode={darkMode}
      onChange={onChange}
      onError={onError}
      operations={demoOperations}
      persistenceMode="demo"
      role={role}
      state={state}
    />
  )
}
