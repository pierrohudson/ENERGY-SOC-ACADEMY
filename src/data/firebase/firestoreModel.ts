import type { Timestamp } from 'firebase/firestore'

export type FirebaseRole = 'admin' | 'student'
export type FirebaseSubmissionStatus =
  | 'draft'
  | 'submitted'
  | 'reviewed'
  | 'revision_requested'

export interface FirestoreProfileDocument {
  displayName: string
  role: FirebaseRole
  active: boolean
  createdAt: Timestamp
  updatedAt: Timestamp
}

export interface FirestoreModuleDocument {
  title: string
  description: string
  position: number
  published: boolean
  archived?: boolean
  archivedPublished?: boolean
  deletedAt?: Timestamp | null
  updatedAt: Timestamp
}

export interface FirestoreActivityDocument {
  moduleId: string
  title: string
  description: string
  published: boolean
  currentVersion: string
  archived?: boolean
  archivedPublished?: boolean
  deletedAt?: Timestamp | null
  updatedAt: Timestamp
}

export interface FirestoreActivityVersionDocument {
  moduleId: string
  title: string
  description: string
  context: string
  published: boolean
  version: number
  logs: Array<{
    id: string
    title: string
    format: 'json' | 'text'
    rawContent: string
  }>
  questionIds: string[]
  questionPrompts: string[]
  questionPoints: number[]
  createdAt: Timestamp
}

export interface FirestoreAnswerKeyDocument {
  criteria: Record<string, string[]>
  points: Record<string, number>
  totalPoints: number
}

export interface FirestoreSubmissionDocument {
  studentId: string
  activityId: string
  versionId: string
  attemptNumber: string
  parentSubmissionId: string | null
  status: FirebaseSubmissionStatus
  answers: Record<string, string>
  reviewFeedback?: string | null
  reviewedAt?: Timestamp | null
  createdAt: Timestamp
  updatedAt: Timestamp
  submittedAt: Timestamp | null
}

export interface FirestoreEvaluationDocument {
  score: number
  totalPoints: number
  feedback: string
  answerCount?: number
  revisionRequested?: boolean
  evaluatedAt: Timestamp
}

export interface FirestoreAnswerEvaluationDocument {
  awardedPoints: number
  feedback: string
  evaluatedAt: Timestamp
}

export function submissionDocumentId(studentId: string, activityId: string, attemptNumber: number): string {
  if (!/^[A-Za-z0-9-]+$/.test(studentId)) {
    throw new Error('O ID do aluno deve conter somente letras, números e hífens.')
  }
  if (!/^[A-Za-z0-9-]+$/.test(activityId)) {
    throw new Error('O ID da atividade deve conter somente letras, números e hífens.')
  }
  if (!Number.isSafeInteger(attemptNumber) || attemptNumber < 1 || attemptNumber > 999999) {
    throw new Error('O número da tentativa deve ser um inteiro entre 1 e 999999.')
  }
  return `${studentId}__${activityId}__${attemptNumber}`
}
