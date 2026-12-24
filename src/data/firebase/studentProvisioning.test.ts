import { describe, expect, it } from 'vitest'
import {
  firebaseAuthErrorMessage,
  getSyntheticStudentEmail,
  normalizeStudentUsername,
  validateStudentPassword,
} from './firebaseClient'

describe('student account input helpers', () => {
  it('normalizes usernames for synthetic email addresses', () => {
    expect(getSyntheticStudentEmail(' Analyst.01 ')).toBe('analyst.01@energy-soc-academy.invalid')
    expect(normalizeStudentUsername(' Blue-Team ')).toBe('blue-team')
  })

  it('rejects invalid usernames and weak passwords', () => {
    expect(() => normalizeStudentUsername('ab')).toThrow(/usuário/)
    expect(() => normalizeStudentUsername('nome com espaço')).toThrow(/usuário/)
    expect(() => validateStudentPassword('short')).toThrow(/senha/)
    expect(() => validateStudentPassword('x'.repeat(129))).toThrow(/senha/)
  })

  it('explains Auth duplicate failures', () => {
    expect(firebaseAuthErrorMessage({ code: 'auth/email-already-in-use' })).toMatch(/já está cadastrado/)
  })
})
