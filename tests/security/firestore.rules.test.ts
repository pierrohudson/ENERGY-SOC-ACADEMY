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
  writeBatch,
} from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

const REAL_ADMIN_UID = 'TiWLittc21VFqIHYUp2Qjm7juwz2'
const ADMIN_UID = 'demo-admin-emulator'
const STUDENT_A = 'demo-student-a'
const STUDENT_B = 'demo-student-b'
const STUDENT_C = 'demo-student-c'
const INACTIVE_STUDENT = 'demo-student-inactive'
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
    const oldDraft = doc(studentDb, 'students', STUDENT_B, 'submissions', 'demo-activity-a__1')
    await assertSucceeds(setDoc(oldDraft, {
      studentId: STUDENT_B,
      activityId: 'demo-activity-a',
      versionId: 'v1',
      attemptNumber: '1',
      parentSubmissionId: null,
      status: 'draft',
      answers: {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      submittedAt: null,
    }))
    await assertSucceeds(setDoc(doc(studentDb, 'students', STUDENT_B, 'activityAccess', 'demo-activity-a__v1'), {
      activityId: 'demo-activity-a',
      versionId: 'v1',
      sourceSubmissionId: oldDraft.id,
    }))
    await assertSucceeds(updateDoc(doc(adminDb, 'activities', 'demo-activity-a'), {
      currentVersion: 'v2',
      updatedAt: serverTimestamp(),
    }))
    await assertSucceeds(getDoc(doc(studentDb, 'activities', 'demo-activity-a', 'versions', 'v1')))
    await assertSucceeds(getDoc(doc(studentDb, 'activities', 'demo-activity-a', 'versions', 'v2')))
    const otherStudentDb = environment.authenticatedContext(STUDENT_C).firestore()
    await assertFails(getDoc(doc(otherStudentDb, 'activities', 'demo-activity-a', 'versions', 'v1')))
    await assertFails(setDoc(doc(
      studentDb,
      'students',
      STUDENT_B,
      'submissions',
      'demo-activity-a__2',
    ), {
      studentId: STUDENT_B,
      activityId: 'demo-activity-a',
      versionId: 'v1',
      attemptNumber: '2',
      parentSubmissionId: null,
      status: 'draft',
      answers: {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      submittedAt: null,
    }))
    await assertFails(setDoc(doc(
      studentDb,
      'students',
      STUDENT_B,
      'submissions',
      'demo-activity-a__3',
    ), {
      studentId: STUDENT_B,
      activityId: 'demo-activity-a',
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
      answers: { 'demo-question-1': 'Resposta vinculada ao snapshot v1.' },
      updatedAt: serverTimestamp(),
    }))
    await assertSucceeds(updateDoc(oldDraft, {
      status: 'submitted',
      submittedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }))
    await assertSucceeds(updateDoc(doc(adminDb, 'modules', 'demo-module-a'), {
      published: false,
      updatedAt: serverTimestamp(),
    }))
    await assertSucceeds(getDoc(doc(studentDb, 'activities', 'demo-activity-a', 'versions', 'v1')))
    await assertFails(getDoc(doc(studentDb, 'activities', 'demo-activity-a', 'versions', 'v2')))
  })

  afterAll(async () => {
    await environment?.cleanup()
  })

  it('denies unauthenticated reads and writes', async () => {
    const db = environment.unauthenticatedContext().firestore()

    await assertFails(getDoc(doc(db, 'profiles', STUDENT_A)))
    await assertFails(getDoc(doc(db, 'modules', 'demo-module-a')))
    await assertFails(getDoc(doc(db, 'activities', 'demo-activity-a', 'versions', 'v1')))
    await assertFails(setDoc(doc(db, 'students', STUDENT_A, 'submissions', 'demo-activity-a__1'), {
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
        setDoc(doc(db, 'profiles', STUDENT_C), profile('student')),
        setDoc(doc(db, 'profiles', INACTIVE_STUDENT), profile('student', false)),
        setDoc(doc(db, 'modules', 'demo-module-a'), {
          title: 'Investigação fictícia',
          description: 'Módulo de teste.',
          position: 0,
          published: true,
          updatedAt: FIXED_DATE,
        }),
        setDoc(doc(db, 'activities', 'demo-activity-a'), {
          moduleId: 'demo-module-a',
          title: 'Atividade fictícia',
          description: 'Atividade usada somente em testes.',
          published: true,
          currentVersion: 'v1',
          updatedAt: FIXED_DATE,
        }),
        setDoc(doc(db, 'activities', 'demo-activity-a', 'versions', 'v1'), {
          moduleId: 'demo-module-a',
          title: 'Atividade fictícia',
          description: 'Versão publicada.',
          context: 'Contexto inventado para o Emulator.',
          published: true,
          version: 1,
          logs: [],
          questionPrompts: ['Qual evidência foi observada?'],
          questionIds: ['demo-question-1'],
          questionPoints: [10],
          createdAt: FIXED_DATE,
        }),
        setDoc(doc(db, 'activities', 'demo-activity-a', 'versions', 'v2'), {
          moduleId: 'demo-module-a',
          title: 'Atividade fictícia',
          description: 'Nova versão publicada.',
          context: 'Contexto inventado para o Emulator.',
          published: true,
          version: 2,
          logs: [],
          questionPrompts: ['Qual evidência foi observada na nova versão?'],
          questionIds: ['demo-question-2'],
          questionPoints: [10],
          createdAt: FIXED_DATE,
        }),
        setDoc(doc(db, 'activities', 'demo-activity-a', 'answerKeys', 'v1'), {
          criteria: { 'demo-question-1': ['Critério privado de exemplo'] },
          points: { 'demo-question-1': 10 },
          totalPoints: 10,
        }),
        setDoc(doc(db, 'students', STUDENT_A, 'submissions', 'demo-activity-a__1'), {
          studentId: STUDENT_A,
          activityId: 'demo-activity-a',
          versionId: 'v1',
          attemptNumber: '1',
          parentSubmissionId: null,
          status: 'submitted',
          answers: { 'demo-question-1': 'Resposta fictícia.' },
          createdAt: FIXED_DATE,
          updatedAt: FIXED_DATE,
          submittedAt: FIXED_DATE,
        }),
        setDoc(doc(db, 'students', STUDENT_A, 'activityAccess', 'demo-activity-a__v1'), {
          activityId: 'demo-activity-a',
          versionId: 'v1',
          sourceSubmissionId: 'demo-activity-a__1',
        }),
      ])
    })
  })

  it('lets students read only their own profile and published material, never answer keys', async () => {
    const db = environment.authenticatedContext(STUDENT_A).firestore()
    await assertSucceeds(getDoc(doc(db, 'profiles', STUDENT_A)))
    await assertFails(getDoc(doc(db, 'profiles', STUDENT_B)))
    await assertSucceeds(getDoc(doc(db, 'activities', 'demo-activity-a', 'versions', 'v1')))
    await assertFails(getDoc(doc(db, 'activities', 'demo-activity-a', 'answerKeys', 'v1')))
    await assertFails(
      getDoc(doc(db, 'students', STUDENT_B, 'submissions', 'demo-activity-a__1')),
    )
    await assertFails(setDoc(doc(db, 'activities', 'demo-activity-a', 'answerKeys', 'v2'), {
      criteria: { 'demo-question-2': ['Critério criado sem autorização'] },
    }))
    await assertFails(updateDoc(doc(db, 'activities', 'demo-activity-a', 'answerKeys', 'v1'), {
      criteria: { 'demo-question-1': ['Critério alterado sem autorização'] },
    }))
    await assertFails(deleteDoc(doc(db, 'activities', 'demo-activity-a', 'answerKeys', 'v1')))
  })

  it("does not let a student claim another student's historical activity access", async () => {
    const db = environment.authenticatedContext(STUDENT_C).firestore()
    const adminDb = environment.authenticatedContext(ADMIN_UID).firestore()
    await assertFails(setDoc(doc(
      db,
      'students',
      STUDENT_C,
      'activityAccess',
      'demo-activity-a__v1',
    ), {
      activityId: 'demo-activity-a',
      versionId: 'v1',
      sourceSubmissionId: 'demo-activity-a__1',
    }))
    await assertSucceeds(updateDoc(doc(adminDb, 'activities', 'demo-activity-a'), {
      currentVersion: 'v2',
      updatedAt: serverTimestamp(),
    }))
    await assertFails(getDoc(doc(db, 'activities', 'demo-activity-a', 'versions', 'v1')))
  })

  it('lets the admin publish an immutable version with a private answer key', async () => {
    const adminDb = environment.authenticatedContext(ADMIN_UID).firestore()
    const studentDb = environment.authenticatedContext(STUDENT_A).firestore()
    const batch = writeBatch(adminDb)
    batch.set(doc(adminDb, 'modules', 'demo-module-new'), {
      title: 'Novo módulo fictício',
      description: 'Conteúdo de teste.',
      position: 3,
      published: true,
      updatedAt: serverTimestamp(),
    })
    batch.set(doc(adminDb, 'activities', 'demo-activity-new'), {
      moduleId: 'demo-module-new',
      title: 'Atividade publicada pelo admin',
      description: 'Atividade fictícia criada no Emulator.',
      published: true,
      currentVersion: 'v1',
      updatedAt: serverTimestamp(),
    })
    batch.set(doc(adminDb, 'activities', 'demo-activity-new', 'versions', 'v1'), {
      moduleId: 'demo-module-new',
      title: 'Atividade publicada pelo admin',
      description: 'Snapshot imutável.',
      context: 'Contexto inventado.',
      published: true,
      version: 1,
      logs: [{
        id: 'demo-log-new',
        title: 'evento-ficticio.json',
        format: 'json',
        rawContent: '{"event":"blocked"}',
      }],
      questionIds: ['demo-question-new'],
      questionPrompts: ['Qual ação ocorreu?'],
      questionPoints: [10],
      questionTypes: ['open'],
      questionOptions: { 'demo-question-new': [] },
      createdAt: serverTimestamp(),
    })
    batch.set(doc(adminDb, 'activities', 'demo-activity-new', 'answerKeys', 'v1'), {
      criteria: { 'demo-question-new': ['Cita o evento inventado.'] },
      points: { 'demo-question-new': 10 },
      totalPoints: 10,
    })
    await assertSucceeds(batch.commit())
    await assertSucceeds(getDoc(doc(studentDb, 'activities', 'demo-activity-new', 'versions', 'v1')))
    await assertFails(getDoc(doc(studentDb, 'activities', 'demo-activity-new', 'answerKeys', 'v1')))
    await assertFails(setDoc(doc(adminDb, 'activities', 'demo-activity-new', 'versions', 'v2'), {
      moduleId: 'demo-module-new',
      title: 'Versão com estrutura inconsistente',
      description: 'Teste de segurança.',
      context: 'Contexto fictício.',
      published: true,
      version: 2,
      logs: [],
      questionIds: ['demo-question-new-2'],
      questionPrompts: ['Qual escolha?'],
      questionPoints: [10],
      questionTypes: ['single_choice'],
      questionOptions: {},
      createdAt: serverTimestamp(),
    }))
    await assertFails(updateDoc(doc(adminDb, 'activities', 'demo-activity-new', 'versions', 'v1'), {
      title: 'Tentativa de alterar snapshot publicado.',
    }))
  })

  it('lets the admin save module resources and rejects oversized or non-list resources', async () => {
    const adminDb = environment.authenticatedContext(ADMIN_UID).firestore()
    const studentDb = environment.authenticatedContext(STUDENT_A).firestore()
    const moduleRef = doc(adminDb, 'modules', 'demo-module-resources')
    await assertSucceeds(setDoc(moduleRef, {
      title: 'Módulo com recursos fictícios',
      description: 'Vídeo, arquivo e link de teste.',
      position: 4,
      published: true,
      resources: [
        { id: 'video-1', title: 'Aula fictícia', kind: 'video', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
        { id: 'file-1', title: 'Manual fictício', kind: 'file', url: 'https://example.test/manual.pdf', description: 'Leitura de teste.' },
        { id: 'link-1', title: 'Artigo fictício', kind: 'link', url: 'https://example.test/artigo' },
      ],
      updatedAt: serverTimestamp(),
    }))
    await assertSucceeds(getDoc(doc(studentDb, 'modules', 'demo-module-resources')))
    await assertFails(setDoc(doc(adminDb, 'modules', 'demo-module-too-many'), {
      title: 'Muitos recursos', description: '', position: 7, published: true,
      resources: Array.from({ length: 21 }, (_, index) => ({
        id: `r${index}`, title: `Recurso ${index}`, kind: 'link', url: `https://example.test/${index}`,
      })),
      updatedAt: serverTimestamp(),
    }))
    await assertFails(setDoc(doc(adminDb, 'modules', 'demo-module-not-list'), {
      title: 'Recursos não são lista', description: '', position: 9, published: true,
      resources: { id: 'r1', title: 'Recurso', kind: 'link', url: 'https://example.test/a' },
      updatedAt: serverTimestamp(),
    }))
    await assertFails(setDoc(doc(studentDb, 'modules', 'demo-module-student-write'), {
      title: 'Aluno não escreve', description: '', position: 8, published: true,
      resources: [],
      updatedAt: serverTimestamp(),
    }))
  })

  it('allows only admin soft-delete of modules and activities and preserves existing history', async () => {
    const adminDb = environment.authenticatedContext(ADMIN_UID).firestore()
    const studentDb = environment.authenticatedContext(STUDENT_A).firestore()
    const moduleRef = doc(adminDb, 'modules', 'demo-module-a')
    const activityRef = doc(adminDb, 'activities', 'demo-activity-a')
    await assertFails(updateDoc(doc(studentDb, 'activities', 'demo-activity-a'), {
      deletedAt: serverTimestamp(), published: false, updatedAt: serverTimestamp(),
    }))
    await assertSucceeds(updateDoc(activityRef, {
      deletedAt: serverTimestamp(), published: false, updatedAt: serverTimestamp(),
    }))
    await assertFails(updateDoc(activityRef, {
      deletedAt: null, published: true, updatedAt: serverTimestamp(),
    }))
    await assertSucceeds(getDoc(doc(adminDb, 'students', STUDENT_A, 'submissions', 'demo-activity-a__1')))
    await assertFails(setDoc(doc(studentDb, 'students', STUDENT_B, 'submissions', 'demo-activity-a__1'), {
      studentId: STUDENT_B, activityId: 'demo-activity-a', versionId: 'v1', attemptNumber: '1',
      parentSubmissionId: null, status: 'draft', answers: {}, createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(), submittedAt: null,
    }))
    await assertSucceeds(updateDoc(moduleRef, {
      deletedAt: serverTimestamp(), published: false, updatedAt: serverTimestamp(),
    }))
  })

  it('allows admin archive and restore metadata while denying student changes and permanent deletes', async () => {
    const adminDb = environment.authenticatedContext(ADMIN_UID).firestore()
    const studentDb = environment.authenticatedContext(STUDENT_A).firestore()
    const moduleRef = doc(adminDb, 'modules', 'demo-module-a')
    const activityRef = doc(adminDb, 'activities', 'demo-activity-a')

    await assertSucceeds(updateDoc(moduleRef, { archived: true, published: false, archivedPublished: true, updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(activityRef, { archived: true, published: false, archivedPublished: true, updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(activityRef, { archived: false, published: true, archivedPublished: false, updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(studentDb, 'modules', 'demo-module-a'), { archived: true, updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(studentDb, 'activities', 'demo-activity-a'), { archived: true, published: false, updatedAt: serverTimestamp() }))
    await assertFails(deleteDoc(moduleRef))
    await assertFails(deleteDoc(activityRef))
    await assertFails(deleteDoc(doc(adminDb, 'activities', 'demo-activity-a', 'versions', 'v1')))
    await assertFails(deleteDoc(doc(adminDb, 'activities', 'demo-activity-a', 'answerKeys', 'v1')))
  })

  it('restricts profile administration and content access to the configured admin UID', async () => {
    const adminDb = environment.authenticatedContext(ADMIN_UID).firestore()
    const studentDb = environment.authenticatedContext(STUDENT_A).firestore()

    await assertSucceeds(getDocs(collection(adminDb, 'profiles')))
    await assertSucceeds(getDoc(doc(adminDb, 'activities', 'demo-activity-a', 'answerKeys', 'v1')))
    await assertFails(updateDoc(doc(adminDb, 'activities', 'demo-activity-a', 'answerKeys', 'v1'), {
      criteria: { 'demo-question-1': ['Critério alterado pelo administrador'] },
    }))
    await assertFails(deleteDoc(doc(adminDb, 'activities', 'demo-activity-a', 'answerKeys', 'v1')))
    await assertSucceeds(setDoc(doc(adminDb, 'profiles', 'demo-new-student'), {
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
    await assertFails(getDoc(doc(studentDb, 'modules', 'demo-module-a')))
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
      setDoc(doc(studentDb, 'profiles', 'demo-new-student'), {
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

    await assertFails(getDoc(doc(db, 'modules', 'demo-module-a')))
    await assertFails(
      setDoc(doc(db, 'students', INACTIVE_STUDENT, 'submissions', 'demo-activity-a__1'), {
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
    await assertFails(getDoc(doc(studentDb, 'modules', 'demo-module-a')))
    await assertFails(getDoc(doc(
      studentDb,
      'students',
      STUDENT_A,
      'submissions',
      'demo-activity-a__1',
    )))
    await assertFails(updateDoc(doc(
      studentDb,
      'students',
      STUDENT_A,
      'submissions',
      'demo-activity-a__1',
    ), {
      answers: { 'demo-question-1': 'Tentativa após desativação.' },
      updatedAt: serverTimestamp(),
    }))
  })

  it('allows a student to submit a valid draft once and then freezes it', async () => {
    const db = environment.authenticatedContext(STUDENT_B).firestore()
    const submission = doc(db, 'students', STUDENT_B, 'submissions', 'demo-activity-a__1')

    const draft = {
      studentId: STUDENT_B,
      activityId: 'demo-activity-a',
      versionId: 'v1',
      attemptNumber: '1',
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
      answers: { 'demo-question-1': 'Evidência fictícia coletada.' },
      updatedAt: serverTimestamp(),
    }))
    const otherDb = environment.authenticatedContext(STUDENT_C).firestore()
    const incompleteDraft = doc(otherDb, 'students', STUDENT_C, 'submissions', 'demo-activity-a__1')
    await assertSucceeds(setDoc(incompleteDraft, {
      studentId: STUDENT_C,
      activityId: 'demo-activity-a',
      versionId: 'v1',
      attemptNumber: '1',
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
      answers: { 'demo-question-1': 'Tentativa de alteração após envio.' },
      updatedAt: serverTimestamp(),
    }))
  })

  it('allows only one concurrent create for a deterministic submission ID', async () => {
    const db = environment.authenticatedContext(STUDENT_B).firestore()
    const submission = doc(db, 'students', STUDENT_B, 'submissions', 'demo-activity-a__1')
    const createDraft = () => setDoc(submission, {
      studentId: STUDENT_B,
      activityId: 'demo-activity-a',
      versionId: 'v1',
      attemptNumber: '1',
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
    const db = environment.authenticatedContext(STUDENT_B).firestore()
    const mismatchedId = doc(db, 'students', STUDENT_B, 'submissions', 'demo-activity-a__2')
    const unknownQuestion = doc(db, 'students', STUDENT_B, 'submissions', 'demo-activity-a__1')
    const adminDb = environment.authenticatedContext(ADMIN_UID).firestore()

    await assertFails(setDoc(mismatchedId, {
      studentId: STUDENT_B,
      activityId: 'demo-activity-a',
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
      studentId: STUDENT_B,
      activityId: 'demo-activity-a',
      versionId: 'v1',
      attemptNumber: '1',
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
      updateDoc(doc(adminDb, 'activities', 'demo-activity-a', 'versions', 'v1'), {
        title: 'Versão alterada',
      }),
    )
    await assertFails(
      deleteDoc(doc(adminDb, 'activities', 'demo-activity-a', 'versions', 'v1')),
    )
  })

  it('allows one evaluation per submitted attempt and exposes it only to its student', async () => {
    const adminDb = environment.authenticatedContext(ADMIN_UID).firestore()
    const studentDb = environment.authenticatedContext(STUDENT_A).firestore()
    const otherStudentDb = environment.authenticatedContext(STUDENT_B).firestore()
    const evaluation = doc(
      adminDb,
      'students',
      STUDENT_A,
      'submissions',
      'demo-activity-a__1',
      'evaluation',
      'final',
    )
    const result = {
      score: 8,
      totalPoints: 10,
      feedback: 'Feedback fictício.',
      answerCount: 1,
      revisionRequested: false,
      evaluatedAt: serverTimestamp(),
    }

    await assertFails(setDoc(doc(
      adminDb,
      'students',
      STUDENT_A,
      'submissions',
      'demo-activity-a__2',
      'evaluation',
      'final',
    ), result))
    await assertFails(setDoc(doc(
      studentDb,
      'students',
      STUDENT_A,
      'submissions',
      'demo-activity-a__1',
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
        'demo-activity-a__1',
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
        'demo-activity-a__1',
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
      'demo-activity-a__2',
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
      'demo-activity-a__1',
      'evaluation',
      'final',
    )
    const createEvaluation = () => setDoc(evaluation, {
      score: 8,
      totalPoints: 10,
      feedback: 'Avaliação fictícia.',
      answerCount: 1,
      revisionRequested: false,
      evaluatedAt: serverTimestamp(),
    })

    const results = await Promise.allSettled([createEvaluation(), createEvaluation()])
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1)
    await assertSucceeds(getDoc(evaluation))
  })

  it('validates private per-question scores and keeps evaluation answers editable only after grading', async () => {
    const adminDb = environment.authenticatedContext(ADMIN_UID).firestore()
    const studentDb = environment.authenticatedContext(STUDENT_A).firestore()
    const evaluation = doc(adminDb, 'students', STUDENT_A, 'submissions', 'demo-activity-a__1', 'evaluation', 'final')
    await assertSucceeds(setDoc(evaluation, {
      score: 10,
      totalPoints: 10,
      feedback: 'Avaliação por questão fictícia.',
      answerCount: 1,
      revisionRequested: false,
      evaluatedAt: serverTimestamp(),
    }))
    const answer = doc(evaluation, 'answers', 'demo-question-1')
    await assertFails(setDoc(answer, {
      awardedPoints: 10.1,
      feedback: 'Pontuação além do critério privado.',
      evaluatedAt: serverTimestamp(),
    }))
    await assertSucceeds(setDoc(answer, {
      awardedPoints: 8,
      feedback: 'Análise consistente.',
      evaluatedAt: serverTimestamp(),
    }))
    await assertSucceeds(getDoc(doc(studentDb, 'students', STUDENT_A, 'submissions', 'demo-activity-a__1', 'evaluation', 'final', 'answers', 'demo-question-1')))
    await assertFails(updateDoc(answer, { awardedPoints: 10 }))
    await assertFails(deleteDoc(answer))
  })

  it('allows the admin to edit and delete an evaluation after grading', async () => {
    const adminDb = environment.authenticatedContext(ADMIN_UID).firestore()
    const evaluation = doc(adminDb, 'students', STUDENT_A, 'submissions', 'demo-activity-a__1', 'evaluation', 'final')
    const answer = doc(evaluation, 'answers', 'demo-question-1')
    const submissionRef = doc(adminDb, 'students', STUDENT_A, 'submissions', 'demo-activity-a__1')
    const batch = writeBatch(adminDb)
    batch.set(evaluation, {
      score: 8, totalPoints: 10, feedback: 'Avaliação fictícia.', answerCount: 1,
      revisionRequested: false, evaluatedAt: serverTimestamp(),
    })
    batch.set(answer, { awardedPoints: 8, feedback: 'Análise consistente.', evaluatedAt: serverTimestamp() })
    batch.update(submissionRef, { status: 'reviewed', reviewFeedback: null, reviewedAt: serverTimestamp(), updatedAt: serverTimestamp() })
    await assertSucceeds(batch.commit())

    await assertSucceeds(setDoc(evaluation, {
      score: 9, totalPoints: 10, feedback: 'Avaliação revisada.', answerCount: 1,
      revisionRequested: false, evaluatedAt: serverTimestamp(),
    }))
    await assertSucceeds(setDoc(answer, { awardedPoints: 9, feedback: 'Revisado.', evaluatedAt: serverTimestamp() }))

    const deleteBatch = writeBatch(adminDb)
    deleteBatch.delete(answer)
    deleteBatch.delete(evaluation)
    deleteBatch.update(submissionRef, { status: 'submitted', reviewFeedback: null, reviewedAt: null, updatedAt: serverTimestamp() })
    await assertSucceeds(deleteBatch.commit())
  })

  it('allows the admin to delete a graded submission with its evaluation', async () => {
    const adminDb = environment.authenticatedContext(ADMIN_UID).firestore()
    const evaluation = doc(adminDb, 'students', STUDENT_A, 'submissions', 'demo-activity-a__1', 'evaluation', 'final')
    const answer = doc(evaluation, 'answers', 'demo-question-1')
    const submissionRef = doc(adminDb, 'students', STUDENT_A, 'submissions', 'demo-activity-a__1')
    const batch = writeBatch(adminDb)
    batch.set(evaluation, {
      score: 8, totalPoints: 10, feedback: 'Avaliação fictícia.', answerCount: 1,
      revisionRequested: false, evaluatedAt: serverTimestamp(),
    })
    batch.set(answer, { awardedPoints: 8, feedback: 'Análise consistente.', evaluatedAt: serverTimestamp() })
    batch.update(submissionRef, { status: 'reviewed', reviewFeedback: null, reviewedAt: serverTimestamp(), updatedAt: serverTimestamp() })
    await assertSucceeds(batch.commit())

    const deleteBatch = writeBatch(adminDb)
    deleteBatch.delete(answer)
    deleteBatch.delete(evaluation)
    deleteBatch.delete(submissionRef)
    await assertSucceeds(deleteBatch.commit())
  })

  it('requires an evaluated revision request before linking a new immutable attempt', async () => {
    const adminDb = environment.authenticatedContext(ADMIN_UID).firestore()
    const studentDb = environment.authenticatedContext(STUDENT_A).firestore()
    const originalRef = doc(adminDb, 'students', STUDENT_A, 'submissions', 'demo-activity-a__1')
    const evaluationRef = doc(adminDb, 'students', STUDENT_A, 'submissions', 'demo-activity-a__1', 'evaluation', 'final')
    const answerRef = doc(evaluationRef, 'answers', 'demo-question-1')
    const batch = writeBatch(adminDb)
    batch.set(evaluationRef, {
      score: 5,
      totalPoints: 10,
      feedback: 'Explique a evidência antes de concluir.',
      answerCount: 1,
      revisionRequested: true,
      evaluatedAt: serverTimestamp(),
    })
    batch.set(answerRef, {
      awardedPoints: 5,
      feedback: 'A resposta precisa citar os campos do log.',
      evaluatedAt: serverTimestamp(),
    })
    batch.update(originalRef, {
      status: 'revision_requested',
      reviewFeedback: 'Explique a evidência antes de concluir.',
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    await assertSucceeds(batch.commit())

    await assertSucceeds(setDoc(doc(studentDb, 'students', STUDENT_A, 'submissions', 'demo-activity-a__2'), {
      studentId: STUDENT_A,
      activityId: 'demo-activity-a',
      versionId: 'v1',
      attemptNumber: '2',
      parentSubmissionId: 'demo-activity-a__1',
      status: 'draft',
      answers: { 'demo-question-1': 'Resposta fictícia.' },
      reviewFeedback: null,
      reviewedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      submittedAt: null,
    }))
    await assertFails(setDoc(doc(studentDb, 'students', STUDENT_A, 'submissions', 'demo-activity-a__3'), {
      studentId: STUDENT_A,
      activityId: 'demo-activity-a',
      versionId: 'v1',
      attemptNumber: '3',
      parentSubmissionId: null,
      status: 'draft',
      answers: {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      submittedAt: null,
    }))
    const preserved = await getDoc(originalRef)
    expect(preserved.data()?.answers).toEqual({ 'demo-question-1': 'Resposta fictícia.' })
    expect(preserved.data()?.status).toBe('revision_requested')
  })

  it('lets the admin create a trail item and assign it, the student submit a certificate and the admin review it', async () => {
    const adminDb = environment.authenticatedContext(ADMIN_UID).firestore()
    const studentDb = environment.authenticatedContext(STUDENT_A).firestore()
    const otherStudentDb = environment.authenticatedContext(STUDENT_B).firestore()

    await assertSucceeds(setDoc(doc(adminDb, 'trailItems', 'demo-trail-1'), {
      kind: 'course',
      title: 'Curso fictício de SOC',
      provider: 'Plataforma fictícia',
      url: 'https://exemplo.invalid/curso',
      moduleId: null,
      position: 1,
      createdAt: serverTimestamp(),
    }))
    await assertFails(setDoc(doc(studentDb, 'trailItems', 'demo-trail-2'), {
      kind: 'course',
      title: 'Curso criado pelo aluno',
      provider: null,
      url: null,
      moduleId: null,
      position: 2,
      createdAt: serverTimestamp(),
    }))

    const assignment = {
      trailItemId: 'demo-trail-1',
      studentId: STUDENT_A,
      kind: 'course',
      title: 'Curso fictício de SOC',
      provider: 'Plataforma fictícia',
      url: 'https://exemplo.invalid/curso',
      moduleId: null,
      status: 'pending',
      certificateUrl: null,
      certificateName: null,
      assignedAt: serverTimestamp(),
      submittedAt: null,
      reviewedAt: null,
      reviewedBy: null,
    }
    await assertSucceeds(setDoc(doc(adminDb, 'students', STUDENT_A, 'trail', 'demo-trail-1'), assignment))
    await assertFails(setDoc(doc(studentDb, 'students', STUDENT_A, 'trail', 'demo-trail-1'), assignment))
    await assertSucceeds(getDoc(doc(studentDb, 'students', STUDENT_A, 'trail', 'demo-trail-1')))
    await assertFails(getDoc(doc(otherStudentDb, 'students', STUDENT_A, 'trail', 'demo-trail-1')))

    await assertSucceeds(updateDoc(doc(studentDb, 'students', STUDENT_A, 'trail', 'demo-trail-1'), {
      status: 'submitted',
      certificateUrl: 'https://exemplo.invalid/certificado.pdf',
      certificateName: 'certificado.pdf',
      submittedAt: serverTimestamp(),
    }))
    await assertFails(updateDoc(doc(studentDb, 'students', STUDENT_A, 'trail', 'demo-trail-1'), {
      status: 'completed',
      reviewedAt: serverTimestamp(),
      reviewedBy: STUDENT_A,
    }))

    await assertSucceeds(updateDoc(doc(adminDb, 'students', STUDENT_A, 'trail', 'demo-trail-1'), {
      status: 'completed',
      reviewedAt: serverTimestamp(),
      reviewedBy: ADMIN_UID,
    }))
    await assertSucceeds(updateDoc(doc(adminDb, 'students', STUDENT_A, 'trail', 'demo-trail-1'), {
      status: 'pending',
      reviewedAt: serverTimestamp(),
      reviewedBy: ADMIN_UID,
    }))
    await assertSucceeds(deleteDoc(doc(adminDb, 'students', STUDENT_A, 'trail', 'demo-trail-1')))
    await assertFails(deleteDoc(doc(studentDb, 'students', STUDENT_A, 'trail', 'demo-trail-1')))
  })
})
