import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import LogViewer from './LogViewer'

const mocks = vi.hoisted(() => {
  const model = {
    findMatches: vi.fn((query: string) => query ? [{ range: { startLineNumber: 1 } }] : []),
  }
  const editor = {
    getModel: vi.fn(() => model),
    deltaDecorations: vi.fn(() => ['search-decoration']),
    revealRangeInCenter: vi.fn(),
    dispose: vi.fn(),
  }
  return {
    model,
    editor,
    create: vi.fn((_container: HTMLElement, _options: { value: string; language: string; readOnly: boolean; lineNumbers: 'on' }) => editor),
    languages: {
      register: vi.fn(),
      setMonarchTokensProvider: vi.fn(),
    },
    rulerLane: { Center: 2 },
  }
})

vi.mock('monaco-editor/esm/vs/editor/editor.api', () => ({
  editor: { create: mocks.create, OverviewRulerLane: mocks.rulerLane },
  languages: mocks.languages,
}))

vi.mock('monaco-editor/esm/vs/language/json/monaco.contribution', () => ({}))

describe('log viewer', () => {
  it('uses Monaco read-only with original log text and supports line search', async () => {
    const rawContent = '{"action":"blocked"}\n<img src=x onerror=alert(1)>'
    const { container } = render(
      <LogViewer darkMode={false} logs={[{ id: 'log-1', title: 'fictional.json', format: 'json', rawContent }]} />,
    )

    await waitFor(() => expect(mocks.create).toHaveBeenCalled())
    const options = mocks.create.mock.calls[0][1]
    expect(options.value).toBe(rawContent)
    expect(options.readOnly).toBe(true)
    expect(options.lineNumbers).toBe('on')
    expect(options.language).toBe('json')
    expect(container.querySelector('img')).toBeNull()

    fireEvent.change(screen.getByRole('textbox', { name: 'Pesquisar no log' }), {
      target: { value: 'blocked' },
    })
    await waitFor(() => expect(mocks.model.findMatches).toHaveBeenCalledWith('blocked', false, false, false, null, false))
    expect(screen.getByText('1 linha')).toBeInTheDocument()
  })
})
