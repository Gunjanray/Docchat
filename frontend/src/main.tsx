import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import ReactMarkdown from 'react-markdown'
import { ArrowDownRight, ArrowRight, ArrowUp, BookOpen, Command, ExternalLink, FileText, GitBranch, Github, Link2, LoaderCircle, Terminal } from 'lucide-react'
import './style.css'

type Repository = {
  id: number
  name: string
  commit_sha: string
  document_count: number
  chunk_count: number
}

type Source = { number: number; path: string; heading: string; url: string }
type Exchange = { id: number; question: string; answer: string; sources: Source[] }
type AnswerEvent = { type: 'draft'; text: string } | { type: 'answer'; exchange: Exchange } | { type: 'error'; detail: string }

const prompts = [
  { icon: Terminal, label: 'Get started', question: 'How do I run this repository locally?' },
  { icon: GitBranch, label: 'Explore the project', question: 'How is this project organized?' },
  { icon: FileText, label: 'Find configuration', question: 'Which environment variables do I need?' },
]

async function api<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, options)
  } catch {
    throw new Error('Could not reach the API. Make sure FastAPI is running.')
  }
  const body = await response.json().catch(() => null)
  if (!response.ok || body === null) {
    const detail = typeof body?.detail === 'string' ? body.detail : null
    throw new Error(detail ?? 'The API could not complete this request. Check that FastAPI and PostgreSQL are running.')
  }
  return body as T
}

function post<T>(path: string, data: object) {
  return api<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
}

async function streamAnswer(repository: number, question: string, onDraft: (text: string) => void) {
  const response = await fetch(`/api/repositories/${repository}/exchanges`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question }),
  })
  if (!response.ok || !response.body) {
    const body = await response.json().catch(() => null)
    throw new Error(typeof body?.detail === 'string' ? body.detail : 'The API could not start an answer.')
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += value
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        const event = JSON.parse(line) as AnswerEvent
        if (event.type === 'draft') onDraft(event.text)
        if (event.type === 'answer') return event.exchange
        if (event.type === 'error') throw new Error(event.detail)
      }
    }
    throw new Error('The connection ended before the answer was saved. Please try again.')
  } finally {
    await reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Try again.'
}

function Answer({ exchange }: { exchange: Exchange }) {
  return (
    <article className="exchange">
      <div className="question">{exchange.question}</div>
      <div className="answer">
        <span className="answer-mark" aria-hidden="true"><BookOpen size={17} /></span>
        <div className="answer-content">
          <ReactMarkdown skipHtml disallowedElements={['img']} components={{ a: ({ children }) => <span>{children}</span> }}>
            {exchange.answer}
          </ReactMarkdown>
          {exchange.sources.length > 0 && (
            <div className="sources" aria-label="Cited sources">
              {exchange.sources.map(source => (
                <a key={source.number} href={source.url} target="_blank" rel="noreferrer" title={source.heading}>
                  <span>{source.number}</span>{source.path}<ExternalLink size={12} aria-hidden="true" />
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </article>
  )
}

function App() {
  const [repositories, setRepositories] = useState<Repository[]>([])
  const [selected, setSelected] = useState<Repository | null>(null)
  const [url, setUrl] = useState('')
  const [question, setQuestion] = useState('')
  const [exchanges, setExchanges] = useState<Exchange[]>([])
  const [loading, setLoading] = useState(true)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [indexing, setIndexing] = useState(false)
  const [pending, setPending] = useState('')
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [connectionError, setConnectionError] = useState(false)
  const repoInput = useRef<HTMLInputElement>(null)
  const questionInput = useRef<HTMLInputElement>(null)
  const lastExchange = useRef<HTMLDivElement>(null)
  const activeId = selected?.id

  async function loadRepositories() {
    setLoading(true)
    setError('')
    setConnectionError(false)
    try {
      const saved = await api<Repository[]>('/repositories')
      setRepositories(saved)
    } catch (error) {
      setError(errorMessage(error))
      setConnectionError(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadRepositories() }, [])

  useEffect(() => {
    if (activeId === undefined) return
    let current = true
    setHistoryLoading(true)
    api<Exchange[]>(`/repositories/${activeId}/exchanges`)
      .then(history => { if (current) setExchanges(history) })
      .catch(error => { if (current) setError(errorMessage(error)) })
      .finally(() => { if (current) setHistoryLoading(false) })
    return () => { current = false }
  }, [activeId])

  useEffect(() => {
    if (pending || exchanges.length > 0) lastExchange.current?.scrollIntoView({ block: 'nearest' })
  }, [exchanges, pending, draft])

  function select(repository: Repository) {
    if (repository.id !== activeId) {
      setHistoryLoading(true)
      setExchanges([])
      if (activeId !== undefined) setQuestion('')
    }
    setError('')
    setSelected(repository)
  }

  async function importRepository(event: FormEvent) {
    event.preventDefault()
    if (!url.trim() || indexing || pending || loading) return
    setIndexing(true)
    setError('')
    try {
      const repository = await post<Repository>('/repositories', { url: url.trim() })
      setRepositories(previous => [repository, ...previous.filter(item => item.id !== repository.id)])
      select(repository)
      setUrl('')
    } catch (error) {
      setError(errorMessage(error))
    } finally {
      setIndexing(false)
    }
  }

  async function ask(event: FormEvent) {
    event.preventDefault()
    const text = question.trim()
    if (activeId === undefined || !text || pending || indexing || historyLoading) return
    setError('')
    setPending(text)
    setQuestion('')
    try {
      const exchange = await streamAnswer(activeId, text, setDraft)
      setExchanges(previous => [...previous, exchange])
    } catch (error) {
      setQuestion(text)
      setError(errorMessage(error))
    } finally {
      setPending('')
      setDraft('')
    }
  }

  function choosePrompt(text: string) {
    setQuestion(text)
    if (selected) questionInput.current?.focus()
    else repoInput.current?.focus()
  }

  const busy = indexing || Boolean(pending)

  return (
    <div className="layout">
      <aside className="sidebar" aria-label="Repository workspace">
        <div className="brand"><span className="brand-icon"><BookOpen size={22} /></span><span>docchat<span className="period">.</span></span></div>
        <div className="repository-panel">
          <label className="side-label" htmlFor="repository-url">Import repository</label>
          <form onSubmit={importRepository} className="import-form">
            <div className="repo-input"><Link2 size={16} aria-hidden="true" />
              <input ref={repoInput} id="repository-url" type="url" value={url} onChange={event => setUrl(event.target.value)} placeholder="https://github.com/owner/repo" maxLength={300} required />
            </div>
            <button className="import-button" disabled={busy || loading}>
              {indexing ? 'Indexing documentation…' : 'Import repository'}
              {indexing ? <LoaderCircle className="spin" size={16} /> : <ArrowRight size={16} />}
            </button>
          </form>
          <div className="repository-list">
            <div className="side-label">Indexed repositories</div>
            {loading && <p className="muted" role="status">Loading repositories…</p>}
            {!loading && repositories.length === 0 && <p className="muted">No repositories yet.</p>}
            {repositories.map(repository => (
              <button key={repository.id} className="repository" aria-pressed={activeId === repository.id} onClick={() => select(repository)} disabled={busy}>
                <Github size={17} aria-hidden="true" />
                <span title={repository.name}>{repository.name}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="sidebar-foot"><FileText size={14} /> Public README and Markdown docs</div>
      </aside>

      <main className="main">
        <header className="topbar">
          <span className="breadcrumb"><BookOpen size={17} /> Documentation chat</span>
          {selected && <a className="repo-link" href={`https://github.com/${selected.name}`} target="_blank" rel="noreferrer"><Github size={16} />{selected.name}<ExternalLink size={13} /></a>}
        </header>
        <div className="workspace">
          <div className="alerts" aria-live="polite">
            {error && <div className="error" role="alert"><span>{error}</span>{connectionError && <button onClick={() => void loadRepositories()}>Reconnect</button>}</div>}
            {indexing && <div className="progress" role="status"><LoaderCircle className="spin" size={16} /> Reading and indexing the repository’s documentation.</div>}
          </div>

          {exchanges.length === 0 && !pending ? (
            <section className="welcome">
              <div className="hero">
                <div className="hero-copy">
                  <span className="hero-tag"><Command size={15} /> GitHub documentation</span>
                  <h1>{selected ? 'Ask the docs.' : 'Get answers from GitHub docs.'}</h1>
                  <p>{selected ? `${selected.document_count} ${selected.document_count === 1 ? 'document' : 'documents'} indexed at ${selected.commit_sha.slice(0, 7)}.` : 'Import a public repository and ask questions about its documentation. Each answer links to the lines it cites.'}</p>
                </div>
                <div className="hero-art" aria-hidden="true">
                  <div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="orbit orbit-three" />
                  <span className="art-card art-back"><GitBranch size={28} /></span>
                  <span className="art-card art-front"><BookOpen size={46} strokeWidth={1.2} /></span>
                  <span className="art-spark">✦</span>
                </div>
              </div>
              <div className="prompt-title">Questions to try {historyLoading && <LoaderCircle className="spin" size={15} aria-label="Loading history" />}</div>
              <div className="prompts">
                {prompts.map(({ icon: Icon, label, question }) => (
                  <button className="prompt" key={label} onClick={() => choosePrompt(question)} disabled={busy}>
                    <span className="prompt-icon"><Icon size={18} /></span><ArrowDownRight className="prompt-arrow" size={17} />
                    <strong>{label}</strong><span>{question}</span>
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <section className="conversation" aria-label="Conversation" aria-live="polite">
              {exchanges.map(exchange => <Answer key={exchange.id} exchange={exchange} />)}
              {pending && <div className="exchange">
                <div className="question">{pending}</div>
                {draft && <div className="draft">{draft}</div>}
                <div className="progress" role="status"><LoaderCircle className="spin" size={16} />{draft ? 'Writing answer…' : 'Searching the documentation…'}</div>
              </div>}
              <div ref={lastExchange} />
            </section>
          )}

          <form className="composer" onSubmit={ask}>
            <label htmlFor="question" className="sr-only">Ask a question</label>
            <div className="composer-input">
              <input ref={questionInput} id="question" value={question} onChange={event => setQuestion(event.target.value)} placeholder={selected ? 'Ask about this repository…' : 'Import a repository to ask a question'} maxLength={2000} disabled={!selected || busy} autoComplete="off" />
              <button aria-label="Send question" disabled={!selected || !question.trim() || busy || historyLoading}><ArrowUp size={19} /></button>
            </div>
          </form>
        </div>
      </main>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
