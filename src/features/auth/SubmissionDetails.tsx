import { ArrowLeft, GraduationCap } from 'lucide-react'
import LogViewer from '../lab/LogViewer'
import type { Evaluation, Submission } from '../../types/domain'

export default function SubmissionDetails({
  submission,
  evaluation,
  studentName,
  darkMode,
  onBack,
}: {
  submission: Submission
  evaluation?: Evaluation
  studentName?: string
  darkMode: boolean
  onBack: () => void
}) {
  return (
    <div className="page-content">
      <button className="lab-back-button" onClick={onBack}><ArrowLeft size={16} /> Voltar</button>
      <div className="lab-heading">
        <div className="eyebrow">TENTATIVA ORIGINAL · VERSÃO v{submission.snapshot.version}</div>
        <h1>{submission.snapshot.title}</h1>
        <p>{studentName ? `${studentName} · ` : ''}Tentativa {submission.attempt} · {statusLabel(submission.status)}</p>
      </div>
      <section className="panel attempt-snapshot">
        <div className="eyebrow">SNAPSHOT IMUTÁVEL DA TENTATIVA</div>
        <h2>{submission.snapshot.title}</h2>
        <p>{submission.snapshot.description}</p>
        <p>{submission.snapshot.context}</p>
        {submission.snapshot.logs.length > 0 && (
          <div className="snapshot-log-review">
            <div className="eyebrow">LOGS DA VERSÃO ORIGINAL</div>
            <LogViewer darkMode={darkMode} logs={submission.snapshot.logs} />
          </div>
        )}
      </section>
      <section className="panel firebase-data-panel">
        <div className="panel-heading"><div><div className="eyebrow">RESPOSTAS E NOTAS</div><h2>{evaluation ? `${evaluation.score.toFixed(1)} / 10` : 'Ainda não corrigida'}</h2></div><GraduationCap size={19} /></div>
        {submission.snapshot.questions.map((question, index) => {
          const answerEvaluation = evaluation?.answers.find((answer) => answer.questionId === question.id)
          return (
            <article className="submission-answer-row" key={question.id}>
              <div className="question-title"><span>{String(index + 1).padStart(2, '0')}</span><strong>{question.prompt}</strong></div>
              <div className="student-answer">{submission.answers[question.id] || 'Sem resposta.'}</div>
              {evaluation && <p className="individual-feedback"><strong>{answerEvaluation?.awardedPoints ?? 0} / {question.points} pontos.</strong>{answerEvaluation?.feedback ? ` ${answerEvaluation.feedback}` : ''}</p>}
            </article>
          )
        })}
        {evaluation && <div className="grade-feedback"><div className="grade-display">{evaluation.score.toFixed(1)}<span> / 10</span></div><div><strong>Feedback do instrutor</strong><p>{evaluation.feedback || 'Sem feedback geral.'}</p></div></div>}
        {!evaluation && <p className="empty-state">As respostas e o snapshot desta tentativa são preservados enquanto aguarda correção.</p>}
      </section>
    </div>
  )
}

function statusLabel(status: Submission['status']): string {
  const labels: Record<Submission['status'], string> = {
    draft: 'Rascunho',
    submitted: 'Aguardando correção',
    reviewed: 'Corrigida',
    revision_requested: 'Revisão solicitada',
  }
  return labels[status]
}
