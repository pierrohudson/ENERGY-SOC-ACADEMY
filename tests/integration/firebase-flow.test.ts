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
  createUserWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth'
import {
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { signInWithEmailPassword } from '../../src/data/firebase/authRepository'
import { FirebaseAcademyRepository } from '../../src/data/firebase/firebaseAcademyRepository'
import { getFirebaseClient, uploadModuleResourceFile } from '../../src/data/firebase/firebaseClient'

const REAL_ADMIN_UID = 'TiWLittc21VFqIHYUp2Qjm7juwz2'
const PROJECT_ID = 'demo-energy-soc-academy'

describe('Firebase Auth + Firestore Emulator flow', () => {
  let environment: RulesTestEnvironment
  let admin: User | undefined
  let managedStudentUid = ''
  let repository: FirebaseAcademyRepository

  beforeAll(async () => {
    if (!env.FIRESTORE_EMULATOR_HOST || !env.FIREBASE_AUTH_EMULATOR_HOST) {
      throw new Error('Os testes de integração exigem Auth e Firestore Emulator.')
    }
    const { auth } = getFirebaseClient()
    const createdAdmin = (await createUserWithEmailAndPassword(
      auth,
      'demo-admin@example.test',
      'demo-admin-password-only-for-emulator',
    )).user
    admin = createdAdmin
    const createdStudent = (await createUserWithEmailAndPassword(
      auth,
      'demo-student@example.test',
      'demo-password-only-for-emulator',
    )).user
    managedStudentUid = createdStudent.uid
    const sourceRules = await readFile(resolve(cwd(), 'firestore.rules'), 'utf8')
    const sourceStorageRules = await readFile(resolve(cwd(), 'storage.rules'), 'utf8')
    environment = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: { rules: sourceRules.split(REAL_ADMIN_UID).join(createdAdmin.uid) },
      storage: { rules: sourceStorageRules.split(REAL_ADMIN_UID).join(createdAdmin.uid) },
    })
    repository = new FirebaseAcademyRepository(createdStudent.uid, 'student')

    await environment.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore()
      await Promise.all([
        setDoc(doc(db, 'profiles', createdAdmin.uid), {
          displayName: 'Instrutor Emulator',
          role: 'admin',
          active: true,
          createdAt: new Date('2025-01-01T00:00:00.000Z'),
          updatedAt: new Date('2025-01-01T00:00:00.000Z'),
        }),
        setDoc(doc(db, 'profiles', createdStudent.uid), {
          displayName: 'Aluno Emulator',
          role: 'student',
          active: true,
          createdAt: new Date('2025-01-01T00:00:00.000Z'),
          updatedAt: new Date('2025-01-01T00:00:00.000Z'),
        }),
        setDoc(doc(db, 'modules', 'demo-module-emulator'), {
          title: 'Investigação de eventos fictícios',
          description: 'Módulo isolado do Emulator.',
          position: 1,
          published: true,
          updatedAt: new Date('2025-01-01T00:00:00.000Z'),
        }),
        setDoc(doc(db, 'activities', 'demo-activity-emulator'), {
          moduleId: 'demo-module-emulator',
          title: 'Evento de treinamento fictício',
          description: 'Atividade exclusiva do Emulator.',
          published: true,
          currentVersion: 'v1',
          updatedAt: new Date('2025-01-01T00:00:00.000Z'),
        }),
        setDoc(doc(db, 'activities', 'demo-activity-emulator', 'versions', 'v1'), {
          moduleId: 'demo-module-emulator',
          title: 'Evento de treinamento fictício',
          description: 'Snapshot publicado no Emulator.',
          context: 'Contexto inventado para teste de integração.',
          published: true,
          version: 1,
          logs: [{
            id: 'demo-log-emulator',
            title: 'evento-ficticio.json',
            format: 'json',
            rawContent: '{"event":"blocked","source":"192.0.2.45"}',
          }],
          questionIds: ['demo-question-emulator'],
          questionPrompts: ['Qual ação foi registrada no evento?'],
          questionPoints: [10],
          createdAt: new Date('2025-01-01T00:00:00.000Z'),
        }),
        setDoc(doc(db, 'activities', 'demo-activity-emulator', 'answerKeys', 'v1'), {
          criteria: { 'demo-question-emulator': ['Identifica o bloqueio sem inferir comprometimento.'] },
          points: { 'demo-question-emulator': 10 },
          totalPoints: 10,
        }),
      ])
    })
  })

  afterAll(async () => {
    await signOut(getFirebaseClient().auth)
    await environment?.cleanup()
  })

  it('authenticates, isolates private criteria, submits a draft, reviews it, and starts a linked revision', async () => {
    await signOut(getFirebaseClient().auth)
    const session = await signInWithEmailPassword('demo-student@example.test', 'demo-password-only-for-emulator')
    expect(session.profile.role).toBe('student')
    expect(session.profile.active).toBe(true)

    let state = await repository.load()
    expect(state.modules.map((item) => item.id)).toEqual(['demo-module-emulator'])
    expect(state.activities).toHaveLength(1)
    expect(state.activities[0].questions[0].criteria).toEqual([])
    expect(JSON.stringify(state)).not.toContain('Identifica o bloqueio sem inferir comprometimento.')
    await assertFails(getDoc(doc(
      getFirebaseClient().firestore,
      'activities', 'demo-activity-emulator',
      'answerKeys', 'v1',
    )))

    state = await repository.createDraft('demo-activity-emulator', session.user.uid)
    const draft = state.submissions.find((item) => item.status === 'draft')
    expect(draft?.attempt).toBe(1)
    expect(draft?.parentSubmissionId).toBeNull()
    state = await repository.saveDraftAnswers(
      draft!.id,
      { 'demo-question-emulator': 'O evento registra que a conexão foi bloqueada.' },
      session.user.uid,
      true,
    )
    expect(state.submissions.find((item) => item.id === draft?.id)?.status).toBe('submitted')

    const adminDb = environment.authenticatedContext(admin!.uid).firestore()
    const studentDb = environment.authenticatedContext(session.user.uid).firestore()
    const submissionRef = doc(adminDb, 'students', session.user.uid, 'submissions', draft!.id)
    const evaluationRef = doc(submissionRef, 'evaluation', 'final')
    const batch = writeBatch(adminDb)
    batch.set(evaluationRef, {
      score: 9,
      totalPoints: 10,
      feedback: 'Boa leitura da evidência.',
      answerCount: 1,
      revisionRequested: true,
      evaluatedAt: serverTimestamp(),
    })
    batch.set(doc(evaluationRef, 'answers', 'demo-question-emulator'), {
      awardedPoints: 9,
      feedback: 'Citou a ação observada.',
      evaluatedAt: serverTimestamp(),
    })
    batch.update(submissionRef, {
      status: 'revision_requested',
      reviewFeedback: 'Inclua a limitação do evento na conclusão.',
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    await assertSucceeds(batch.commit())
    await assertSucceeds(getDoc(doc(
      studentDb,
      'students', session.user.uid,
      'submissions', draft!.id,
      'evaluation', 'final',
    )))

    state = await repository.load()
    const evaluation = state.evaluations.find((item) => item.submissionId === draft?.id)
    expect(evaluation?.score).toBe(9)
    expect(evaluation?.answers[0].feedback).toBe('Citou a ação observada.')
    state = await repository.startRevision(draft!.id, session.user.uid)
    const revision = state.submissions.find((item) => item.parentSubmissionId === draft?.id)
    expect(revision?.attempt).toBe(2)
    expect(revision?.answers['demo-question-emulator']).toBe('O evento registra que a conexão foi bloqueada.')
    expect(state.submissions.find((item) => item.id === draft?.id)?.answers).toEqual({
      'demo-question-emulator': 'O evento registra que a conexão foi bloqueada.',
    })
  })

  it('loads a new admin account with only its profile and avoids the denied submissions collection-group query', async () => {
    const administrator = admin
    if (!administrator) throw new Error('A conta admin do Emulator não foi criada.')

    await signOut(getFirebaseClient().auth)
    await environment.clearFirestore()
    await environment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'profiles', administrator.uid), {
        displayName: 'Admin fictício sem dados iniciais',
        role: 'admin',
        active: true,
        createdAt: new Date('2025-01-01T00:00:00.000Z'),
        updatedAt: new Date('2025-01-01T00:00:00.000Z'),
      })
    })

    const session = await signInWithEmailPassword(
      'demo-admin@example.test',
      'demo-admin-password-only-for-emulator',
    )
    expect(session.user.uid).toBe(administrator.uid)
    expect(session.profile.role).toBe('admin')

    await expect(
      getDocs(collectionGroup(getFirebaseClient().firestore, 'submissions')),
    ).rejects.toMatchObject({ code: 'permission-denied' })

    const state = await new FirebaseAcademyRepository(administrator.uid, 'admin').load()
    expect(state.modules).toEqual([])
    expect(state.activities).toEqual([])
    expect(state.submissions).toEqual([])
    expect(state.evaluations).toEqual([])
  })

  it('saves module resources and loads them for admin and student', async () => {
    const administrator = admin
    if (!administrator) throw new Error('A conta admin do Emulator não foi criada.')
    await signOut(getFirebaseClient().auth)
    await environment.clearFirestore()
    await environment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'profiles', administrator.uid), {
        displayName: 'Admin de teste',
        role: 'admin',
        active: true,
        createdAt: new Date('2025-01-01T00:00:00.000Z'),
        updatedAt: new Date('2025-01-01T00:00:00.000Z'),
      })
    })
    await signInWithEmailPassword('demo-admin@example.test', 'demo-admin-password-only-for-emulator')
    const adminRepository = new FirebaseAcademyRepository(administrator.uid, 'admin')
    const saved = await adminRepository.saveModule({
      id: 'module-resources-emulator',
      title: 'Módulo com recursos fictícios',
      description: 'Vídeo, arquivo e link de teste.',
      position: 0,
      published: true,
      resources: [
        { id: 'video-1', title: 'Aula fictícia', kind: 'video', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
        { id: 'file-1', title: 'Manual fictício', kind: 'file', url: 'https://example.test/manual.pdf', description: 'Leitura de teste.' },
        { id: 'link-1', title: 'Artigo fictício', kind: 'link', url: 'https://example.test/artigo' },
      ],
    })
    expect(saved.modules).toHaveLength(1)
    expect(saved.modules[0].resources).toEqual([
      { id: 'video-1', title: 'Aula fictícia', kind: 'video', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
      { id: 'file-1', title: 'Manual fictício', kind: 'file', url: 'https://example.test/manual.pdf', description: 'Leitura de teste.' },
      { id: 'link-1', title: 'Artigo fictício', kind: 'link', url: 'https://example.test/artigo' },
    ])
    const reloaded = await new FirebaseAcademyRepository(administrator.uid, 'admin').load()
    expect(reloaded.modules[0].resources).toHaveLength(3)
    await expect(adminRepository.saveModule({
      id: 'module-resources-bad',
      title: 'Módulo inválido',
      description: '',
      position: 1,
      published: true,
      resources: [{ id: 'r1', title: 'Recurso', kind: 'link', url: 'ftp://example.test/arquivo' }],
    })).rejects.toThrow()
  })

  it('uploads a module resource file to Storage and saves its download URL', async () => {
    const administrator = admin
    if (!administrator) throw new Error('A conta admin do Emulator não foi criada.')
    await signOut(getFirebaseClient().auth)
    await environment.clearFirestore()
    await environment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'profiles', administrator.uid), {
        displayName: 'Admin de teste',
        role: 'admin',
        active: true,
        createdAt: new Date('2025-01-01T00:00:00.000Z'),
        updatedAt: new Date('2025-01-01T00:00:00.000Z'),
      })
    })
    const { ref, uploadBytes } = await import('firebase/storage')
    const ctxStorage = environment.authenticatedContext(administrator.uid).storage()
    console.error('STORAGE_ENV_DEBUG', JSON.stringify({
      FIREBASE_STORAGE_EMULATOR_HOST: process.env.FIREBASE_STORAGE_EMULATOR_HOST,
      VITE_FIREBASE_STORAGE_EMULATOR_HOST: process.env.VITE_FIREBASE_STORAGE_EMULATOR_HOST,
      uid: administrator.uid,
    }))
    try {
      await uploadBytes(ref(ctxStorage, 'modules/module-upload-emulator/resources/direto.bin'), new Uint8Array([1, 2, 3]), { contentType: 'video/mp4' })
    } catch (error) {
      console.error('UPLOAD_DIRECT_DEBUG', JSON.stringify(error, Object.getOwnPropertyNames(error).concat(['serverResponse', 'customData']), 2))
      throw error
    }
    const url = await uploadModuleResourceFile('module-upload-emulator', new Blob(['conteudo ficticio'], { type: 'application/pdf' }), ctxStorage)
    expect(url).toContain('module-upload-emulator')
    const adminRepository = new FirebaseAcademyRepository(administrator.uid, 'admin')
    const saved = await adminRepository.saveModule({
      id: 'module-upload-emulator',
      title: 'Módulo com upload fictício',
      description: 'Arquivo enviado ao Storage.',
      position: 0,
      published: true,
      resources: [{ id: 'upload-1', title: 'Manual fictício', kind: 'file', url }],
    })
    expect(saved.modules[0].resources).toEqual([{ id: 'upload-1', title: 'Manual fictício', kind: 'file', url }])
  })

  it('creates and edits existing student profiles and saves theoretical activities without logs', async () => {
    const administrator = admin
    if (!administrator || !managedStudentUid) throw new Error('As contas do Emulator não foram criadas.')
    await signOut(getFirebaseClient().auth)
    await environment.clearFirestore()
    await environment.withSecurityRulesDisabled(async (context) => {
      await Promise.all([
        setDoc(doc(context.firestore(), 'profiles', administrator.uid), {
          displayName: 'Admin de teste',
          role: 'admin',
          active: true,
          createdAt: new Date('2025-01-01T00:00:00.000Z'),
          updatedAt: new Date('2025-01-01T00:00:00.000Z'),
        }),
        setDoc(doc(context.firestore(), 'modules', 'module-theory-emulator'), {
          title: 'Módulo teórico de teste',
          description: 'Conteúdo fictício para o Emulator.',
          position: 0,
          published: true,
          updatedAt: new Date('2025-01-01T00:00:00.000Z'),
        }),
      ])
    })
    await signInWithEmailPassword('demo-admin@example.test', 'demo-admin-password-only-for-emulator')
    const adminRepository = new FirebaseAcademyRepository(administrator.uid, 'admin')

    const profiles = await adminRepository.saveStudentProfile({
      id: managedStudentUid,
      displayName: 'Aluna de teste',
      active: false,
    })
    expect(profiles).toContainEqual({
      id: managedStudentUid,
      displayName: 'Aluna de teste',
      role: 'student',
      active: false,
    })
    await assertFails(getDocs(collection(
      environment.authenticatedContext(managedStudentUid).firestore(),
      'students', managedStudentUid, 'submissions',
    )))

    const updatedProfiles = await adminRepository.saveStudentProfile({
      id: managedStudentUid,
      displayName: 'Aluna atualizada',
      active: true,
    })
    expect(updatedProfiles).toContainEqual({
      id: managedStudentUid,
      displayName: 'Aluna atualizada',
      role: 'student',
      active: true,
    })

    const state = await adminRepository.saveActivity({
      moduleId: 'module-theory-emulator',
      title: 'Atividade teórica fictícia',
      description: 'Sem evidências anexas.',
      context: 'Interprete os conceitos do cenário de treinamento.',
      published: true,
      logs: [],
      questions: [
        { id: 'question-concept', prompt: 'Explique o conceito observado.', points: 6, criteria: [], type: 'open', options: [] },
        {
          id: 'question-action',
          prompt: 'Qual seria a próxima ação?',
          points: 4,
          criteria: ['Justifica a ação com o contexto.'],
          type: 'single_choice',
          options: ['Preservar evidências', 'Apagar os registros'],
        },
      ],
    }, administrator.uid)
    expect(state.activities).toHaveLength(1)
    expect(state.activities[0].logs).toEqual([])
    expect(state.activities[0].questions).toHaveLength(2)
    expect(state.activities[0].questions[0].criteria).toEqual([])
    expect(state.activities[0].questions[1].type).toBe('single_choice')
    expect(state.activities[0].questions[1].options).toEqual(['Preservar evidências', 'Apagar os registros'])
  })

  it('keeps submissions and evaluations isolated when two students answer the same activity', async () => {
    const administrator = admin
    if (!administrator) throw new Error('A conta admin do Emulator não foi criada.')
    await signOut(getFirebaseClient().auth)
    await environment.clearFirestore()
    await environment.withSecurityRulesDisabled(async (context) => {
      await Promise.all([
        setDoc(doc(context.firestore(), 'profiles', administrator.uid), {
          displayName: 'Admin de isolamento',
          role: 'admin',
          active: true,
          createdAt: new Date('2025-01-01T00:00:00.000Z'),
          updatedAt: new Date('2025-01-01T00:00:00.000Z'),
        }),
        setDoc(doc(context.firestore(), 'modules', 'module-isolation-emulator'), {
          title: 'Módulo de isolamento',
          description: 'Conteúdo fictício para o Emulator.',
          position: 0,
          published: true,
          updatedAt: new Date('2025-01-01T00:00:00.000Z'),
        }),
        setDoc(doc(context.firestore(), 'activities', 'activity-isolation-emulator'), {
          moduleId: 'module-isolation-emulator',
          title: 'Atividade de isolamento fictícia',
          description: 'Atividade exclusiva do Emulator.',
          published: true,
          currentVersion: 'v1',
          updatedAt: new Date('2025-01-01T00:00:00.000Z'),
        }),
        setDoc(doc(context.firestore(), 'activities', 'activity-isolation-emulator', 'versions', 'v1'), {
          moduleId: 'module-isolation-emulator',
          title: 'Atividade de isolamento fictícia',
          description: 'Snapshot publicado no Emulator.',
          context: 'Contexto inventado para teste de isolamento.',
          published: true,
          version: 1,
          logs: [],
          questionIds: ['question-isolation'],
          questionPrompts: ['Qual é a conclusão do cenário?'],
          questionPoints: [10],
          createdAt: new Date('2025-01-01T00:00:00.000Z'),
        }),
        setDoc(doc(context.firestore(), 'activities', 'activity-isolation-emulator', 'answerKeys', 'v1'), {
          criteria: { 'question-isolation': ['Justifica a conclusão com evidências.'] },
          points: { 'question-isolation': 10 },
          totalPoints: 10,
        }),
      ])
    })

    const firstStudent = (await createUserWithEmailAndPassword(
      getFirebaseClient().auth,
      'demo-student-a@example.test',
      'demo-password-only-for-emulator',
    )).user
    await signOut(getFirebaseClient().auth)
    const secondStudent = (await createUserWithEmailAndPassword(
      getFirebaseClient().auth,
      'demo-student-b@example.test',
      'demo-password-only-for-emulator',
    )).user
    await signOut(getFirebaseClient().auth)
    await environment.withSecurityRulesDisabled(async (context) => {
      await Promise.all([
        setDoc(doc(context.firestore(), 'profiles', firstStudent.uid), {
          displayName: 'Aluno A de isolamento',
          role: 'student',
          active: true,
          createdAt: new Date('2025-01-01T00:00:00.000Z'),
          updatedAt: new Date('2025-01-01T00:00:00.000Z'),
        }),
        setDoc(doc(context.firestore(), 'profiles', secondStudent.uid), {
          displayName: 'Aluno B de isolamento',
          role: 'student',
          active: true,
          createdAt: new Date('2025-01-01T00:00:00.000Z'),
          updatedAt: new Date('2025-01-01T00:00:00.000Z'),
        }),
      ])
    })

    const submitAs = async (uid: string, email: string, answer: string) => {
      await signInWithEmailPassword(email, 'demo-password-only-for-emulator')
      const studentRepository = new FirebaseAcademyRepository(uid, 'student')
      const state = await studentRepository.createDraft('activity-isolation-emulator', uid)
      const draft = state.submissions.find((item) => item.studentId === uid && item.status === 'draft')
      if (!draft) throw new Error('O rascunho do aluno não foi criado.')
      return studentRepository.saveDraftAnswers(draft.id, { 'question-isolation': answer }, uid, true)
    }

    const firstState = await submitAs(firstStudent.uid, 'demo-student-a@example.test', 'Resposta do aluno A.')
    const firstSubmission = firstState.submissions.find((item) => item.studentId === firstStudent.uid)
    expect(firstSubmission?.status).toBe('submitted')
    expect(firstSubmission?.answers['question-isolation']).toBe('Resposta do aluno A.')

    const secondState = await submitAs(secondStudent.uid, 'demo-student-b@example.test', 'Resposta do aluno B.')
    const secondSubmission = secondState.submissions.find((item) => item.studentId === secondStudent.uid)
    expect(secondSubmission?.status).toBe('submitted')
    expect(secondSubmission?.answers['question-isolation']).toBe('Resposta do aluno B.')
    expect(secondSubmission?.id).not.toBe(firstSubmission?.id)

    await signInWithEmailPassword('demo-admin@example.test', 'demo-admin-password-only-for-emulator')
    const adminRepository = new FirebaseAcademyRepository(administrator.uid, 'admin')
    const loaded = await adminRepository.load()
    const loadedFirst = loaded.submissions.find((item) => item.studentId === firstStudent.uid)
    const loadedSecond = loaded.submissions.find((item) => item.studentId === secondStudent.uid)
    expect(loadedFirst?.answers['question-isolation']).toBe('Resposta do aluno A.')
    expect(loadedSecond?.answers['question-isolation']).toBe('Resposta do aluno B.')
    expect(loaded.evaluations).toEqual([])

    const evaluated = await adminRepository.evaluateSubmission(
      loadedFirst!.id,
      administrator.uid,
      [{ questionId: 'question-isolation', awardedPoints: 9, feedback: 'Comentário do aluno A.' }],
      'Feedback do aluno A.',
    )
    const firstEvaluation = evaluated.evaluations.find((item) => item.submissionId === loadedFirst!.id)
    expect(firstEvaluation?.score).toBe(9)
    expect(firstEvaluation?.answers[0].feedback).toBe('Comentário do aluno A.')
    expect(evaluated.evaluations.some((item) => item.submissionId === loadedSecond!.id)).toBe(false)
    expect(evaluated.submissions.find((item) => item.id === loadedSecond!.id)?.status).toBe('submitted')
    expect(evaluated.submissions.find((item) => item.id === loadedSecond!.id)?.answers['question-isolation'])
      .toBe('Resposta do aluno B.')
  })

  it('keeps legacy submission ids unique per student when correcting the second student', async () => {
    const administrator = admin
    if (!administrator) throw new Error('A conta admin do Emulator não foi criada.')
    await signOut(getFirebaseClient().auth)
    await environment.clearFirestore()
    await environment.withSecurityRulesDisabled(async (context) => {
      await Promise.all([
        setDoc(doc(context.firestore(), 'profiles', administrator.uid), {
          displayName: 'Admin de IDs legados',
          role: 'admin',
          active: true,
          createdAt: new Date('2025-01-01T00:00:00.000Z'),
          updatedAt: new Date('2025-01-01T00:00:00.000Z'),
        }),
        setDoc(doc(context.firestore(), 'modules', 'module-legacy-emulator'), {
          title: 'Módulo de IDs legados',
          description: 'Conteúdo fictício para o Emulator.',
          position: 0,
          published: true,
          updatedAt: new Date('2025-01-01T00:00:00.000Z'),
        }),
        setDoc(doc(context.firestore(), 'activities', 'activity-legacy-emulator'), {
          moduleId: 'module-legacy-emulator',
          title: 'Atividade de IDs legados fictícia',
          description: 'Atividade exclusiva do Emulator.',
          published: true,
          currentVersion: 'v1',
          updatedAt: new Date('2025-01-01T00:00:00.000Z'),
        }),
        setDoc(doc(context.firestore(), 'activities', 'activity-legacy-emulator', 'versions', 'v1'), {
          moduleId: 'module-legacy-emulator',
          title: 'Atividade de IDs legados fictícia',
          description: 'Snapshot publicado no Emulator.',
          context: 'Contexto inventado para teste de IDs legados.',
          published: true,
          version: 1,
          logs: [],
          questionIds: ['question-legacy'],
          questionPrompts: ['Qual é a conclusão do cenário?'],
          questionPoints: [10],
          createdAt: new Date('2025-01-01T00:00:00.000Z'),
        }),
        setDoc(doc(context.firestore(), 'activities', 'activity-legacy-emulator', 'answerKeys', 'v1'), {
          criteria: { 'question-legacy': ['Justifica a conclusão com evidências.'] },
          points: { 'question-legacy': 10 },
          totalPoints: 10,
        }),
      ])
    })

    const firstStudent = (await createUserWithEmailAndPassword(
      getFirebaseClient().auth,
      'demo-legacy-a@example.test',
      'demo-password-only-for-emulator',
    )).user
    await signOut(getFirebaseClient().auth)
    const secondStudent = (await createUserWithEmailAndPassword(
      getFirebaseClient().auth,
      'demo-legacy-b@example.test',
      'demo-password-only-for-emulator',
    )).user
    await signOut(getFirebaseClient().auth)

    const legacySubmissionId = 'activity-legacy-emulator__1'
    await environment.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore()
      await Promise.all([
        setDoc(doc(db, 'profiles', firstStudent.uid), {
          displayName: 'Aluno legado A',
          role: 'student',
          active: true,
          createdAt: new Date('2025-01-01T00:00:00.000Z'),
          updatedAt: new Date('2025-01-01T00:00:00.000Z'),
        }),
        setDoc(doc(db, 'profiles', secondStudent.uid), {
          displayName: 'Aluno legado B',
          role: 'student',
          active: true,
          createdAt: new Date('2025-01-01T00:00:00.000Z'),
          updatedAt: new Date('2025-01-01T00:00:00.000Z'),
        }),
        setDoc(doc(db, 'students', firstStudent.uid, 'submissions', legacySubmissionId), {
          activityId: 'activity-legacy-emulator',
          versionId: 'v1',
          studentId: firstStudent.uid,
          attemptNumber: '1',
          parentSubmissionId: null,
          status: 'submitted',
          answers: { 'question-legacy': 'Resposta do aluno legado A.' },
          reviewFeedback: null,
          createdAt: new Date('2025-01-01T00:00:00.000Z'),
          submittedAt: new Date('2025-01-01T00:00:00.000Z'),
          reviewedAt: null,
          updatedAt: new Date('2025-01-01T00:00:00.000Z'),
        }),
        setDoc(doc(db, 'students', secondStudent.uid, 'submissions', legacySubmissionId), {
          activityId: 'activity-legacy-emulator',
          versionId: 'v1',
          studentId: secondStudent.uid,
          attemptNumber: '1',
          parentSubmissionId: null,
          status: 'submitted',
          answers: { 'question-legacy': 'Resposta do aluno legado B.' },
          reviewFeedback: null,
          createdAt: new Date('2025-01-01T00:00:00.000Z'),
          submittedAt: new Date('2025-01-01T00:00:00.000Z'),
          reviewedAt: null,
          updatedAt: new Date('2025-01-01T00:00:00.000Z'),
        }),
      ])
    })

    await signInWithEmailPassword('demo-admin@example.test', 'demo-admin-password-only-for-emulator')
    const adminRepository = new FirebaseAcademyRepository(administrator.uid, 'admin')
    const loaded = await adminRepository.load()
    expect(loaded.submissions).toHaveLength(2)
    expect(loaded.submissions.filter((item) => item.id === legacySubmissionId)).toHaveLength(2)
    expect(loaded.submissions.find((item) => item.studentId === firstStudent.uid)?.answers['question-legacy'])
      .toBe('Resposta do aluno legado A.')
    expect(loaded.submissions.find((item) => item.studentId === secondStudent.uid)?.answers['question-legacy'])
      .toBe('Resposta do aluno legado B.')

    const evaluated = await adminRepository.evaluateSubmission(
      legacySubmissionId,
      administrator.uid,
      [{ questionId: 'question-legacy', awardedPoints: 8, feedback: 'Comentário do aluno legado B.' }],
      'Feedback do aluno legado B.',
      secondStudent.uid,
    )
    const secondSubmission = evaluated.submissions.find((item) => item.studentId === secondStudent.uid)
    const firstSubmission = evaluated.submissions.find((item) => item.studentId === firstStudent.uid)
    expect(secondSubmission?.status).toBe('reviewed')
    expect(secondSubmission?.answers['question-legacy']).toBe('Resposta do aluno legado B.')
    expect(firstSubmission?.status).toBe('submitted')
    expect(firstSubmission?.answers['question-legacy']).toBe('Resposta do aluno legado A.')
    expect(evaluated.evaluations).toHaveLength(1)
    expect(evaluated.evaluations[0].studentId).toBe(secondStudent.uid)
    expect(evaluated.evaluations[0].score).toBe(8)
    expect(await adminRepository.getEvaluation(legacySubmissionId, firstStudent.uid)).toBeNull()
    expect((await adminRepository.getEvaluation(legacySubmissionId, secondStudent.uid))?.score).toBe(8)
  })
})
