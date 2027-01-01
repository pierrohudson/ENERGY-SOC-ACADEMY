import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type DocumentSnapshot,
  Timestamp,
} from 'firebase/firestore'
import type {
  AcademyState,
  Activity,
  ActivityInput,
  ActivityQuestion,
  ActivitySnapshot,
  AnswerEvaluation,
  Evaluation,
  LearningModule,
  Profile,
  Submission,
  TrailAssignment,
  TrailItem,
  TrailItemInput,
} from '../../types/domain'
import type { AcademyOperations, AcademyRepository } from '../repositories/academyRepository'
import type { FirestoreAnswerKeyDocument } from './firestoreModel'
import { getFirebaseClient } from './firebaseClient'
import { submissionDocumentId } from './firestoreModel'
import { validateModuleResources } from '../../lib/moduleResources'
import type { ModuleResource } from '../../types/domain'

type FirebaseRole = 'admin' | 'student'

interface LoadedActivityData {
  activity: Activity
  snapshot: ActivitySnapshot
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`O documento ${label} possui formato inválido.`)
  }
  return value as Record<string, unknown>
}

function stringField(data: Record<string, unknown>, key: string, label: string): string {
  const value = data[key]
  if (typeof value !== 'string') throw new Error(`O campo ${label}.${key} deve ser texto.`)
  return value
}

function numberField(data: Record<string, unknown>, key: string, label: string): number {
  const value = data[key]
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`O campo ${label}.${key} deve ser numérico.`)
  }
  return value
}

function booleanField(data: Record<string, unknown>, key: string, label: string): boolean {
  const value = data[key]
  if (typeof value !== 'boolean') throw new Error(`O campo ${label}.${key} deve ser booleano.`)
  return value
}

function timestampField(data: Record<string, unknown>, key: string, label: string): string {
  const value = data[key]
  if (!(value instanceof Timestamp)) throw new Error(`O campo ${label}.${key} deve ser timestamp.`)
  return value.toDate().toISOString()
}

function optionalTimestamp(data: Record<string, unknown>, key: string, label: string): string | null {
  const value = data[key]
  if (value === null || value === undefined) return null
  if (!(value instanceof Timestamp)) throw new Error(`O campo ${label}.${key} deve ser timestamp ou nulo.`)
  return value.toDate().toISOString()
}

function stringList(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new Error(`O campo ${label} deve ser uma lista de textos.`)
  }
  return value
}

function numberList(value: unknown, label: string): number[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'number' || !Number.isFinite(item))) {
    throw new Error(`O campo ${label} deve ser uma lista de números.`)
  }
  return value
}

function stringMap(value: unknown, label: string): Record<string, string> {
  const input = record(value, label)
  const output: Record<string, string> = {}
  for (const [key, item] of Object.entries(input)) {
    if (typeof item !== 'string') throw new Error(`O campo ${label}.${key} deve ser texto.`)
    output[key] = item
  }
  return output
}

function criteriaMap(value: unknown): Record<string, string[]> {
  const input = record(value, 'answerKeys.criteria')
  const output: Record<string, string[]> = {}
  for (const [key, item] of Object.entries(input)) output[key] = stringList(item, `answerKeys.criteria.${key}`)
  return output
}

function pointsMap(value: unknown): Record<string, number> {
  const input = record(value, 'answerKeys.points')
  const output: Record<string, number> = {}
  for (const [key, item] of Object.entries(input)) {
    if (typeof item !== 'number' || !Number.isFinite(item)) {
      throw new Error(`A pontuação privada da pergunta ${key} é inválida.`)
    }
    output[key] = item
  }
  return output
}

function mapModule(id: string, value: unknown): LearningModule {
  const data = record(value, `modules/${id}`)
  return {
    id,
    title: stringField(data, 'title', `modules/${id}`),
    description: stringField(data, 'description', `modules/${id}`),
    position: numberField(data, 'position', `modules/${id}`),
    published: booleanField(data, 'published', `modules/${id}`),
    archived: data.archived === true,
    deletedAt: data.deletedAt instanceof Timestamp ? data.deletedAt.toDate().toISOString() : null,
    resources: mapModuleResources(data.resources),
  }
}

function mapModuleResources(value: unknown): ModuleResource[] {
  if (!Array.isArray(value)) return []
  const resources: ModuleResource[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const record = item as Record<string, unknown>
    const id = typeof record.id === 'string' ? record.id : ''
    const title = typeof record.title === 'string' ? record.title : ''
    const url = typeof record.url === 'string' ? record.url : ''
    const kind = record.kind
    if (!id || !title || !url || (kind !== 'video' && kind !== 'file' && kind !== 'link')) continue
    const description = typeof record.description === 'string' && record.description.trim()
      ? record.description.trim()
      : undefined
    resources.push({ id, title, kind, url, ...(description ? { description } : {}) })
  }
  return resources
}

function optionalString(data: Record<string, unknown>, key: string, label: string): string | null {
  const value = data[key]
  if (value === null || value === undefined) return null
  if (typeof value !== 'string') throw new Error(`O campo ${label}.${key} deve ser texto ou nulo.`)
  return value
}

function mapTrailItem(id: string, value: unknown): TrailItem {
  const data = record(value, `trailItems/${id}`)
  const kind = data.kind
  if (kind !== 'course' && kind !== 'module') throw new Error(`O item da trilha ${id} possui tipo inválido.`)
  return {
    id,
    kind,
    title: stringField(data, 'title', `trailItems/${id}`),
    provider: optionalString(data, 'provider', `trailItems/${id}`),
    url: optionalString(data, 'url', `trailItems/${id}`),
    moduleId: optionalString(data, 'moduleId', `trailItems/${id}`),
    position: numberField(data, 'position', `trailItems/${id}`),
    createdAt: timestampField(data, 'createdAt', `trailItems/${id}`),
  }
}

function mapTrailAssignment(id: string, value: unknown): TrailAssignment {
  const data = record(value, `trail/${id}`)
  const kind = data.kind
  if (kind !== 'course' && kind !== 'module') throw new Error(`A atribuição ${id} possui tipo inválido.`)
  const status = data.status
  if (status !== 'pending' && status !== 'submitted' && status !== 'completed') {
    throw new Error(`A atribuição ${id} possui status inválido.`)
  }
  return {
    id,
    trailItemId: stringField(data, 'trailItemId', `trail/${id}`),
    studentId: stringField(data, 'studentId', `trail/${id}`),
    kind,
    title: stringField(data, 'title', `trail/${id}`),
    provider: optionalString(data, 'provider', `trail/${id}`),
    url: optionalString(data, 'url', `trail/${id}`),
    moduleId: optionalString(data, 'moduleId', `trail/${id}`),
    status,
    certificateUrl: optionalString(data, 'certificateUrl', `trail/${id}`),
    certificateName: optionalString(data, 'certificateName', `trail/${id}`),
    assignedAt: timestampField(data, 'assignedAt', `trail/${id}`),
    submittedAt: optionalTimestamp(data, 'submittedAt', `trail/${id}`),
    reviewedAt: optionalTimestamp(data, 'reviewedAt', `trail/${id}`),
    reviewedBy: optionalString(data, 'reviewedBy', `trail/${id}`),
  }
}

function uniqueStudentIds(studentIds: string[]): string[] {
  return [...new Set(studentIds.map((id) => id.trim()).filter(Boolean))]
}

function trailAssignmentDocument(item: TrailItem, studentId: string): Record<string, unknown> {
  return {
    trailItemId: item.id,
    studentId,
    kind: item.kind,
    title: item.title,
    provider: item.provider,
    url: item.url,
    moduleId: item.moduleId,
    status: 'pending',
    certificateUrl: null,
    certificateName: null,
    assignedAt: serverTimestamp(),
    submittedAt: null,
    reviewedAt: null,
    reviewedBy: null,
  }
}

function mapVersion(
  activityId: string,
  versionId: string,
  value: unknown,
  answerKey: FirestoreAnswerKeyDocument | null,
): ActivitySnapshot & { published: boolean } {
  const data = record(value, `activities/${activityId}/versions/${versionId}`)
  const label = `activities/${activityId}/versions/${versionId}`
  const questionIds = stringList(data.questionIds, `${label}.questionIds`)
  const prompts = stringList(data.questionPrompts, `${label}.questionPrompts`)
  const points = numberList(data.questionPoints, `${label}.questionPoints`)
  const questionTypes = data.questionTypes === undefined
    ? questionIds.map(() => 'open')
    : stringList(data.questionTypes, `${label}.questionTypes`)
  const questionOptions = data.questionOptions === undefined
    ? questionIds.map(() => [])
    : (() => {
      if (typeof data.questionOptions !== 'object' || data.questionOptions === null || Array.isArray(data.questionOptions)) {
        throw new Error(`O campo ${label}.questionOptions deve ser um mapa por ID de pergunta.`)
      }
      const optionsById = data.questionOptions as Record<string, unknown>
      return questionIds.map((id) => stringList(optionsById[id] ?? [], `${label}.questionOptions.${id}`))
    })()
  if (
    questionIds.length !== prompts.length
    || prompts.length !== points.length
    || questionIds.length !== questionTypes.length
    || questionIds.length !== questionOptions.length
  ) {
    throw new Error(`A versão ${label} possui perguntas inconsistentes.`)
  }
  if (questionTypes.some((type) => type !== 'open' && type !== 'single_choice')) {
    throw new Error(`A versão ${label} possui um tipo de pergunta inválido.`)
  }
  if (questionIds.length !== prompts.length || prompts.length !== points.length) {
    throw new Error(`A versão ${label} possui perguntas inconsistentes.`)
  }
  if (!Array.isArray(data.logs)) throw new Error(`O campo ${label}.logs deve ser uma lista.`)
  const logs = data.logs.map((item, index) => {
    const log = record(item, `${label}.logs[${index}]`)
    const format = stringField(log, 'format', `${label}.logs[${index}]`)
    if (format !== 'json' && format !== 'text') throw new Error(`Formato de log inválido em ${label}.`)
    return {
      id: stringField(log, 'id', `${label}.logs[${index}]`),
      title: stringField(log, 'title', `${label}.logs[${index}]`),
      format,
      rawContent: stringField(log, 'rawContent', `${label}.logs[${index}]`),
    } as Activity['logs'][number]
  })
  const questions: ActivityQuestion[] = questionIds.map((id, index) => ({
    id,
    prompt: prompts[index],
    points: points[index],
    criteria: answerKey?.criteria[id] ?? [],
    type: questionTypes[index] as ActivityQuestion['type'],
    options: questionOptions[index],
  }))
  return {
    version: numberField(data, 'version', label),
    moduleId: stringField(data, 'moduleId', label),
    title: stringField(data, 'title', label),
    description: stringField(data, 'description', label),
    context: stringField(data, 'context', label),
    logs,
    questions,
    published: booleanField(data, 'published', label),
  }
}

function mapSubmission(
  snapshot: DocumentSnapshot<DocumentData>,
  data: LoadedActivityData,
): Submission {
  const value = record(snapshot.data(), `submissions/${snapshot.id}`)
  const label = `submissions/${snapshot.id}`
  const attempt = Number(stringField(value, 'attemptNumber', label))
  const status = stringField(value, 'status', label)
  if (!Number.isSafeInteger(attempt) || attempt < 1 || attempt > 999999) {
    throw new Error(`O número da tentativa em ${label} é inválido.`)
  }
  if (!['draft', 'submitted', 'reviewed', 'revision_requested'].includes(status)) {
    throw new Error(`O estado da tentativa em ${label} é inválido.`)
  }
  const parentSubmissionId = value.parentSubmissionId
  if (parentSubmissionId !== null && typeof parentSubmissionId !== 'string') {
    throw new Error(`A tentativa ${label} possui vínculo de revisão inválido.`)
  }
  return {
    id: snapshot.id,
    activityId: stringField(value, 'activityId', label),
    studentId: stringField(value, 'studentId', label),
    attempt,
    parentSubmissionId,
    status: status as Submission['status'],
    snapshot: data.snapshot,
    answers: stringMap(value.answers, `${label}.answers`),
    reviewFeedback: typeof value.reviewFeedback === 'string' ? value.reviewFeedback : null,
    createdAt: timestampField(value, 'createdAt', label),
    submittedAt: optionalTimestamp(value, 'submittedAt', label),
    reviewedAt: optionalTimestamp(value, 'reviewedAt', label),
  }
}

function mapAnswerKey(value: unknown): FirestoreAnswerKeyDocument {
  const data = record(value, 'answerKeys')
  return {
    criteria: criteriaMap(data.criteria),
    points: pointsMap(data.points),
    totalPoints: numberField(data, 'totalPoints', 'answerKeys'),
  }
}

function requireAnswers(
  submission: Submission,
  answers: AnswerEvaluation[],
): { totalPoints: number; score: number } {
  const questions = submission.snapshot.questions
  if (
    answers.length !== questions.length
    || new Set(answers.map((answer) => answer.questionId)).size !== questions.length
    || answers.some((answer) => !questions.some((question) => question.id === answer.questionId))
  ) {
    throw new Error('Informe exatamente uma avaliação para cada pergunta da tentativa.')
  }
  for (const question of questions) {
    const answer = answers.find((item) => item.questionId === question.id)
    if (
      !answer
      || !Number.isFinite(answer.awardedPoints)
      || answer.awardedPoints < 0
      || answer.awardedPoints > question.points
    ) {
      throw new Error(`A pontuação de "${question.prompt}" deve ficar entre 0 e ${question.points}.`)
    }
  }
  const totalPoints = questions.reduce((sum, question) => sum + question.points, 0)
  const awardedPoints = answers.reduce((sum, answer) => sum + answer.awardedPoints, 0)
  return { totalPoints, score: Math.round((awardedPoints / totalPoints) * 100) / 10 }
}

export class FirebaseAcademyRepository implements AcademyRepository, AcademyOperations {
  constructor(
    private readonly uid: string,
    private readonly role: FirebaseRole,
  ) {}

  async load(): Promise<AcademyState> {
    const { firestore } = getFirebaseClient()
    const modulesQuery = this.role === 'admin'
      ? collection(firestore, 'modules')
      : query(collection(firestore, 'modules'), where('published', '==', true))
    const activitiesQuery = this.role === 'admin'
      ? collection(firestore, 'activities')
      : query(collection(firestore, 'activities'), where('published', '==', true))
    const [moduleSnapshots, activitySnapshots] = await Promise.all([
      getDocs(modulesQuery),
      getDocs(activitiesQuery),
    ])
    const allModules = moduleSnapshots.docs.map((item) => mapModule(item.id, item.data()))
    const modules = this.role === 'admin' ? allModules.filter((module) => module.deletedAt == null) : allModules.filter((module) => !module.archived && module.deletedAt == null)
    const visibleModuleIds = new Set(modules.map((module) => module.id))
    const accessibleActivitySnapshots = activitySnapshots.docs.filter((item) => {
      const raw = record(item.data(), `activities/${item.id}`)
      const moduleId = stringField(raw, 'moduleId', `activities/${item.id}`)
      return raw.deletedAt == null && (this.role === 'admin' || (raw.archived !== true && visibleModuleIds.has(moduleId)))
    })
    const activityData = new Map<string, LoadedActivityData>()
    const activities = await Promise.all(accessibleActivitySnapshots.map(async (item) => {
      const metadata = record(item.data(), `activities/${item.id}`)
      const versionId = stringField(metadata, 'currentVersion', `activities/${item.id}`)
      const versionRef = doc(firestore, 'activities', item.id, 'versions', versionId)
      const [versionSnapshot, keySnapshot] = await Promise.all([
        getDoc(versionRef),
        this.role === 'admin'
          ? getDoc(doc(firestore, 'activities', item.id, 'answerKeys', versionId))
          : Promise.resolve(null),
      ])
      if (!versionSnapshot.exists()) throw new Error(`A versão atual da atividade ${item.id} não existe.`)
      const key = keySnapshot?.exists() ? mapAnswerKey(keySnapshot.data()) : null
      const parsed = mapVersion(item.id, versionId, versionSnapshot.data(), key)
      const activity: Activity = {
        ...parsed,
        id: item.id,
        published: booleanField(metadata, 'published', `activities/${item.id}`),
        archived: metadata.archived === true,
        deletedAt: metadata.deletedAt instanceof Timestamp ? metadata.deletedAt.toDate().toISOString() : null,
        updatedAt: timestampField(metadata, 'updatedAt', `activities/${item.id}`),
      }
      const snapshot: ActivitySnapshot = {
        version: parsed.version,
        moduleId: parsed.moduleId,
        title: parsed.title,
        description: parsed.description,
        context: parsed.context,
        logs: parsed.logs,
        questions: parsed.questions,
      }
      activityData.set(`${item.id}/${versionId}`, { activity, snapshot })
      return activity
    }))
    const visibleActivities = this.role === 'admin'
      ? activities
      : activities.filter((activity) => visibleModuleIds.has(activity.moduleId))

    const submissionSnapshots = this.role === 'admin'
      ? await Promise.all(
        (await getDocs(query(collection(firestore, 'profiles'), where('role', '==', 'student')))).docs.map(
          (profile) => getDocs(collection(firestore, 'students', profile.id, 'submissions')),
        ),
      )
      : [await getDocs(collection(firestore, 'students', this.uid, 'submissions'))]
    const submissionDocuments = submissionSnapshots.flatMap((snapshot) => snapshot.docs)
    const submissions = await Promise.all(submissionDocuments.map(async (item) => {
      const raw = record(item.data(), `submissions/${item.id}`)
      const activityId = stringField(raw, 'activityId', `submissions/${item.id}`)
      const versionId = stringField(raw, 'versionId', `submissions/${item.id}`)
      let loaded = activityData.get(`${activityId}/${versionId}`)
      if (!loaded) {
        if (this.role === 'student') {
          await this.ensureActivityVersionAccess(activityId, versionId, item.id)
        }
        const [versionSnapshot, keySnapshot] = await Promise.all([
          getDoc(doc(firestore, 'activities', activityId, 'versions', versionId)),
          this.role === 'admin'
            ? getDoc(doc(firestore, 'activities', activityId, 'answerKeys', versionId))
            : Promise.resolve(null),
        ])
        if (!versionSnapshot.exists()) {
          throw new Error(`O snapshot ${activityId}/${versionId} desta tentativa não está disponível para sua conta.`)
        }
        const key = keySnapshot?.exists() ? mapAnswerKey(keySnapshot.data()) : null
        const parsed = mapVersion(activityId, versionId, versionSnapshot.data(), key)
        const activity: Activity = {
          ...parsed,
          id: activityId,
          published: parsed.published,
          updatedAt: timestampField(versionSnapshot.data() as Record<string, unknown>, 'createdAt', `versions/${versionId}`),
        }
        const snapshot: ActivitySnapshot = {
          version: parsed.version,
          moduleId: parsed.moduleId,
          title: parsed.title,
          description: parsed.description,
          context: parsed.context,
          logs: parsed.logs,
          questions: parsed.questions,
        }
        loaded = { activity, snapshot }
      }
      return mapSubmission(item, loaded)
    }))

    const evaluations = await Promise.all(submissions.map(async (submission) => {
      const evaluationRef = doc(
        firestore,
        'students', submission.studentId,
        'submissions', submission.id,
        'evaluation', 'final',
      )
      const evaluationSnapshot = await getDoc(evaluationRef)
      if (!evaluationSnapshot.exists()) return null
      const value = record(evaluationSnapshot.data(), `evaluation/${submission.id}`)
      const answerSnapshots = await getDocs(collection(evaluationRef, 'answers'))
      const answers: AnswerEvaluation[] = answerSnapshots.docs.map((answerSnapshot) => {
        const answer = record(answerSnapshot.data(), `evaluation/${submission.id}/answers/${answerSnapshot.id}`)
        return {
          questionId: answerSnapshot.id,
          awardedPoints: numberField(answer, 'awardedPoints', answerSnapshot.id),
          feedback: stringField(answer, 'feedback', answerSnapshot.id),
        }
      })
      const evaluation: Evaluation = {
        id: 'final',
        submissionId: submission.id,
        studentId: submission.studentId,
        score: numberField(value, 'score', `evaluation/${submission.id}`),
        totalPoints: numberField(value, 'totalPoints', `evaluation/${submission.id}`),
        feedback: stringField(value, 'feedback', `evaluation/${submission.id}`),
        answers,
        evaluatedAt: timestampField(value, 'evaluatedAt', `evaluation/${submission.id}`),
      }
      return evaluation
    }))

    const profiles: Profile[] = this.role === 'admin'
      ? (await getDocs(collection(firestore, 'profiles'))).docs.map((snapshot) => {
        const value = record(snapshot.data(), `profiles/${snapshot.id}`)
        const role = stringField(value, 'role', `profiles/${snapshot.id}`)
        if (role !== 'admin' && role !== 'student') throw new Error(`O perfil ${snapshot.id} possui role inválido.`)
        return {
          id: snapshot.id,
          displayName: stringField(value, 'displayName', `profiles/${snapshot.id}`),
          role: role === 'admin' ? 'instructor' : 'student',
          active: booleanField(value, 'active', `profiles/${snapshot.id}`),
        } as Profile
      })
      : []
    const trailItems = this.role === 'admin'
      ? (await getDocs(collection(firestore, 'trailItems'))).docs.map((item) => mapTrailItem(item.id, item.data()))
      : []
    const trailAssignmentSnapshots = this.role === 'admin'
      ? await Promise.all(
        (await getDocs(query(collection(firestore, 'profiles'), where('role', '==', 'student')))).docs.map(
          (profile) => getDocs(collection(firestore, 'students', profile.id, 'trail')),
        ),
      )
      : [await getDocs(collection(firestore, 'students', this.uid, 'trail'))]
    const trailAssignments = trailAssignmentSnapshots
      .flatMap((snapshot) => snapshot.docs)
      .map((item) => mapTrailAssignment(item.id, item.data()))
      .sort((left, right) => left.assignedAt.localeCompare(right.assignedAt))
    return {
      schemaVersion: 1,
      modules,
      activities: visibleActivities,
      profiles,
      submissions,
      evaluations: evaluations.filter((item): item is Evaluation => item !== null),
      trailItems,
      trailAssignments,
      events: [],
    }
  }

  async listModules(): Promise<LearningModule[]> {
    return (await this.load()).modules
  }

  async listActivities(moduleId?: string): Promise<Activity[]> {
    const activities = (await this.load()).activities
    return moduleId ? activities.filter((activity) => activity.moduleId === moduleId) : activities
  }

  async getProfile(profileId: string): Promise<Profile | null> {
    const { firestore } = getFirebaseClient()
    const snapshot = await getDoc(doc(firestore, 'profiles', profileId))
    if (!snapshot.exists()) return null
    const value = record(snapshot.data(), `profiles/${profileId}`)
    const role = stringField(value, 'role', `profiles/${profileId}`)
    if (role !== 'admin' && role !== 'student') throw new Error(`O perfil ${profileId} possui role inválido.`)
    if (!booleanField(value, 'active', `profiles/${profileId}`)) return null
    return {
      id: profileId,
      displayName: stringField(value, 'displayName', `profiles/${profileId}`),
      role: role === 'admin' ? 'instructor' : 'student',
    }
  }

  async listProfiles(): Promise<Profile[]> {
    if (this.role !== 'admin') throw new Error('Somente o perfil admin ativo pode consultar perfis de alunos.')
    const { firestore } = getFirebaseClient()
    const snapshots = await getDocs(query(collection(firestore, 'profiles'), where('role', '==', 'student')))
    return snapshots.docs.map((snapshot) => {
      const value = record(snapshot.data(), `profiles/${snapshot.id}`)
      return {
        id: snapshot.id,
        displayName: stringField(value, 'displayName', `profiles/${snapshot.id}`),
        role: 'student' as Profile['role'],
        active: booleanField(value, 'active', `profiles/${snapshot.id}`),
      }
    }).sort((left, right) => left.displayName.localeCompare(right.displayName, 'pt-BR'))
  }

  async saveStudentProfile(input: { id: string; displayName: string; active: boolean }): Promise<Profile[]> {
    if (this.role !== 'admin') throw new Error('Somente o perfil admin ativo pode gerenciar perfis de alunos.')
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(input.id)) throw new Error('Informe um UID Firebase Auth válido.')
    if (!input.displayName.trim() || input.displayName.trim().length > 120) {
      throw new Error('Informe um nome de até 120 caracteres.')
    }
    const { firestore } = getFirebaseClient()
    const profileRef = doc(firestore, 'profiles', input.id)
    const existing = await getDoc(profileRef)
    if (existing.exists() && stringField(record(existing.data(), `profiles/${input.id}`), 'role', `profiles/${input.id}`) !== 'student') {
      throw new Error('O UID informado pertence a um perfil que não é de aluno.')
    }
    const profileData = {
      displayName: input.displayName.trim(),
      role: 'student' as const,
      active: input.active,
      ...(existing.exists() ? {} : { createdAt: serverTimestamp() }),
      updatedAt: serverTimestamp(),
    }
    await setDoc(profileRef, profileData, { merge: true })
    return this.listProfiles()
  }

  async listSubmissions(studentId: string): Promise<Submission[]> {
    return (await this.load()).submissions.filter((submission) => submission.studentId === studentId)
  }

  async getEvaluation(submissionId: string, studentId?: string): Promise<Evaluation | null> {
    return (await this.load()).evaluations.find((evaluation) => evaluation.submissionId === submissionId && (studentId === undefined || evaluation.studentId === studentId)) ?? null
  }

  async setModuleArchived(moduleId: string, archived: boolean): Promise<AcademyState> {
    if (this.role !== 'admin') throw new Error('Somente o perfil admin ativo pode arquivar módulos.')
    const { firestore } = getFirebaseClient()
    const moduleRef = doc(firestore, 'modules', moduleId)
    const moduleSnapshot = await getDoc(moduleRef)
    if (!moduleSnapshot.exists()) throw new Error('O módulo não existe.')
    const previousPublished = moduleSnapshot.data().archived === true
      ? moduleSnapshot.data().archivedPublished === true
      : moduleSnapshot.data().published === true
    await updateDoc(moduleRef, {
      archived,
      published: archived ? false : previousPublished,
      archivedPublished: archived ? previousPublished : false,
      updatedAt: serverTimestamp(),
    })
    return this.load()
  }

  async setActivityArchived(activityId: string, archived: boolean): Promise<AcademyState> {
    if (this.role !== 'admin') throw new Error('Somente o perfil admin ativo pode arquivar atividades.')
    const { firestore } = getFirebaseClient()
    const activityRef = doc(firestore, 'activities', activityId)
    const current = await getDoc(activityRef)
    if (!current.exists()) throw new Error('A atividade não existe.')
    const metadata = current.data()
    const previousPublished = metadata.archived === true
      ? metadata.archivedPublished === true
      : metadata.published === true
    await updateDoc(activityRef, {
      archived,
      published: archived ? false : previousPublished,
      archivedPublished: archived ? previousPublished : false,
      updatedAt: serverTimestamp(),
    })
    return this.load()
  }

  async deleteModule(moduleId: string): Promise<AcademyState> {
    if (this.role !== 'admin') throw new Error('Somente o perfil admin ativo pode excluir módulos.')
    const { firestore } = getFirebaseClient()
    await updateDoc(doc(firestore, 'modules', moduleId), { deletedAt: serverTimestamp(), published: false, updatedAt: serverTimestamp() })
    return this.load()
  }

  async deleteActivity(activityId: string): Promise<AcademyState> {
    if (this.role !== 'admin') throw new Error('Somente o perfil admin ativo pode excluir atividades.')
    const { firestore } = getFirebaseClient()
    await updateDoc(doc(firestore, 'activities', activityId), { deletedAt: serverTimestamp(), published: false, updatedAt: serverTimestamp() })
    return this.load()
  }

  async saveModule(input: {
    id?: string
    title: string
    description: string
    position: number
    published: boolean
    resources?: ModuleResource[]
  }): Promise<AcademyState> {
    if (this.role !== 'admin') throw new Error('Somente o perfil admin ativo pode gerenciar módulos.')
    if (!input.title.trim() || input.title.length > 200) throw new Error('Informe um título de módulo com até 200 caracteres.')
    if (input.description.length > 2000) throw new Error('A descrição do módulo deve ter até 2.000 caracteres.')
    if (!Number.isSafeInteger(input.position) || input.position < 0) throw new Error('A posição do módulo deve ser um inteiro não negativo.')
    const resources = validateModuleResources(input.resources ?? [])
    const id = input.id ?? `module-${crypto.randomUUID()}`
    if (!/^[A-Za-z0-9-]+$/.test(id)) throw new Error('O ID do módulo não é válido para o Firestore.')
    const { firestore } = getFirebaseClient()
    const moduleRef = doc(firestore, 'modules', id)
    const moduleSnapshot = await getDoc(moduleRef)
    if (moduleSnapshot.exists() && moduleSnapshot.data().deletedAt != null) {
      throw new Error('Módulo excluído não pode ser editado.')
    }
    if (moduleSnapshot.exists() && moduleSnapshot.data().archived === true) {
      throw new Error('Restaure o módulo antes de editá-lo.')
    }
    await setDoc(moduleRef, {
      title: input.title.trim(),
      description: input.description.trim(),
      position: input.position,
      published: input.published,
      archived: false,
      resources,
      updatedAt: serverTimestamp(),
    })
    return this.load()
  }

  async saveActivity(input: ActivityInput, _actorId: string): Promise<AcademyState> {
    this.validateActivityInput(input)
    const { firestore } = getFirebaseClient()
    const activityId = input.id ?? `activity-${crypto.randomUUID()}`
    if (!/^[A-Za-z0-9-]+$/.test(activityId)) throw new Error('O ID da atividade não é válido para o Firestore.')
    const activityRef = doc(firestore, 'activities', activityId)
    const activitySnapshot = await getDoc(activityRef)
    const currentVersion = activitySnapshot.exists()
      ? stringField(record(activitySnapshot.data(), `activities/${activityId}`), 'currentVersion', `activities/${activityId}`)
      : 'v0'
    if (activitySnapshot.exists() && activitySnapshot.data().deletedAt != null) {
      throw new Error('Atividade excluída não pode ser editada.')
    }
    if (activitySnapshot.exists() && activitySnapshot.data().archived === true) {
      throw new Error('Restaure a atividade antes de editá-la.')
    }
    const currentVersionNumber = /^v([1-9][0-9]*)$/.exec(currentVersion)
    if (activitySnapshot.exists() && !currentVersionNumber) throw new Error('A atividade possui versão atual inválida.')
    const nextVersion = activitySnapshot.exists() ? Number(currentVersionNumber?.[1]) + 1 : 1
    const versionId = `v${nextVersion}`
    const versionRef = doc(firestore, 'activities', activityId, 'versions', versionId)
    const keyRef = doc(firestore, 'activities', activityId, 'answerKeys', versionId)
    const batch = writeBatch(firestore)
    batch.set(versionRef, {
      moduleId: input.moduleId,
      title: input.title.trim(),
      description: input.description.trim(),
      context: input.context.trim(),
      published: input.published,
      version: nextVersion,
      logs: input.logs,
      questionIds: input.questions.map((question) => question.id),
      questionPrompts: input.questions.map((question) => question.prompt.trim()),
      questionPoints: input.questions.map((question) => question.points),
      questionTypes: input.questions.map((question) => question.type ?? 'open'),
      questionOptions: Object.fromEntries(input.questions.map((question) => [question.id, question.options ?? []])),
      createdAt: serverTimestamp(),
    })
    batch.set(keyRef, {
      criteria: Object.fromEntries(input.questions.map((question) => [question.id, question.criteria])),
      points: Object.fromEntries(input.questions.map((question) => [question.id, question.points])),
      totalPoints: 10,
    })
    batch.set(activityRef, {
      moduleId: input.moduleId,
      title: input.title.trim(),
      description: input.description.trim(),
      published: input.published,
      currentVersion: versionId,
      updatedAt: serverTimestamp(),
    })
    await batch.commit()
    return this.load()
  }

  async createDraft(activityId: string, studentId: string): Promise<AcademyState> {
    if (studentId !== this.uid || this.role !== 'student') throw new Error('A conta ativa não pode iniciar tentativas para este aluno.')
    const state = await this.load()
    const activity = state.activities.find((item) => item.id === activityId && item.published)
    if (!activity) throw new Error('Esta atividade não está disponível para o aluno.')
    const previous = state.submissions.filter((item) => item.activityId === activityId)
    const existingDraft = previous.find((item) => item.status === 'draft')
    if (existingDraft) {
      await this.ensureActivityVersionAccess(
        activityId,
        `v${existingDraft.snapshot.version}`,
        existingDraft.id,
      )
      return this.load()
    }
    if (previous.length > 0) throw new Error('Uma nova tentativa exige revisão solicitada pelo instrutor.')
    const { firestore } = getFirebaseClient()
    const versionId = `v${activity.version}`
    const submissionRef = doc(firestore, 'students', studentId, 'submissions', submissionDocumentId(studentId, activityId, 1))
    await setDoc(submissionRef, {
      studentId,
      activityId,
      versionId,
      attemptNumber: '1',
      parentSubmissionId: null,
      status: 'draft',
      answers: {},
      reviewFeedback: null,
      reviewedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      submittedAt: null,
    })
    await this.ensureActivityVersionAccess(activityId, versionId, submissionRef.id)
    return this.load()
  }

  async startRevision(submissionId: string, studentId: string): Promise<AcademyState> {
    if (studentId !== this.uid || this.role !== 'student') throw new Error('A conta ativa não pode revisar tentativas de outro aluno.')
    const state = await this.load()
    const original = state.submissions.find((item) => item.id === submissionId && item.studentId === studentId)
    if (
      !original
      || original.status !== 'revision_requested'
      || !state.evaluations.some((item) => item.submissionId === original.id)
    ) {
      throw new Error('Somente uma tentativa avaliada com revisão solicitada pode gerar nova tentativa.')
    }
    const latestAttempt = state.submissions
      .filter((item) => item.activityId === original.activityId)
      .reduce((latest, item) => Math.max(latest, item.attempt), 0)
    const attempt = latestAttempt + 1
    if (attempt > 999999) throw new Error('O limite de tentativas desta atividade foi atingido.')
    const { firestore } = getFirebaseClient()
    await setDoc(
      doc(firestore, 'students', studentId, 'submissions', submissionDocumentId(studentId, original.activityId, attempt)),
      {
        studentId,
        activityId: original.activityId,
        versionId: `v${original.snapshot.version}`,
        attemptNumber: String(attempt),
        parentSubmissionId: original.id,
        status: 'draft',
        answers: original.answers,
        reviewFeedback: null,
        reviewedAt: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        submittedAt: null,
      },
    )
    return this.load()
  }

  async saveDraftAnswers(
    submissionId: string,
    answers: Record<string, string>,
    studentId: string,
    submit: boolean,
  ): Promise<AcademyState> {
    if (studentId !== this.uid || this.role !== 'student') throw new Error('A conta ativa não pode alterar esta tentativa.')
    const state = await this.load()
    const submission = state.submissions.find((item) => item.id === submissionId && item.studentId === studentId)
    if (!submission || submission.status !== 'draft') throw new Error('Somente rascunhos próprios podem ser editados.')
    const questionIds = new Set(submission.snapshot.questions.map((question) => question.id))
    if (Object.keys(answers).some((id) => !questionIds.has(id))) throw new Error('A resposta contém uma pergunta que não pertence à tentativa.')
    if (submit && submission.snapshot.questions.some((question) => !answers[question.id]?.trim())) {
      throw new Error('Responda todas as perguntas antes de enviar.')
    }
    const { firestore } = getFirebaseClient()
    if (submit) {
      await updateDoc(doc(firestore, 'students', studentId, 'submissions', submissionId), {
        answers,
        status: 'submitted',
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    } else {
      await updateDoc(doc(firestore, 'students', studentId, 'submissions', submissionId), {
        answers,
        updatedAt: serverTimestamp(),
      })
    }
    return this.load()
  }

  async evaluateSubmission(
    submissionId: string,
    actorId: string,
    answers: AnswerEvaluation[],
    feedback: string,
    studentId?: string,
  ): Promise<AcademyState> {
    return this.recordEvaluation(submissionId, actorId, answers, feedback, false, studentId)
  }

  async requestRevision(
    submissionId: string,
    actorId: string,
    answers: AnswerEvaluation[],
    feedback: string,
    studentId?: string,
  ): Promise<AcademyState> {
    if (!feedback.trim()) throw new Error('Escreva um feedback antes de solicitar revisão.')
    return this.recordEvaluation(submissionId, actorId, answers, feedback, true, studentId)
  }

  async updateEvaluation(
    submissionId: string,
    actorId: string,
    answers: AnswerEvaluation[],
    feedback: string,
    studentId?: string,
    revisionRequested = false,
  ): Promise<AcademyState> {
    if (actorId !== this.uid || this.role !== 'admin') throw new Error('Somente o perfil admin ativo pode corrigir tentativas.')
    const state = await this.load()
    const submission = state.submissions.find((item) => item.id === submissionId && (studentId === undefined || item.studentId === studentId))
    if (!submission || submission.status === 'submitted') throw new Error('Esta tentativa ainda não foi corrigida.')
    if (!state.evaluations.some((item) => item.submissionId === submissionId && item.studentId === submission.studentId)) {
      throw new Error('Esta tentativa ainda não foi corrigida.')
    }
    const { totalPoints, score } = requireAnswers(submission, answers)
    const { firestore } = getFirebaseClient()
    const evaluationRef = doc(
      firestore,
      'students', submission.studentId,
      'submissions', submission.id,
      'evaluation', 'final',
    )
    const batch = writeBatch(firestore)
    batch.set(evaluationRef, {
      score,
      totalPoints,
      feedback: feedback.trim(),
      answerCount: answers.length,
      revisionRequested,
      evaluatedAt: serverTimestamp(),
    }, { merge: true })
    for (const answer of answers) {
      batch.set(doc(evaluationRef, 'answers', answer.questionId), {
        awardedPoints: answer.awardedPoints,
        feedback: answer.feedback.trim(),
        evaluatedAt: serverTimestamp(),
      }, { merge: true })
    }
    const submissionRef = doc(firestore, 'students', submission.studentId, 'submissions', submission.id)
    batch.update(submissionRef, {
      status: revisionRequested ? 'revision_requested' : 'reviewed',
      reviewFeedback: revisionRequested ? feedback.trim() : null,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    await batch.commit()
    return this.load()
  }

  async deleteEvaluation(
    submissionId: string,
    actorId: string,
    studentId?: string,
  ): Promise<AcademyState> {
    if (actorId !== this.uid || this.role !== 'admin') throw new Error('Somente o perfil admin ativo pode corrigir tentativas.')
    const state = await this.load()
    const submission = state.submissions.find((item) => item.id === submissionId && (studentId === undefined || item.studentId === studentId))
    if (!submission) throw new Error('Esta tentativa não existe.')
    const evaluation = state.evaluations.find((item) => item.submissionId === submissionId && item.studentId === submission.studentId)
    if (!evaluation) throw new Error('Esta tentativa ainda não foi corrigida.')
    const { firestore } = getFirebaseClient()
    const evaluationRef = doc(
      firestore,
      'students', submission.studentId,
      'submissions', submission.id,
      'evaluation', 'final',
    )
    const batch = writeBatch(firestore)
    for (const answer of evaluation.answers) {
      batch.delete(doc(evaluationRef, 'answers', answer.questionId))
    }
    batch.delete(evaluationRef)
    batch.update(doc(firestore, 'students', submission.studentId, 'submissions', submission.id), {
      status: 'submitted',
      reviewFeedback: null,
      reviewedAt: null,
      updatedAt: serverTimestamp(),
    })
    await batch.commit()
    return this.load()
  }

  async deleteSubmission(
    submissionId: string,
    actorId: string,
    studentId?: string,
  ): Promise<AcademyState> {
    if (actorId !== this.uid || this.role !== 'admin') throw new Error('Somente o perfil admin ativo pode excluir tentativas.')
    const state = await this.load()
    const submission = state.submissions.find((item) => item.id === submissionId && (studentId === undefined || item.studentId === studentId))
    if (!submission) throw new Error('Esta tentativa não existe.')
    const evaluation = state.evaluations.find((item) => item.submissionId === submissionId && item.studentId === submission.studentId)
    const { firestore } = getFirebaseClient()
    const evaluationRef = doc(
      firestore,
      'students', submission.studentId,
      'submissions', submission.id,
      'evaluation', 'final',
    )
    const batch = writeBatch(firestore)
    if (evaluation) {
      for (const answer of evaluation.answers) {
        batch.delete(doc(evaluationRef, 'answers', answer.questionId))
      }
      batch.delete(evaluationRef)
    }
    batch.delete(doc(firestore, 'students', submission.studentId, 'submissions', submission.id))
    await batch.commit()
    return this.load()
  }

  async createTrailItem(input: TrailItemInput, actorId: string, studentIds: string[]): Promise<AcademyState> {
    if (actorId !== this.uid || this.role !== 'admin') throw new Error('Somente o perfil admin ativo pode criar itens da trilha.')
    if (!input.title.trim()) throw new Error('Informe o título do item da trilha.')
    if (input.kind === 'module' && !input.moduleId) throw new Error('Selecione um módulo válido da plataforma.')
    const state = await this.load()
    if (input.kind === 'module' && !state.modules.some((module) => module.id === input.moduleId)) {
      throw new Error('Selecione um módulo válido da plataforma.')
    }
    const { firestore } = getFirebaseClient()
    const itemId = input.id ?? crypto.randomUUID()
    const item: TrailItem = {
      id: itemId,
      kind: input.kind,
      title: input.title.trim(),
      provider: input.provider?.trim() || null,
      url: input.url?.trim() || null,
      moduleId: input.kind === 'module' ? input.moduleId ?? null : null,
      position: Number.isFinite(input.position) ? input.position : 0,
      createdAt: new Date().toISOString(),
    }
    const batch = writeBatch(firestore)
    batch.set(doc(firestore, 'trailItems', itemId), {
      kind: item.kind,
      title: item.title,
      provider: item.provider,
      url: item.url,
      moduleId: item.moduleId,
      position: item.position,
      createdAt: serverTimestamp(),
    })
    for (const studentId of uniqueStudentIds(studentIds)) {
      batch.set(doc(firestore, 'students', studentId, 'trail', itemId), trailAssignmentDocument(item, studentId))
    }
    await batch.commit()
    return this.load()
  }

  async assignTrailItem(trailItemId: string, actorId: string, studentIds: string[]): Promise<AcademyState> {
    if (actorId !== this.uid || this.role !== 'admin') throw new Error('Somente o perfil admin ativo pode atribuir itens da trilha.')
    const state = await this.load()
    const item = state.trailItems.find((candidate) => candidate.id === trailItemId)
    if (!item) throw new Error('Este item da trilha não existe.')
    const existing = new Set(state.trailAssignments.filter((entry) => entry.trailItemId === trailItemId).map((entry) => entry.studentId))
    const targets = uniqueStudentIds(studentIds).filter((studentId) => !existing.has(studentId))
    if (targets.length === 0) return state
    const { firestore } = getFirebaseClient()
    const batch = writeBatch(firestore)
    for (const studentId of targets) {
      batch.set(doc(firestore, 'students', studentId, 'trail', trailItemId), trailAssignmentDocument(item, studentId))
    }
    await batch.commit()
    return this.load()
  }

  async unassignTrailAssignment(trailItemId: string, studentId: string, actorId: string): Promise<AcademyState> {
    if (actorId !== this.uid || this.role !== 'admin') throw new Error('Somente o perfil admin ativo pode remover itens da trilha.')
    const state = await this.load()
    if (!state.trailAssignments.some((entry) => entry.trailItemId === trailItemId && entry.studentId === studentId)) {
      throw new Error('Este aluno não possui este item na trilha.')
    }
    const { firestore } = getFirebaseClient()
    await deleteDoc(doc(firestore, 'students', studentId, 'trail', trailItemId))
    return this.load()
  }

  async submitTrailCertificate(
    trailItemId: string,
    studentId: string,
    certificateUrl: string,
    certificateName: string | null = null,
  ): Promise<AcademyState> {
    if (studentId !== this.uid || this.role !== 'student') throw new Error('Somente o aluno pode enviar o certificado.')
    if (!certificateUrl.trim()) throw new Error('Informe o link ou envie o arquivo do certificado.')
    const state = await this.load()
    const assignment = state.trailAssignments.find((entry) => entry.trailItemId === trailItemId && entry.studentId === studentId)
    if (!assignment) throw new Error('Este item não está na sua trilha.')
    if (assignment.kind !== 'course') throw new Error('Certificado é enviado apenas para cursos externos.')
    const { firestore } = getFirebaseClient()
    await updateDoc(doc(firestore, 'students', studentId, 'trail', trailItemId), {
      status: 'submitted',
      certificateUrl: certificateUrl.trim(),
      certificateName: certificateName?.trim() || null,
      submittedAt: serverTimestamp(),
      reviewedAt: null,
      reviewedBy: null,
    })
    return this.load()
  }

  async reviewTrailAssignment(
    trailItemId: string,
    studentId: string,
    actorId: string,
    completed: boolean,
  ): Promise<AcademyState> {
    if (actorId !== this.uid || this.role !== 'admin') throw new Error('Somente o perfil admin ativo pode revisar a trilha.')
    const state = await this.load()
    if (!state.trailAssignments.some((entry) => entry.trailItemId === trailItemId && entry.studentId === studentId)) {
      throw new Error('Este aluno não possui este item na trilha.')
    }
    const { firestore } = getFirebaseClient()
    await updateDoc(doc(firestore, 'students', studentId, 'trail', trailItemId), {
      status: completed ? 'completed' : 'pending',
      reviewedAt: serverTimestamp(),
      reviewedBy: actorId,
    })
    return this.load()
  }

  private async recordEvaluation(
    submissionId: string,
    actorId: string,
    answers: AnswerEvaluation[],
    feedback: string,
    revisionRequested: boolean,
    studentId?: string,
  ): Promise<AcademyState> {
    if (actorId !== this.uid || this.role !== 'admin') throw new Error('Somente o perfil admin ativo pode corrigir tentativas.')
    const state = await this.load()
    const submission = state.submissions.find((item) => item.id === submissionId && (studentId === undefined || item.studentId === studentId))
    if (!submission || submission.status !== 'submitted') throw new Error('Esta tentativa não está aguardando correção.')
    if (state.evaluations.some((item) => item.submissionId === submissionId && item.studentId === submission.studentId)) {
      throw new Error('Esta tentativa já possui avaliação imutável.')
    }
    const { totalPoints, score } = requireAnswers(submission, answers)
    const { firestore } = getFirebaseClient()
    const evaluationRef = doc(
      firestore,
      'students', submission.studentId,
      'submissions', submission.id,
      'evaluation', 'final',
    )
    const batch = writeBatch(firestore)
    batch.set(evaluationRef, {
      score,
      totalPoints,
      feedback: feedback.trim(),
      answerCount: answers.length,
      revisionRequested,
      evaluatedAt: serverTimestamp(),
    })
    for (const answer of answers) {
      batch.set(doc(evaluationRef, 'answers', answer.questionId), {
        awardedPoints: answer.awardedPoints,
        feedback: answer.feedback.trim(),
        evaluatedAt: serverTimestamp(),
      })
    }
    const submissionRef = doc(firestore, 'students', submission.studentId, 'submissions', submission.id)
    batch.update(submissionRef, {
      status: revisionRequested ? 'revision_requested' : 'reviewed',
      reviewFeedback: revisionRequested ? feedback.trim() : null,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    await batch.commit()
    return this.load()
  }

  private validateActivityInput(input: ActivityInput): void {
    if (!/^[A-Za-z0-9-]+$/.test(input.moduleId)) throw new Error('Selecione um módulo válido para a atividade.')
    if (!input.title.trim() || input.title.length > 200) throw new Error('Informe um título com até 200 caracteres.')
    if (input.description.length > 4000 || input.context.length > 8000) throw new Error('Descrição ou contexto excede o limite permitido.')
    if (input.logs.length > 20 || input.logs.some((log) => !log.rawContent.trim())) {
      throw new Error('Adicione no máximo 20 logs e preencha ou remova cada log anexado.')
    }
    if (input.logs.some((log) => log.rawContent.length > 200000)) throw new Error('Cada log deve ter no máximo 200.000 caracteres.')
    if (input.questions.length === 0 || input.questions.length > 20) throw new Error('Adicione de 1 a 20 perguntas.')
    if (input.questions.some((question) => !/^[A-Za-z0-9-]+$/.test(question.id) || !question.prompt.trim() || question.prompt.length > 2000)) {
      throw new Error('As perguntas precisam de IDs e enunciados válidos.')
    }
    if (new Set(input.questions.map((question) => question.id)).size !== input.questions.length) {
      throw new Error('Os IDs das perguntas precisam ser únicos.')
    }    if (input.questions.some((question) => question.criteria.some((criterion) => !criterion.trim()))) {
      throw new Error('Remova critérios vazios das perguntas.')
    }
    if (input.questions.some((question) => {
      const type = question.type ?? 'open'
      if (type !== 'open' && type !== 'single_choice') return true
      if (type === 'single_choice') {
        const options = question.options ?? []
        return options.length < 2 || options.length > 10
          || new Set(options).size !== options.length
          || options.some((option) => !option.trim())
      }
      return (question.options ?? []).length > 0
    })) {
      throw new Error('Perguntas de múltípla escolha precisam de 2 a 10 opções únicas; perguntas abertas não devem ter opções.')
    }
    if (input.questions.some((question) => !Number.isFinite(question.points) || question.points <= 0)) {
      throw new Error('A pontuação de cada pergunta deve ser maior que zero.')
    }
    const total = input.questions.reduce((sum, question) => sum + question.points, 0)
    if (Math.abs(total - 10) > 0.001) throw new Error('A soma das pontuações deve ser exatamente 10.')
  }

  private async ensureActivityVersionAccess(
    activityId: string,
    versionId: string,
    sourceSubmissionId: string,
  ): Promise<void> {
    const { firestore } = getFirebaseClient()
    const accessRef = doc(
      firestore,
      'students',
      this.uid,
      'activityAccess',
      `${activityId}__${versionId}`,
    )
    await runTransaction(firestore, async (transaction) => {
      const current = await transaction.get(accessRef)
      if (current.exists()) return
      transaction.set(accessRef, {
        activityId,
        versionId,
        sourceSubmissionId,
      })
    })
  }
}
