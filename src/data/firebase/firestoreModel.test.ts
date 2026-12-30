import { describe, expect, it } from 'vitest'
import { submissionDocumentId } from './firestoreModel'

describe('submissionDocumentId', () => {
  it('creates a deterministic ID unique per student, activity and attempt', () => {
    expect(submissionDocumentId('student-a', 'activity-1', 4)).toBe('student-a__activity-1__4')
    expect(submissionDocumentId('student-b', 'activity-1', 4)).toBe('student-b__activity-1__4')
    expect(submissionDocumentId('student-a', 'activity-1', 4)).not.toBe(
      submissionDocumentId('student-b', 'activity-1', 4),
    )
  })

  it('rejects student IDs, activity IDs and attempt numbers outside the Firestore Rules contract', () => {
    expect(() => submissionDocumentId('student_a', 'activity-1', 1)).toThrow()
    expect(() => submissionDocumentId('student-a', 'activity_1', 1)).toThrow()
    expect(() => submissionDocumentId('student-a', 'activity-1', 0)).toThrow()
    expect(() => submissionDocumentId('student-a', 'activity-1', 1000000)).toThrow()
  })
})
