import type {
  Activity,
  Evaluation,
  LearningModule,
  Profile,
  Submission,
} from '../../types/domain'

export interface AcademyRepository {
  listModules(): Promise<LearningModule[]>
  listActivities(moduleId?: string): Promise<Activity[]>
  getProfile(profileId: string): Promise<Profile | null>
  listSubmissions(studentId: string): Promise<Submission[]>
  getEvaluation(submissionId: string): Promise<Evaluation | null>
}
