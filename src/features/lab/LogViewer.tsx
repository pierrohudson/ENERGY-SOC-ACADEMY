import { useEffect, useRef, useState } from 'react'
import type * as Monaco from 'monaco-editor'
import { Search } from 'lucide-react'
import type { ActivityLog } from '../../types/domain'

type MonacoApi = Pick<typeof Monaco, 'editor' | 'languages'>
let logLanguageRegistered = false
const searchDecorations = new WeakMap<Monaco.editor.IStandaloneCodeEditor, string[]>()

function registerLogLanguage(monaco: MonacoApi) {
  if (logLanguageRegistered) return
  monaco.languages.register({ id: 'soc-log' })
  monaco.languages.setMonarchTokensProvider('soc-log', {
    tokenizer: {
      root: [
        [/\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\b/, 'timestamp'],
        [/\b(?:INFO|WARN|WARNING|ERROR|CRITICAL|DEBUG)\b/, 'severity'],
        [/\b(?:\d{1,3}\.){3}\d{1,3}\b/, 'number'],
        [/\b[A-Za-z_][\w.-]*(?==)/, 'key'],
        [/https?:\/\/[^\s"']+/, 'string'],
        [/\b(?:blocked|connection_denied|not_applicable)\b/, 'keyword'],
        [/["'][^"']*["']/, 'string'],
      ],
    },
  })
  logLanguageRegistered = true
}

function countMatchingLines(matches: Monaco.editor.FindMatch[]): number {
  return new Set(matches.map((match) => match.range.startLineNumber)).size
}

function updateSearch(
  editor: Monaco.editor.IStandaloneCodeEditor,
  monaco: MonacoApi,
  query: string,
  onMatchCount: (count: number) => void,
) {
  const model = editor.getModel()
  const previousDecorations = searchDecorations.get(editor) ?? []
  if (!model || !query) {
    searchDecorations.set(editor, editor.deltaDecorations(previousDecorations, []))
    onMatchCount(0)
    return
  }
  const matches = model.findMatches(query, false, false, false, null, false)
  searchDecorations.set(editor, editor.deltaDecorations(
    previousDecorations,
    matches.map((match) => ({
      range: match.range,
      options: {
        inlineClassName: 'monaco-search-match',
        overviewRuler: {
          color: '#edcc5f',
          position: monaco.editor.OverviewRulerLane.Center,
        },
      },
    })),
  ))
  onMatchCount(countMatchingLines(matches))
  if (matches[0]) editor.revealRangeInCenter(matches[0].range)
}

export default function LogViewer({
  logs,
  darkMode,
}: {
  logs: ActivityLog[]
  darkMode: boolean
}) {
  const [selectedLogId, setSelectedLogId] = useState(logs[0]?.id ?? '')
  const [query, setQuery] = useState('')
  const [matchingLines, setMatchingLines] = useState(0)
  const [editorError, setEditorError] = useState<string | null>(null)
  const editorContainer = useRef<HTMLDivElement>(null)
  const editorInstance = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null)
  const queryRef = useRef(query)
  queryRef.current = query
  const selectedLog = logs.find((log) => log.id === selectedLogId) ?? logs[0]
  const selectedRawContent = selectedLog?.rawContent
  const selectedFormat = selectedLog?.format

  useEffect(() => {
    if (!selectedLog) return
    let disposed = false
    let editor: Monaco.editor.IStandaloneCodeEditor | undefined
    setEditorError(null)
    setMatchingLines(0)
    void Promise.all([
      import('monaco-editor/esm/vs/editor/editor.api'),
      selectedLog.format === 'json'
        ? import('monaco-editor/esm/vs/language/json/monaco.contribution')
        : Promise.resolve(),
    ]).then(([monaco]) => {
      if (disposed || !editorContainer.current) return
      registerLogLanguage(monaco)
      const createdEditor = monaco.editor.create(editorContainer.current, {
        value: selectedLog.rawContent,
        language: selectedLog.format === 'json' ? 'json' : 'soc-log',
        theme: darkMode ? 'vs-dark' : 'vs',
        readOnly: true,
        automaticLayout: true,
        lineNumbers: 'on',
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        renderLineHighlight: 'line',
        wordWrap: 'off',
        fontSize: 11,
        tabSize: 2,
        scrollbar: { horizontalScrollbarSize: 8, verticalScrollbarSize: 8 },
        ariaLabel: `Conteúdo somente leitura de ${selectedLog.title}`,
      })
      editor = createdEditor
      editorInstance.current = createdEditor
      updateSearch(createdEditor, monaco, queryRef.current, setMatchingLines)
    }).catch((error: unknown) => {
      setEditorError(error instanceof Error ? error.message : 'Não foi possível abrir o visualizador de logs.')
    })
    return () => {
      disposed = true
      editor?.dispose()
      if (editorInstance.current === editor) editorInstance.current = null
    }
  }, [selectedLogId, selectedRawContent, selectedFormat, darkMode])

  useEffect(() => {
    const editor = editorInstance.current
    if (!editor || !selectedLog) return
    void import('monaco-editor/esm/vs/editor/editor.api').then((monaco) => {
      updateSearch(editor, monaco, query, setMatchingLines)
    })
  }, [query, selectedLogId])

  useEffect(() => {
    if (logs.some((log) => log.id === selectedLogId)) return
    setSelectedLogId(logs[0]?.id ?? '')
  }, [logs, selectedLogId])

  if (!selectedLog) return <p className="lab-muted">Nenhum log foi anexado.</p>

  return (
    <section className="log-viewer" aria-label="Visualizador de logs">
      <div className="log-toolbar">
        <div className="log-tabs" role="tablist" aria-label="Arquivos de log">
          {logs.map((log) => (
            <button
              aria-selected={selectedLog.id === log.id}
              className={`log-tab ${selectedLog.id === log.id ? 'log-tab-active' : ''}`}
              key={log.id}
              onClick={() => setSelectedLogId(log.id)}
              role="tab"
            >
              <span className={`file-dot file-dot-${log.format}`} />
              {log.title}
            </button>
          ))}
        </div>
        <label className="log-search">
          <Search size={14} />
          <input
            aria-label="Pesquisar no log"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Pesquisar neste log"
            value={query}
          />
          {query && <span>{matchingLines} {matchingLines === 1 ? 'linha' : 'linhas'}</span>}
        </label>
      </div>
      {editorError ? (
        <div className="log-editor-error" role="alert">{editorError}</div>
      ) : (
        <div
          aria-label={`Conteúdo de ${selectedLog.title}`}
          className="monaco-log-editor"
          ref={editorContainer}
          role="region"
        />
      )}
      <div className="log-footer">
        <span>Exibição somente leitura · texto original preservado · Monaco Editor</span>
        <span>{selectedLog.format.toUpperCase()} · {selectedLog.rawContent.split('\n').length} linhas</span>
      </div>
    </section>
  )
}
