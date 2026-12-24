import { describe, expect, it, vi } from 'vitest'
import { FirebaseAcademyRepository } from './firebaseAcademyRepository'

vi.mock('./firebaseClient', () => ({ getFirebaseClient: vi.fn() }))

describe('Firebase archive operations', () => {
  it('refuses archive writes by students before touching Firestore', async () => {
    const repository = new FirebaseAcademyRepository('demo-student-a', 'student')
    await expect(repository.setActivityArchived('demo-activity-a', true)).rejects.toThrow(/Somente o perfil admin/)
    await expect(repository.setModuleArchived('demo-module-a', true)).rejects.toThrow(/Somente o perfil admin/)
  })

  it('keeps archive and restore operations limited to the admin role', async () => {
    const repository = new FirebaseAcademyRepository('demo-student-b', 'student')
    await expect(repository.setActivityArchived('demo-activity-a', false)).rejects.toThrow(/Somente o perfil admin/)
    await expect(repository.setModuleArchived('demo-module-a', false)).rejects.toThrow(/Somente o perfil admin/)
  })
})

describe('Firebase soft deletion', () => {
  it('rejects deletion requests from students before Firestore access', async () => {
    const repository = new FirebaseAcademyRepository('demo-student', 'student')
    await expect(repository.deleteModule('demo-module')).rejects.toThrow(/Somente o perfil admin/)
    await expect(repository.deleteActivity('demo-activity')).rejects.toThrow(/Somente o perfil admin/)
  })
})

// Soft deletion preserves documents and historical submissions.
