import type {
  AcademyState,
  Activity,
  Evaluation,
  LearningModule,
  Profile,
  Submission,
  ActivityInput,
  AnswerEvaluation,
} from '../../types/domain'

export interface AcademyRepository {
  listModules(): Promise<LearningModule[]>
  listActivities(moduleId?: string): Promise<Activity[]>
  getProfile(profileId: string): Promise<Profile | null>
  listSubmissions(studentId: string): Promise<Submission[]>
  getEvaluation(submissionId: string): Promise<Evaluation | null>
}

export interface AcademyOperations {
  saveActivity(input: ActivityInput, actorId: string): AcademyState | Promise<AcademyState>
  createDraft(activityId: string, studentId: string): AcademyState | Promise<AcademyState>
  startRevision(submissionId: string, studentId: string): AcademyState | Promise<AcademyState>
  saveDraftAnswers(
    submissionId: string,
    answers: Record<string, string>,
    studentId: string,
    submit: boolean,
  ): AcademyState | Promise<AcademyState>
  evaluateSubmission(
    submissionId: string,
    actorId: string,
    answers: AnswerEvaluation[],
    feedback: string,
  ): AcademyState | Promise<AcademyState>
  requestRevision(
    submissionId: string,
    actorId: string,
    answers: AnswerEvaluation[],
    feedback: string,
  ): AcademyState | Promise<AcademyState>
}
