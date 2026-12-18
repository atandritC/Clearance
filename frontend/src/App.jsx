import { forwardRef, useEffect, useMemo, useRef, useState } from 'react'
import './App.css'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')

const startQuestions = [
  'How do I request time off?',
  'What should I do if my VPN is not connecting?',
  'How do I report a workplace concern?',
]

const iconPaths = {
  sparkle: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z"/></>,
  search: <><circle cx="10.8" cy="10.8" r="6.5"/><path d="m16 16 4.5 4.5"/></>,
  book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z"/><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20M8 7h8M8 10h8"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></>,
  arrow: <><path d="M12 19V5M6 11l6-6 6 6"/></>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></>,
  moon: <path d="M20.8 14.2A8.5 8.5 0 0 1 9.8 3.2 8.8 8.8 0 1 0 20.8 14.2Z"/>,
  menu: <><path d="M4 7h16M4 12h16M4 17h16"/></>,
  close: <><path d="m6 6 12 12M18 6 6 18"/></>,
  down: <path d="m7 10 5 5 5-5"/>,
  file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></>,
  shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></>,
  chevron: <path d="m9 18 6-6-6-6"/>,
}

function Icon({ name, size = 18, className = '' }) {
  return <svg aria-hidden="true" className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{iconPaths[name]}</svg>
}

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(typeof body.detail === 'string' ? body.detail : 'The request could not be completed.')
  return body
}

function messageForError(error) {
  return error instanceof TypeError
    ? 'Clearance could not reach the API. Make sure the backend is running and try again.'
    : error?.message || 'Something went wrong. Please try again.'
}

function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem('clearance-theme-mode') || 'system')
  const [systemTheme, setSystemTheme] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
  const [users, setUsers] = useState([])
  const [identity, setIdentity] = useState(null)
  const [view, setView] = useState('ask')
  const [menuOpen, setMenuOpen] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [question, setQuestion] = useState('')
  const [allowTicket, setAllowTicket] = useState(false)
  const [messages, setMessages] = useState([])
  const [busy, setBusy] = useState(false)
  const [bannerError, setBannerError] = useState('')
  const inputRef = useRef(null)
  const chatEndRef = useRef(null)
  const activeTheme = theme === 'system' ? systemTheme : theme

  useEffect(() => {
    const preference = window.matchMedia('(prefers-color-scheme: dark)')
    const updateSystemTheme = (event) => setSystemTheme(event.matches ? 'dark' : 'light')
    preference.addEventListener('change', updateSystemTheme)
    return () => preference.removeEventListener('change', updateSystemTheme)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = activeTheme
    localStorage.setItem('clearance-theme-mode', theme)
  }, [activeTheme, theme])

  useEffect(() => {
    let alive = true
    apiRequest('/demo/users').then((demoUsers) => {
      if (!alive) return
      setUsers(demoUsers)
      const storedId = Number(localStorage.getItem('clearance-demo-user'))
      const selected = demoUsers.find((user) => user.id === storedId)
        || demoUsers.find((user) => user.display_name === 'Mikasa Ackerman')
        || demoUsers[0]
      if (selected) setIdentity(selected)
    }).catch(() => {})
    return () => { alive = false }
  }, [])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, busy])

  useEffect(() => {
    function onShortcut(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setView('ask')
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onShortcut)
    return () => window.removeEventListener('keydown', onShortcut)
  }, [])

  const sources = useMemo(() => {
    const byChunk = new Map()
    messages.forEach((message) => (message.response?.citations || []).forEach((citation) => {
      byChunk.set(citation.chunk_id, citation)
    }))
    return [...byChunk.values()]
  }, [messages])
  const requests = useMemo(() => messages.flatMap((message) => (message.response?.tool_results || [])
    .flatMap((result) => {
      if (result.tool_name === 'create_it_ticket' && result.data?.ticket_number) {
        return [{ ...result.data, question: message.question, result_id: result.result_id }]
      }
      if (result.tool_name === 'list_my_it_tickets' && Array.isArray(result.data?.tickets)) {
        return result.data.tickets.map((ticket) => ({ ...ticket, question: message.question, result_id: `${result.result_id}-${ticket.ticket_number}` }))
      }
      return []
    })), [messages])
  const initials = (identity?.display_name || 'C').split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()
  const pageTitle = view === 'ask' ? 'Ask Clearance' : view === 'sources' ? 'Sources' : 'My requests'

  async function submitQuestion(value = question) {
    const clean = value.trim()
    if (clean.length < 3 || busy) return
    if (!identity) {
      setBannerError('The demo account list is unavailable. Start the API and try again.')
      return
    }
    const submittedAt = new Date().toISOString()
    setQuestion('')
    setBannerError('')
    setBusy(true)
    setView('ask')
    setMessages((current) => [...current, { question: clean, submittedAt }])
    try {
      const response = await apiRequest('/demo/ask', {
        method: 'POST',
        headers: { 'X-Demo-User-ID': String(identity.id) },
        body: JSON.stringify({ question: clean, confirm_actions: allowTicket }),
      })
      setMessages((current) => current.map((item) => item.submittedAt === submittedAt ? { ...item, response } : item))
    } catch (error) {
      const reason = messageForError(error)
      setMessages((current) => current.map((item) => item.submittedAt === submittedAt ? { ...item, error: reason } : item))
    } finally {
      setBusy(false)
      setAllowTicket(false)
      inputRef.current?.focus()
    }
  }

  function chooseDemo(userId) {
    const next = users.find((user) => user.id === Number(userId))
    if (!next) return
    setIdentity(next)
    setMessages([])
    localStorage.setItem('clearance-demo-user', String(next.id))
    setMenuOpen(false)
    setMobileNavOpen(false)
  }

  return <div className="app-shell">
    <aside className={`sidebar ${mobileNavOpen ? 'sidebar-open' : ''}`}>
      <div className="brand-lockup"><span className="brand-mark" aria-hidden="true">C</span><span className="brand-word">clearance</span><button className="icon-button mobile-close" aria-label="Close menu" onClick={() => setMobileNavOpen(false)}><Icon name="close" /></button></div>
      <button className="sidebar-search" onClick={() => { setView('ask'); inputRef.current?.focus(); setMobileNavOpen(false) }}><Icon name="search" size={16} /><span>Search your workspace</span><kbd>⌘ K</kbd></button>
      <div className="nav-label">Workspace</div>
      <nav className="main-nav" aria-label="Main navigation">
        <NavButton active={view === 'ask'} icon="sparkle" onClick={() => { setView('ask'); setMobileNavOpen(false) }}>Ask Clearance</NavButton>
        <NavButton active={view === 'sources'} icon="book" onClick={() => { setView('sources'); setMobileNavOpen(false) }}>Sources</NavButton>
        <NavButton active={view === 'requests'} icon="clock" onClick={() => { setView('requests'); setMobileNavOpen(false) }}>My requests</NavButton>
      </nav>
      <div className="sidebar-bottom">
        <div className="privacy-note"><Icon name="shield" size={17} /><span>Answers follow this demo identity’s access rules.</span></div>
        <button className="profile-button" onClick={() => setMenuOpen((open) => !open)} aria-expanded={menuOpen}>
          <Avatar initials={initials} /><span className="profile-copy"><strong>{identity?.display_name || 'Choose a demo identity'}</strong><small>{identity?.department || 'Select a fictional employee'}</small></span><Icon name="down" size={15} />
        </button>
        {menuOpen && <div className="profile-menu">
          <div className="menu-heading">Viewing as</div>
          <label className="select-wrap"><span className="sr-only">Choose demo account</span><select value={identity?.id || ''} onChange={(event) => chooseDemo(event.target.value)}>{users.map((user) => <option key={user.id} value={user.id}>{user.display_name} · {user.role.replaceAll('_', ' ')}</option>)}</select><Icon name="down" size={15} /></label>
        </div>}
      </div>
    </aside>
    {mobileNavOpen && <button className="nav-backdrop" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}

    <main className="main-area">
      <header className="topbar">
        <div className="topbar-leading"><button className="icon-button mobile-menu" aria-label="Open menu" onClick={() => setMobileNavOpen(true)}><Icon name="menu" /></button><div className="breadcrumbs"><span>Workspace</span><Icon name="chevron" size={14} /><strong>{pageTitle}</strong></div></div>
        <div className="topbar-actions"><span className="demo-badge"><span />Demo identity</span><button className="icon-button theme-toggle" aria-label={`Switch to ${activeTheme === 'light' ? 'dark' : 'light'} theme`} title={`Using ${theme === 'system' ? 'system' : 'manual'} theme`} onClick={() => setTheme(activeTheme === 'light' ? 'dark' : 'light')}><Icon name={activeTheme === 'light' ? 'moon' : 'sun'} size={18} /></button><button className="top-profile" aria-label="Open account menu" onClick={() => { setMenuOpen((open) => !open); if (window.innerWidth <= 700) setMobileNavOpen(true) }}><Avatar initials={initials} /></button></div>
      </header>

      <div className={`content-area ${view === 'ask' ? 'chat-view' : 'section-view'}`}>
        {view === 'ask' && <>
          {messages.length === 0 ? <Welcome identity={identity} onAsk={submitQuestion} /> : <Chat messages={messages} busy={busy} endRef={chatEndRef} />}
          {bannerError && <div className="error-banner" role="alert">{bannerError}</div>}
          <Composer ref={inputRef} question={question} setQuestion={setQuestion} busy={busy} allowTicket={allowTicket} setAllowTicket={setAllowTicket} onSubmit={() => submitQuestion()} />
          <p className="footnote">Clearance uses sources allowed for the selected demo identity. Check each citation for details.</p>
        </>}
        {view === 'sources' && <SourcesView sources={sources} onBack={() => setView('ask')} />}
        {view === 'requests' && <RequestsView results={requests} onAsk={() => setView('ask')} />}
      </div>
      <nav className="mobile-tabbar" aria-label="Mobile navigation"><NavButton active={view === 'ask'} icon="sparkle" onClick={() => setView('ask')}>Ask</NavButton><NavButton active={view === 'sources'} icon="book" onClick={() => setView('sources')}>Sources</NavButton><NavButton active={view === 'requests'} icon="clock" onClick={() => setView('requests')}>Requests</NavButton></nav>
    </main>


  </div>
}

function NavButton({ active, icon, onClick, children }) {
  return <button className={`nav-item ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined} onClick={onClick}><Icon name={icon} size={18} /><span>{children}</span>{active && <span className="active-indicator" />}</button>
}

function Avatar({ initials }) {
  return <span className="avatar" aria-hidden="true">{initials}</span>
}

function Welcome({ identity, onAsk }) {
  return <section className="welcome-section">
    <div className="welcome-copy"><p className="eyebrow"><Icon name="sparkle" size={14} /> Your company,</p><h1>within reach.</h1><p className="welcome-subtitle">Ask a question. Get a clear answer with its sources.</p>{identity && <div className="welcome-context"><span className="context-dot" /> Answers are shaped by your {identity.department} access</div>}</div>
    <div className="welcome-illustration" aria-hidden="true"><div className="orb orb-one"/><div className="orb orb-two"/><div className="orbit-ring"/><div className="illustration-card card-back"><span/><i/><i/></div><div className="illustration-card card-front"><b>C</b><span/><i/><i/></div><div className="illustration-spark">✳</div></div>
    <div className="starter-block"><div className="section-heading"><span>Try asking</span><span className="heading-rule"/></div><div className="starter-list">{startQuestions.map((starter) => <button className="starter-card" key={starter} onClick={() => onAsk(starter)}><span className="starter-icon"><Icon name="sparkle" size={16}/></span><span>{starter}</span><Icon className="starter-arrow" name="arrow" size={16}/></button>)}</div></div>
    <div className="welcome-bottom"><span><Icon name="shield" size={15}/> Permission-aware answers</span><span>Fictional company workspace</span></div>
  </section>
}

function Chat({ messages, busy, endRef }) {
  return <div className="chat-thread" aria-live="polite"><div className="thread-heading"><p className="eyebrow">Your conversation</p><h1>Ask Clearance</h1><p>Answers include only sources available to your account.</p></div>{messages.map((message) => <article className="conversation-turn" key={message.submittedAt}><div className="question-row"><Avatar initials="You"/><div><span className="message-label">You</span><p>{message.question}</p></div></div><div className="answer-row"><div className="assistant-mark"><Icon name="sparkle" size={18}/></div><div className="answer-content"><span className="message-label">Clearance</span>{message.error ? <p className="inline-error" role="alert">{message.error}</p> : message.response && <><p className="answer-text">{message.response.answer}</p>{message.response.abstained && <p className="abstention-note">Try asking with more detail, or contact the team that owns this topic.</p>}{message.response.citations?.length > 0 && <div className="citation-list"><div className="citation-heading"><Icon name="book" size={15}/><span>Sources used</span></div>{message.response.citations.map((citation) => <details className="citation-card" key={`${citation.chunk_id}-${citation.version}`}><summary><span className="source-icon"><Icon name="file" size={15}/></span><span className="citation-copy"><strong>{citation.title}</strong><small>{citation.document_id} · v{citation.version} · {citation.department}</small></span><span className="source-tag">{citation.access_level || 'Source'}</span><Icon name="down" size={15}/></summary><div className="citation-excerpt">{citation.excerpt}</div><div className="citation-meta">Effective {citation.effective_date}{citation.chunk_index !== undefined && ` · Section ${citation.chunk_index + 1}`}</div></details>)}</div>}{message.response.tool_results?.map((result) => <ToolResult key={result.result_id} result={result}/>)}</>}</div></div></article>)}{busy && <div className="answer-row loading-row"><div className="assistant-mark"><Icon name="sparkle" size={18}/></div><div><span className="message-label">Clearance</span><p className="thinking"><span/><span/><span/> Finding an answer and checking its sources</p></div></div>}<div ref={endRef}/></div>
}

function ToolResult({ result }) {
  const data = result.data || {}
  if (Array.isArray(data.tickets)) return <div className="tool-result"><div className="tool-result-heading"><span className="tool-result-icon"><Icon name="clock" size={16}/></span><div><strong>Your recent IT requests</strong><small>Information from your account</small></div></div>{data.tickets.length ? data.tickets.map((ticket) => <div className="ticket-row" key={ticket.ticket_number}><span><b>{ticket.ticket_number}</b><small>{ticket.title}</small></span><span className={`status-pill status-${ticket.status}`}>{ticket.status}</span></div>) : <p className="tool-empty">You don’t have any IT requests yet.</p>}</div>
  if (data.ticket_number) return <div className="tool-result"><div className="tool-result-heading"><span className="tool-result-icon"><Icon name="shield" size={16}/></span><div><strong>IT request created</strong><small>{data.ticket_number}</small></div></div><div className="ticket-created-details"><b>{data.title}</b><span className={`status-pill status-${data.status}`}>{data.status}</span><span>{data.priority} priority</span></div></div>
  if (data.annual_days_remaining !== undefined) return <div className="tool-result balance-result"><div className="tool-result-heading"><span className="tool-result-icon"><Icon name="clock" size={16}/></span><div><strong>Your leave balance</strong><small>As of {data.as_of}</small></div></div><div className="balance-stats"><div><strong>{data.annual_days_remaining}</strong><span>annual days left</span></div><div><strong>{data.sick_days_remaining}</strong><span>sick days left</span></div></div></div>
  return null
}

const Composer = forwardRef(function Composer({ question, setQuestion, busy, allowTicket, setAllowTicket, onSubmit }, ref) {
  function onKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); onSubmit() }
  }
  return <form className="composer-wrap" onSubmit={(event) => { event.preventDefault(); onSubmit() }}><label className="sr-only" htmlFor="question-input">Ask a question</label><textarea ref={ref} id="question-input" rows="2" maxLength={500} value={question} onChange={(event) => setQuestion(event.target.value)} onKeyDown={onKeyDown} placeholder="Ask anything about your company…" disabled={busy}/><div className="composer-toolbar"><label className={`action-confirm ${allowTicket ? 'checked' : ''}`}><input type="checkbox" checked={allowTicket} onChange={(event) => setAllowTicket(event.target.checked)}/><span className="custom-check">{allowTicket ? '✓' : ''}</span><span>Allow creating an IT request</span><span className="confirm-info" title="Only needed when you ask Clearance to create an IT request.">i</span></label><div className="composer-controls"><span className="keyboard-hint">Enter to send · Shift + Enter for a new line</span><button className="send-button" aria-label="Send question" disabled={question.trim().length < 3 || busy}>{busy ? <span className="spinner"/> : <Icon name="arrow" size={18}/>}</button></div></div></form>
})

function SourcesView({ sources, onBack }) {
  return <section className="library-view"><div className="page-intro"><p className="eyebrow">Your workspace</p><h1>Sources</h1><p>Reference material shown in answers during this session.</p></div>{sources.length ? <div className="source-grid">{sources.map((source) => <article className="library-card" key={`${source.chunk_id}-${source.version}`}><div className="library-card-icon"><Icon name="file" size={18}/></div><div className="library-card-content"><span className="doc-id">{source.document_id} · Version {source.version}</span><h2>{source.title}</h2><p>{source.excerpt}</p><div className="library-card-footer"><span>{source.department}</span><span>Effective {source.effective_date}</span></div></div></article>)}</div> : <EmptyState icon="book" title="Sources will appear here" description="When Clearance answers a question, you can review the documents it used." action="Ask a question" onAction={onBack}/>}</section>
}

function RequestsView({ results, onAsk }) {
  return <section className="library-view"><div className="page-intro"><p className="eyebrow">Your activity</p><h1>My requests</h1><p>IT requests created or looked up through Clearance.</p></div>{results.length ? <div className="request-list">{results.map((result) => <article className="request-card" key={result.result_id}><div className="request-icon"><Icon name="clock" size={18}/></div><div className="request-main"><span className="doc-id">{result.ticket_number || 'Recent IT request'}</span><h2>{result.title || result.question}</h2><p>{result.description || `Opened through your Clearance session · ${result.priority || 'standard'} priority`}</p></div><span className={`status-pill status-${result.status || 'open'}`}>{result.status || 'open'}</span></article>)}</div> : <EmptyState icon="clock" title="No requests in this session" description="Ask Clearance to show your recent tickets or create an IT request. Ticket creation requires your confirmation." action="Ask Clearance" onAction={onAsk}/>}</section>
}


function EmptyState({ icon, title, description, action, onAction }) {
  return <div className="empty-state"><span className="empty-icon"><Icon name={icon} size={22}/></span><h2>{title}</h2><p>{description}</p><button className="secondary-button" onClick={onAction}>{action}<Icon name="chevron" size={15}/></button></div>
}

export default App
