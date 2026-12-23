import { describe, expect, it } from 'vitest'
import { submissionDocumentId } from './firestoreModel'

describe('submissionDocumentId', () => {
  it('creates a deterministic ID for a student attempt', () => {
    expect(submissionDocumentId('activity-1', 4)).toBe('activity-1__4')
  })

  it('rejects activity IDs and attempt numbers outside the Firestore Rules contract', () => {
    expect(() => submissionDocumentId('activity_1', 1)).toThrow()
    expect(() => submissionDocumentId('activity-1', 0)).toThrow()
    expect(() => submissionDocumentId('activity-1', 1000000)).toThrow()
  })
})
