import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { DEMO_STORAGE_KEY, loadAcademyState } from '../data/demo/localAcademy'

vi.mock('monaco-editor/esm/vs/editor/editor.api', () => ({
  editor: {
    OverviewRulerLane: { Center: 2 },
    create: () => ({
      getModel: () => ({ findMatches: () => [] }),
      deltaDecorations: () => [],
      revealRangeInCenter: () => undefined,
      dispose: () => undefined,
    }),
  },
  languages: {
    register: () => undefined,
    setMonarchTokensProvider: () => undefined,
  },
}))

vi.mock('monaco-editor/esm/vs/language/json/monaco.contribution', () => ({}))

function openLab() {
  fireEvent.click(within(screen.getByRole('navigation', { name: 'Navegação principal' })).getByRole('button', { name: /^Laboratório/ }))
}

describe('Academy local learning flow', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove('dark')
  })

  it('renders the Portuguese dashboard, fictional demo mode, and persistent theme control', () => {
    render(<App />)

    expect(screen.getByRole('heading', { name: /olá, analista/i })).toBeInTheDocument()
    expect(screen.getByText('MODO DE DEMONSTRAÇÃO LOCAL')).toBeInTheDocument()
    expect(screen.getByText('Aluno demonstração')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Energy SOC Academy' })).toBeInTheDocument()
    expect(document.querySelector('.brand-copy')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ativar tema escuro' }))
    expect(document.documentElement).toHaveClass('dark')
    expect(localStorage.getItem('energy-soc-theme')).toBe('dark')
  })

  it('lets an instructor import a JSON log, set criteria, and publish a fictional activity', async () => {
    render(<App />)
    fireEvent.change(screen.getByLabelText('Perfil de demonstração'), { target: { value: 'instructor' } })
    openLab()
    fireEvent.click(screen.getByRole('button', { name: 'Nova atividade' }))
    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'Atividade de teste fictícia' } })
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar log' }))
    const fictionalLog = '{"event":"blocked","source":"192.0.2.10"}'
    fireEvent.change(screen.getByLabelText('Importar arquivo para novo-log.txt'), {
      target: { files: [new File([fictionalLog], 'evento-ficticio.json', { type: 'application/json' })] },
    })
    await waitFor(() => expect(screen.getByLabelText('Conteúdo original de evento-ficticio.json')).toHaveValue(fictionalLog))
    fireEvent.change(screen.getByLabelText('Enunciado discursivo'), { target: { value: 'Quais evidências aparecem no evento?' } })
    fireEvent.change(screen.getByLabelText(/Critérios de avaliação/), {
      target: { value: 'Identifica o bloqueio com base no evento.' },
    })
    fireEvent.change(screen.getByLabelText('Disponibilidade'), { target: { value: 'published' } })
    fireEvent.click(screen.getByRole('button', { name: /salvar atividade/i }))

    expect(screen.getByText('Atividade de teste fictícia')).toBeInTheDocument()
    expect(screen.getAllByText('Liberada').length).toBeGreaterThan(0)
    const savedActivity = loadAcademyState().activities.find((activity) => activity.title === 'Atividade de teste fictícia')
    expect(savedActivity?.published).toBe(true)
    expect(savedActivity?.logs[0].rawContent).toBe(fictionalLog)
  })

  it('publishes a theoretical activity with no logs and hides the Monaco viewer', () => {
    render(<App />)
    fireEvent.change(screen.getByLabelText('Perfil de demonstração'), { target: { value: 'instructor' } })
    openLab()
    fireEvent.click(screen.getByRole('button', { name: 'Nova atividade' }))
    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'Análise teórica fictícia' } })
    fireEvent.change(screen.getByLabelText('Enunciado discursivo'), { target: { value: 'Explique a diferença entre alerta e incidente.' } })
    fireEvent.change(screen.getByLabelText(/Critérios de avaliação/), { target: { value: 'Distingue evidência de conclusão.' } })
    fireEvent.change(screen.getByLabelText('Disponibilidade'), { target: { value: 'published' } })
    fireEvent.click(screen.getByRole('button', { name: /salvar atividade/i }))

    expect(screen.getByText('Análise teórica fictícia')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Perfil de demonstração'), { target: { value: 'student' } })
    openLab()
    fireEvent.click(screen.getByRole('button', { name: /Análise teórica fictícia/ }))
    expect(screen.queryByRole('region', { name: 'Visualizador de logs' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar atividade' }))
    expect(screen.getByText('Explique a diferença entre alerta e incidente.')).toBeInTheDocument()
  })

  it('preserves draft, submitted answer, feedback, and grade after reloading the application', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const firstRender = render(<App />)
    fireEvent.change(screen.getByLabelText('Perfil de demonstração'), { target: { value: 'instructor' } })
    openLab()
    fireEvent.click(screen.getByRole('button', { name: 'Nova atividade' }))
    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'Fluxo de aprendizagem fictício' } })
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar log' }))
    fireEvent.change(screen.getByLabelText('Conteúdo original de novo-log.txt'), { target: { value: 'alert=blocked\nip=192.0.2.22' } })
    fireEvent.change(screen.getByLabelText('Enunciado discursivo'), { target: { value: 'Interprete o evento com evidências.' } })
    fireEvent.change(screen.getByLabelText('Critérios de avaliação um critério por linha'), {
      target: { value: 'Identifica o bloqueio\nNão confirma comprometimento sem evidências' },
    })
    fireEvent.change(screen.getByLabelText('Disponibilidade'), { target: { value: 'published' } })
    fireEvent.click(screen.getByRole('button', { name: /salvar atividade/i }))

    fireEvent.change(screen.getByLabelText('Perfil de demonstração'), { target: { value: 'student' } })
    openLab()
    fireEvent.click(screen.getByRole('button', { name: /Fluxo de aprendizagem fictício/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar atividade' }))
    const answerText = 'O evento registra um bloqueio. Esse registro sozinho não confirma comprometimento.'
    fireEvent.change(screen.getByRole('textbox', { name: /Interprete o evento com evidências/ }), { target: { value: answerText } })
    fireEvent.click(screen.getByRole('button', { name: /salvar rascunho/i }))
    expect(screen.getByText('Rascunho salvo neste navegador.')).toBeInTheDocument()
    expect(localStorage.getItem(DEMO_STORAGE_KEY)).toContain(answerText)

    firstRender.unmount()
    const secondRender = render(<App />)
    openLab()
    fireEvent.click(screen.getByRole('button', { name: /Fluxo de aprendizagem fictício/ }))
    expect(screen.getByRole('textbox', { name: /Interprete o evento com evidências/ })).toHaveValue(answerText)
    fireEvent.click(screen.getByRole('button', { name: /enviar para correção/i }))
    expect(screen.getAllByText('Aguardando correção').length).toBeGreaterThan(0)

    fireEvent.change(screen.getByLabelText('Perfil de demonstração'), { target: { value: 'instructor' } })
    openLab()
    fireEvent.click(screen.getByRole('button', { name: /corrigir/i }))
    fireEvent.change(screen.getByLabelText('Pontos (máx. 10)'), { target: { value: '8' } })
    fireEvent.change(screen.getByLabelText('Feedback geral'), { target: { value: 'Boa leitura do evento fictício.' } })
    fireEvent.click(screen.getByRole('button', { name: /salvar nota e feedback/i }))
    secondRender.unmount()
    render(<App />)
    openLab()
    fireEvent.click(screen.getByRole('button', { name: /Fluxo de aprendizagem fictício/ }))
    expect(screen.getByText(answerText)).toBeInTheDocument()
    expect(screen.getByText('8.0')).toBeInTheDocument()
    expect(screen.getByText('Boa leitura do evento fictício.')).toBeInTheDocument()
    confirm.mockRestore()
  })

  it('shows the instructor revision request and starts a second attempt from the preserved answer', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App />)

    fireEvent.change(screen.getByLabelText('Perfil de demonstração'), { target: { value: 'instructor' } })
    openLab()
    fireEvent.click(screen.getByRole('button', { name: 'Nova atividade' }))
    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'Revisão fictícia' } })
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar log' }))
    fireEvent.change(screen.getByLabelText('Conteúdo original de novo-log.txt'), { target: { value: 'event=blocked' } })
    fireEvent.change(screen.getByLabelText('Enunciado discursivo'), { target: { value: 'Explique a evidência.' } })
    fireEvent.change(screen.getByLabelText(/Critérios de avaliação/), { target: { value: 'Cita o resultado do evento.' } })
    fireEvent.change(screen.getByLabelText('Disponibilidade'), { target: { value: 'published' } })
    fireEvent.click(screen.getByRole('button', { name: /salvar atividade/i }))

    fireEvent.change(screen.getByLabelText('Perfil de demonstração'), { target: { value: 'student' } })
    openLab()
    fireEvent.click(screen.getByRole('button', { name: /Revisão fictícia/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar atividade' }))
    fireEvent.change(screen.getByRole('textbox', { name: /Explique a evidência/ }), { target: { value: 'O evento mostra um bloqueio.' } })
    fireEvent.click(screen.getByRole('button', { name: /enviar para correção/i }))

    fireEvent.change(screen.getByLabelText('Perfil de demonstração'), { target: { value: 'instructor' } })
    openLab()
    fireEvent.click(screen.getByRole('button', { name: /corrigir/i }))
    fireEvent.change(screen.getByLabelText('Feedback geral'), { target: { value: 'Explique por que o evento não confirma comprometimento.' } })
    fireEvent.click(screen.getByRole('button', { name: /solicitar nova tentativa/i }))

    fireEvent.change(screen.getByLabelText('Perfil de demonstração'), { target: { value: 'student' } })
    openLab()
    fireEvent.click(screen.getByRole('button', { name: /Revisão fictícia/ }))
    expect(screen.getByText('Explique por que o evento não confirma comprometimento.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Iniciar revisão solicitada/i }))
    expect(screen.getByRole('textbox', { name: /Explique a evidência/ })).toHaveValue('O evento mostra um bloqueio.')
    expect(screen.getByText(/Tentativa 2/)).toBeInTheDocument()
    confirm.mockRestore()
  })
})
