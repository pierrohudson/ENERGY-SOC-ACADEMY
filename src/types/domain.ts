export type UserRole = 'instructor' | 'student'
export type LogFormat = 'json' | 'text'
export type QuestionType = 'open' | 'single_choice'
export type SubmissionStatus =
  | 'draft'
  | 'submitted'
  | 'reviewed'
  | 'revision_requested'

export interface Profile {
  id: string
  displayName: string
  role: UserRole
  active?: boolean
}

export type ModuleResourceKind = 'video' | 'file' | 'link'

export interface ModuleResource {
  id: string
  title: string
  kind: ModuleResourceKind
  url: string
  description?: string
}

export interface LearningModule {
  id: string
  title: string
  description: string
  position: number
  published: boolean
  archived?: boolean
  deletedAt?: string | null
  resources?: ModuleResource[]
}

export interface ActivityLog {
  id: string
  title: string
  format: LogFormat
  rawContent: string
}

export interface ActivityQuestion {
  id: string
  prompt: string
  points: number
  criteria: string[]
  type?: QuestionType
  options?: string[]
}

export interface Activity {
  id: string
  version: number
  moduleId: string
  title: string
  description: string
  context: string
  published: boolean
  archived?: boolean
  deletedAt?: string | null
  updatedAt: string
  logs: ActivityLog[]
  questions: ActivityQuestion[]
}

export interface ActivitySnapshot {
  version: number
  moduleId: string
  title: string
  description: string
  context: string
  logs: ActivityLog[]
  questions: ActivityQuestion[]
}

export interface Submission {
  id: string
  activityId: string
  studentId: string
  attempt: number
  parentSubmissionId: string | null
  status: SubmissionStatus
  snapshot: ActivitySnapshot
  answers: Record<string, string>
  reviewFeedback: string | null
  createdAt: string
  submittedAt: string | null
  reviewedAt: string | null
}

export interface AnswerEvaluation {
  questionId: string
  awardedPoints: number
  feedback: string
}

export interface Evaluation {
  id: string
  submissionId: string
  studentId: string
  score: number
  totalPoints: number
  feedback: string
  answers: AnswerEvaluation[]
  evaluatedAt: string
}

export interface AcademyEvent {
  id: string
  type:
    | 'activity_created'
    | 'activity_updated'
    | 'draft_saved'
    | 'submission_created'
    | 'submission_sent'
    | 'evaluation_created'
    | 'evaluation_updated'
    | 'evaluation_deleted'
    | 'submission_deleted'
    | 'revision_requested'
    | 'trail_item_created'
    | 'trail_assigned'
    | 'trail_certificate_submitted'
    | 'trail_reviewed'
    | 'trail_unassigned'
  actorId: string
  entityId: string
  occurredAt: string
}

export type TrailItemKind = 'course' | 'module'
export type TrailAssignmentStatus = 'pending' | 'submitted' | 'completed'

export interface TrailItem {
  id: string
  kind: TrailItemKind
  title: string
  provider: string | null
  url: string | null
  moduleId: string | null
  position: number
  createdAt: string
}

export interface TrailItemInput {
  id?: string
  kind: TrailItemKind
  title: string
  provider?: string
  url?: string
  moduleId?: string
  position: number
}

export interface TrailAssignment {
  id: string
  trailItemId: string
  studentId: string
  kind: TrailItemKind
  title: string
  provider: string | null
  url: string | null
  moduleId: string | null
  status: TrailAssignmentStatus
  certificateUrl: string | null
  certificateName: string | null
  assignedAt: string
  submittedAt: string | null
  reviewedAt: string | null
  reviewedBy: string | null
}

export interface AcademyState {
  schemaVersion: 1
  modules: LearningModule[]
  activities: Activity[]
  profiles: Profile[]
  submissions: Submission[]
  evaluations: Evaluation[]
  trailItems: TrailItem[]
  trailAssignments: TrailAssignment[]
  events: AcademyEvent[]
}

export interface ActivityInput {
  id?: string
  moduleId: string
  title: string
  description: string
  context: string
  published: boolean
  logs: ActivityLog[]
  questions: ActivityQuestion[]
}
