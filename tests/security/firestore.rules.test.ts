import { readFile } from 'node:fs/promises'
import { cwd, env } from 'node:process'
import { resolve } from 'node:path'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

const REAL_ADMIN_UID = 'TiWLittc21VFqIHYUp2Qjm7juwz2'
const ADMIN_UID = 'fake-admin-emulator'
const STUDENT_A = 'student-a'
const STUDENT_B = 'student-b'
const INACTIVE_STUDENT = 'student-inactive'
const PROJECT_ID = 'demo-energy-soc-academy'
const FIXED_DATE = new Date('2025-01-01T00:00:00.000Z')

const firestoreEmulatorHost = env.FIRESTORE_EMULATOR_HOST
const suite = describe.skipIf(!firestoreEmulatorHost)

suite('Firestore Security Rules', () => {
  let environment: RulesTestEnvironment

  beforeAll(async () => {
    const sourceRules = await readFile(resolve(cwd(), 'firestore.rules'), 'utf8')
    const rules = sourceRules.split(REAL_ADMIN_UID).join(ADMIN_UID)
    environment = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: { rules },
    })
  })

  it('keeps published snapshots readable and lets an existing old-version draft submit after publishing a new version', async () => {
    const studentDb = environment.authenticatedContext(STUDENT_B).firestore()
    const adminDb = environment.authenticatedContext(ADMIN_UID).firestore()
    const oldDraft = doc(studentDb, 'students', STUDENT_B, 'submissions', 'activity-a__1')

    await assertSucceeds(setDoc(oldDraft, {
      studentId: STUDENT_B,
      activityId: 'activity-a',
      versionId: 'v1',
      attemptNumber: '1',
      parentSubmissionId: null,
      status: 'draft',
      answers: {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      submittedAt: null,
    }))
    await assertSucceeds(updateDoc(doc(adminDb, 'activities', 'activity-a'), {
      currentVersion: 'v2',
      updatedAt: serverTimestamp(),
    }))

    await assertSucceeds(getDoc(doc(studentDb, 'activities', 'activity-a', 'versions', 'v1')))
    await assertSucceeds(getDoc(doc(studentDb, 'activities', 'activity-a', 'versions', 'v2')))
    await assertFails(setDoc(doc(
      studentDb,
      'students',
      STUDENT_B,
      'submissions',
      'activity-a__2',
    ), {
      studentId: STUDENT_B,
      activityId: 'activity-a',
      versionId: 'v1',
      attemptNumber: '2',
      parentSubmissionId: null,
      status: 'draft',
      answers: {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      submittedAt: null,
    }))
    await assertSucceeds(setDoc(doc(
      studentDb,
      'students',
      STUDENT_B,
      'submissions',
      'activity-a__3',
    ), {
      studentId: STUDENT_B,
      activityId: 'activity-a',
      versionId: 'v2',
      attemptNumber: '3',
      parentSubmissionId: null,
      status: 'draft',
      answers: {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      submittedAt: null,
    }))
    await assertSucceeds(updateDoc(oldDraft, {
      answers: { q1: 'Resposta vinculada ao snapshot v1.' },
      updatedAt: serverTimestamp(),
    }))
    await assertSucceeds(updateDoc(oldDraft, {
      status: 'submitted',
      submittedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }))
  })

  afterAll(async () => {
    await environment?.cleanup()
  })

  it('denies unauthenticated reads and writes', async () => {
    const db = environment.unauthenticatedContext().firestore()

    await assertFails(getDoc(doc(db, 'profiles', STUDENT_A)))
    await assertFails(getDoc(doc(db, 'modules', 'module-a')))
    await assertFails(getDoc(doc(db, 'activities', 'activity-a', 'versions', 'v1')))
    await assertFails(setDoc(doc(db, 'students', STUDENT_A, 'submissions', 'activity-a__1'), {
      studentId: STUDENT_A,
    }))
  })

  beforeEach(async () => {
    await environment.clearFirestore()
    await environment.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore()
      const profile = (role: 'admin' | 'student', active = true) => ({
        displayName: role === 'admin' ? 'Instrutor fictício' : 'Aluno fictício',
        role,
        active,
        createdAt: FIXED_DATE,
        updatedAt: FIXED_DATE,
      })

      await Promise.all([
        setDoc(doc(db, 'profiles', ADMIN_UID), profile('admin')),
        setDoc(doc(db, 'profiles', STUDENT_A), profile('student')),
        setDoc(doc(db, 'profiles', STUDENT_B), profile('student')),
        setDoc(doc(db, 'profiles', INACTIVE_STUDENT), profile('student', false)),
        setDoc(doc(db, 'modules', 'module-a'), {
          title: 'Investigação fictícia',
          description: 'Módulo de teste.',
          position: 0,
          published: true,
          updatedAt: FIXED_DATE,
        }),
        setDoc(doc(db, 'activities', 'activity-a'), {
          moduleId: 'module-a',
          title: 'Atividade fictícia',
          description: 'Atividade usada somente em testes.',
          published: true,
          currentVersion: 'v1',
          updatedAt: FIXED_DATE,
        }),
        setDoc(doc(db, 'activities', 'activity-a', 'versions', 'v1'), {
          moduleId: 'module-a',
          title: 'Atividade fictícia',
          description: 'Versão publicada.',
          context: 'Contexto inventado para o Emulator.',
          published: true,
          version: 1,
          logs: [],
          questionPrompts: ['Qual evidência foi observada?'],
          questionIds: ['q1'],
          createdAt: FIXED_DATE,
        }),
        setDoc(doc(db, 'activities', 'activity-a', 'versions', 'v2'), {
          moduleId: 'module-a',
          title: 'Atividade fictícia',
          description: 'Nova versão publicada.',
          context: 'Contexto inventado para o Emulator.',
          published: true,
          version: 2,
          logs: [],
          questionPrompts: ['Qual evidência foi observada na nova versão?'],
          questionIds: ['q2'],
          createdAt: FIXED_DATE,
        }),
        setDoc(doc(db, 'activities', 'activity-a', 'answerKeys', 'v1'), {
          criteria: { q1: ['Critério privado de exemplo'] },
        }),
        setDoc(doc(db, 'students', STUDENT_A, 'submissions', 'activity-a__1'), {
          studentId: STUDENT_A,
          activityId: 'activity-a',
          versionId: 'v1',
          attemptNumber: '1',
          parentSubmissionId: null,
          status: 'submitted',
          answers: { q1: 'Resposta fictícia.' },
          createdAt: FIXED_DATE,
          updatedAt: FIXED_DATE,
          submittedAt: FIXED_DATE,
        }),
      ])
    })
  })

  it('lets students read only their own profile and published material, never answer keys', async () => {
    const db = environment.authenticatedContext(STUDENT_A).firestore()
    await assertSucceeds(getDoc(doc(db, 'profiles', STUDENT_A)))
    await assertFails(getDoc(doc(db, 'profiles', STUDENT_B)))
    await assertSucceeds(getDoc(doc(db, 'activities', 'activity-a', 'versions', 'v1')))
    await assertFails(getDoc(doc(db, 'activities', 'activity-a', 'answerKeys', 'v1')))
    await assertFails(
      getDoc(doc(db, 'students', STUDENT_B, 'submissions', 'activity-a__1')),
    )
    await assertFails(setDoc(doc(db, 'activities', 'activity-a', 'answerKeys', 'v2'), {
      criteria: { q2: ['Critério criado sem autorização'] },
    }))
    await assertFails(updateDoc(doc(db, 'activities', 'activity-a', 'answerKeys', 'v1'), {
      criteria: { q1: ['Critério alterado sem autorização'] },
    }))
    await assertFails(deleteDoc(doc(db, 'activities', 'activity-a', 'answerKeys', 'v1')))
  })

  it('restricts profile administration and content access to the configured admin UID', async () => {
    const adminDb = environment.authenticatedContext(ADMIN_UID).firestore()
    const studentDb = environment.authenticatedContext(STUDENT_A).firestore()

    await assertSucceeds(getDocs(collection(adminDb, 'profiles')))
    await assertSucceeds(getDoc(doc(adminDb, 'activities', 'activity-a', 'answerKeys', 'v1')))
    await assertFails(updateDoc(doc(adminDb, 'activities', 'activity-a', 'answerKeys', 'v1'), {
      criteria: { q1: ['Critério alterado pelo administrador'] },
    }))
    await assertFails(deleteDoc(doc(adminDb, 'activities', 'activity-a', 'answerKeys', 'v1')))
    await assertSucceeds(setDoc(doc(adminDb, 'profiles', 'new-student'), {
      displayName: 'Novo aluno fictício',
      role: 'student',
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }))
    await assertSucceeds(updateDoc(doc(adminDb, 'profiles', STUDENT_A), {
      active: false,
      updatedAt: serverTimestamp(),
    }))
    await assertFails(getDoc(doc(studentDb, 'modules', 'module-a')))
    await assertFails(updateDoc(doc(studentDb, 'profiles', STUDENT_A), {
      role: 'admin',
      updatedAt: serverTimestamp(),
    }))
    await assertFails(setDoc(doc(studentDb, 'profiles', ADMIN_UID), {
      displayName: 'Elevação fictícia',
      role: 'admin',
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }))
    await assertFails(
      setDoc(doc(studentDb, 'profiles', 'new-student'), {
        displayName: 'Conta não autorizada',
        role: 'student',
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    )
  })

  it('denies inactive accounts and prevents students from creating their own profiles', async () => {
    const db = environment.authenticatedContext(INACTIVE_STUDENT).firestore()

    await assertFails(getDoc(doc(db, 'modules', 'module-a')))
    await assertFails(
      setDoc(doc(db, 'students', INACTIVE_STUDENT, 'submissions', 'activity-a__1'), {
        studentId: INACTIVE_STUDENT,
      }),
    )
  })

  it('revokes student reads and writes after the admin deactivates the profile', async () => {
    const adminDb = environment.authenticatedContext(ADMIN_UID).firestore()
    const studentDb = environment.authenticatedContext(STUDENT_A).firestore()

    await assertSucceeds(updateDoc(doc(adminDb, 'profiles', STUDENT_A), {
      active: false,
      updatedAt: serverTimestamp(),
    }))
    await assertFails(getDoc(doc(studentDb, 'modules', 'module-a')))
    await assertFails(getDoc(doc(
      studentDb,
      'students',
      STUDENT_A,
      'submissions',
      'activity-a__1',
    )))
    await assertFails(updateDoc(doc(
      studentDb,
      'students',
      STUDENT_A,
      'submissions',
      'activity-a__1',
    ), {
      answers: { q1: 'Tentativa após desativação.' },
      updatedAt: serverTimestamp(),
    }))
  })

  it('allows a student to submit a valid draft once and then freezes it', async () => {
    const db = environment.authenticatedContext(STUDENT_A).firestore()
    const submission = doc(db, 'students', STUDENT_A, 'submissions', 'activity-a__2')

    const draft = {
      studentId: STUDENT_A,
      activityId: 'activity-a',
      versionId: 'v1',
      attemptNumber: '2',
      parentSubmissionId: null,
      status: 'draft',
      answers: {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      submittedAt: null,
    }
    await assertSucceeds(setDoc(submission, draft))
    await assertFails(setDoc(submission, draft))
    await assertSucceeds(updateDoc(submission, {
      answers: { q1: 'Evidência fictícia coletada.' },
      updatedAt: serverTimestamp(),
    }))
    const incompleteDraft = doc(db, 'students', STUDENT_A, 'submissions', 'activity-a__3')
    await assertSucceeds(setDoc(incompleteDraft, {
      studentId: STUDENT_A,
      activityId: 'activity-a',
      versionId: 'v1',
      attemptNumber: '3',
      parentSubmissionId: null,
      status: 'draft',
      answers: {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      submittedAt: null,
    }))
    await assertFails(updateDoc(incompleteDraft, {
      status: 'submitted',
      submittedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }))
    await assertSucceeds(updateDoc(submission, {
      status: 'submitted',
      submittedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }))
    await assertFails(updateDoc(submission, {
      answers: { q1: 'Tentativa de alteração após envio.' },
      updatedAt: serverTimestamp(),
    }))
  })

  it('allows only one concurrent create for a deterministic submission ID', async () => {
    const db = environment.authenticatedContext(STUDENT_A).firestore()
    const submission = doc(db, 'students', STUDENT_A, 'submissions', 'activity-a__4')
    const createDraft = () => setDoc(submission, {
      studentId: STUDENT_A,
      activityId: 'activity-a',
      versionId: 'v1',
      attemptNumber: '4',
      parentSubmissionId: null,
      status: 'draft',
      answers: {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      submittedAt: null,
    })

    const results = await Promise.allSettled([createDraft(), createDraft()])
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1)
    await assertSucceeds(getDoc(submission))
  })

  it('rejects mismatched deterministic IDs, unknown question IDs, and edits to published versions', async () => {
    const db = environment.authenticatedContext(STUDENT_A).firestore()
    const mismatchedId = doc(db, 'students', STUDENT_A, 'submissions', 'activity-a__2')
    const unknownQuestion = doc(db, 'students', STUDENT_A, 'submissions', 'activity-a__3')
    const adminDb = environment.authenticatedContext(ADMIN_UID).firestore()

    await assertFails(setDoc(mismatchedId, {
      studentId: STUDENT_A,
      activityId: 'activity-a',
      versionId: 'v1',
      attemptNumber: '1',
      parentSubmissionId: null,
      status: 'draft',
      answers: {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      submittedAt: null,
    }))
    await assertSucceeds(setDoc(unknownQuestion, {
      studentId: STUDENT_A,
      activityId: 'activity-a',
      versionId: 'v1',
      attemptNumber: '3',
      parentSubmissionId: null,
      status: 'draft',
      answers: {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      submittedAt: null,
    }))
    await assertFails(updateDoc(unknownQuestion, {
      answers: { unknown: 'Não corresponde à versão publicada.' },
      updatedAt: serverTimestamp(),
    }))
    await assertFails(
      updateDoc(doc(adminDb, 'activities', 'activity-a', 'versions', 'v1'), {
        title: 'Versão alterada',
      }),
    )
    await assertFails(
      deleteDoc(doc(adminDb, 'activities', 'activity-a', 'versions', 'v1')),
    )
  })

  it('allows one immutable evaluation per submitted attempt and exposes it only to its student', async () => {
    const adminDb = environment.authenticatedContext(ADMIN_UID).firestore()
    const studentDb = environment.authenticatedContext(STUDENT_A).firestore()
    const otherStudentDb = environment.authenticatedContext(STUDENT_B).firestore()
    const evaluation = doc(
      adminDb,
      'students',
      STUDENT_A,
      'submissions',
      'activity-a__1',
      'evaluation',
      'final',
    )
    const result = {
      score: 8,
      totalPoints: 10,
      feedback: 'Feedback fictício.',
      evaluatedAt: serverTimestamp(),
    }

    await assertFails(setDoc(doc(
      adminDb,
      'students',
      STUDENT_A,
      'submissions',
      'activity-a__2',
      'evaluation',
      'final',
    ), result))
    await assertFails(setDoc(doc(
      studentDb,
      'students',
      STUDENT_A,
      'submissions',
      'activity-a__1',
      'evaluation',
      'final',
    ), result))
    await assertSucceeds(setDoc(evaluation, result))
    await assertFails(setDoc(evaluation, result))
    await assertFails(
      getDoc(doc(
        otherStudentDb,
        'students',
        STUDENT_A,
        'submissions',
        'activity-a__1',
        'evaluation',
        'final',
      )),
    )
    await assertSucceeds(
      getDoc(doc(
        studentDb,
        'students',
        STUDENT_A,
        'submissions',
        'activity-a__1',
        'evaluation',
        'final',
      )),
    )
    await assertFails(updateDoc(evaluation, { score: 10 }))
    await assertFails(deleteDoc(evaluation))
    await assertFails(setDoc(doc(
      adminDb,
      'students',
      STUDENT_A,
      'submissions',
      'activity-a__2',
      'evaluation',
      'final',
    ), result))
  })

  it('allows only one concurrent evaluation create for the deterministic final ID', async () => {
    const adminDb = environment.authenticatedContext(ADMIN_UID).firestore()
    const evaluation = doc(
      adminDb,
      'students',
      STUDENT_A,
      'submissions',
      'activity-a__1',
      'evaluation',
      'final',
    )
    const createEvaluation = () => setDoc(evaluation, {
      score: 8,
      totalPoints: 10,
      feedback: 'Avaliação fictícia.',
      evaluatedAt: serverTimestamp(),
    })

    const results = await Promise.allSettled([createEvaluation(), createEvaluation()])
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1)
    await assertSucceeds(getDoc(evaluation))
  })
})
