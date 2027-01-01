import type {
  AcademyState,
  Activity,
  Evaluation,
  LearningModule,
  Profile,
  Submission,
  ActivityInput,
  AnswerEvaluation,
  TrailItemInput,
} from '../../types/domain'

export interface AcademyRepository {
  listModules(): Promise<LearningModule[]>
  listActivities(moduleId?: string): Promise<Activity[]>
  getProfile(profileId: string): Promise<Profile | null>
  listProfiles?(): Promise<Profile[]>
  listSubmissions(studentId: string): Promise<Submission[]>
  saveStudentProfile?(input: { id: string; displayName: string; active: boolean }): Promise<Profile[]>
  setModuleArchived?(moduleId: string, archived: boolean): Promise<AcademyState>
  setActivityArchived?(activityId: string, archived: boolean): Promise<AcademyState>
  deleteModule?(moduleId: string): Promise<AcademyState>
  deleteActivity?(activityId: string): Promise<AcademyState>
  getEvaluation(submissionId: string, studentId?: string): Promise<Evaluation | null>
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
    studentId?: string,
  ): AcademyState | Promise<AcademyState>
  requestRevision(
    submissionId: string,
    actorId: string,
    answers: AnswerEvaluation[],
    feedback: string,
    studentId?: string,
  ): AcademyState | Promise<AcademyState>
  updateEvaluation(
    submissionId: string,
    actorId: string,
    answers: AnswerEvaluation[],
    feedback: string,
    studentId?: string,
    revisionRequested?: boolean,
  ): AcademyState | Promise<AcademyState>
  deleteEvaluation(submissionId: string, actorId: string, studentId?: string): AcademyState | Promise<AcademyState>
  deleteSubmission(submissionId: string, actorId: string, studentId?: string): AcademyState | Promise<AcademyState>
  createTrailItem(input: TrailItemInput, actorId: string, studentIds: string[]): AcademyState | Promise<AcademyState>
  assignTrailItem(trailItemId: string, actorId: string, studentIds: string[]): AcademyState | Promise<AcademyState>
  unassignTrailAssignment(trailItemId: string, studentId: string, actorId: string): AcademyState | Promise<AcademyState>
  submitTrailCertificate(trailItemId: string, studentId: string, certificateUrl: string, certificateName?: string | null): AcademyState | Promise<AcademyState>
  reviewTrailAssignment(trailItemId: string, studentId: string, actorId: string, completed: boolean): AcademyState | Promise<AcademyState>
  setActivityArchived?(activityId: string, archived: boolean): Promise<AcademyState>
  deleteActivity?(activityId: string): Promise<AcademyState>
}
