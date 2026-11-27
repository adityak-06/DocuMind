import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { askQuestion, uploadPdf } from './api.js'

const PdfPage = lazy(() => import('./PdfPage.jsx'))

function Icon({ name, size = 18 }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
  const paths = {
    file: <><path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10z"/><path d="M13 3v7h7M8 14h8M8 17h8"/></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/></>,
    chat: <><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-6.5A7.5 7.5 0 1 1 20 11.5Z"/></>,
    folder: <><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H10l2 2h6.5A2.5 2.5 0 0 1 21 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/></>,
    upload: <><path d="M12 16V4m-4 4 4-4 4 4"/><path d="M5 14v5h14v-5"/></>,
    left: <><path d="m15 18-6-6 6-6"/></>,
    right: <><path d="m9 18 6-6-6-6"/></>,
    send: <><path d="m21 3-7.2 18-3.6-7.2L3 10.2z"/><path d="M21 3 10.2 13.8"/></>,
    spark: <><path d="m12 3 1.3 5.7L19 10l-5.7 1.3L12 17l-1.3-5.7L5 10l5.7-1.3z"/><path d="m19 16 .7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7z"/></>,
    lines: <><path d="M5 6h14M5 12h14M5 18h9"/></>,
    nodes: <><circle cx="6" cy="6" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="12" cy="18" r="2"/><path d="m8 7 3 8m5-8-3 8M8 6h8"/></>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v17H6.5A2.5 2.5 0 0 0 4 22z"/><path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H12v17h5.5a2.5 2.5 0 0 1 2.5 2z"/></>,
  }
  return <svg {...common}>{paths[name] || paths.file}</svg>
}

const actions = [
  { label: 'Summarise', icon: 'lines', prompt: 'Summarise this document using the retrieved passages. Cite the supporting pages and say when the evidence is incomplete.', general: 'Summarise this topic using general knowledge: ' },
  { label: 'Extract insights', icon: 'spark', prompt: 'Extract the most important insights and findings supported by this document. Cite the relevant pages.', general: 'What are the key insights about this topic from general knowledge? ' },
  { label: 'Find patterns', icon: 'nodes', prompt: 'Find recurring themes or relationships in this document. Cite the relevant pages.', general: 'What patterns are commonly associated with this topic? ' },
]

function answerParts(text, onPage) {
  return text.split(/(\[Page\s+\d+\])/gi).map((part, index) => {
    const match = part.match(/^\[Page\s+(\d+)\]$/i)
    return match
      ? <button className="inline-citation" key={`${part}-${index}`} onClick={() => onPage(Number(match[1]))}>{part}</button>
      : <span key={index}>{part}</span>
  })
}

export default function App() {
  const [document, setDocument] = useState(null)
  const [messages, setMessages] = useState([])
  const [question, setQuestion] = useState('')
  const [uploading, setUploading] = useState(false)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState('')
  const [page, setPage] = useState(1)
  const [chatWidth, setChatWidth] = useState(390)
  const [mobilePanel, setMobilePanel] = useState('document')
  const [mode, setMode] = useState('document_only')
  const fileInput = useRef(null)
  const questionInput = useRef(null)
  const drag = useRef(null)

  useEffect(() => () => { if (document?.objectUrl) URL.revokeObjectURL(document.objectUrl) }, [document])
  useEffect(() => {
    function resize(event) {
      if (drag.current) {
        const compact = window.innerWidth <= 950
        const sideWidth = compact ? 66 : window.innerWidth <= 1120 ? 220 : 256
        const viewerMin = compact ? 280 : window.innerWidth <= 1120 ? 300 : 340
        const maxChat = Math.max(315, Math.min(560, window.innerWidth - sideWidth - viewerMin - 7))
        setChatWidth(Math.min(maxChat, Math.max(315, drag.current.width - (event.clientX - drag.current.x))))
      }
    }
    function stop() { drag.current = null }
    window.addEventListener('pointermove', resize)
    window.addEventListener('pointerup', stop)
    return () => { window.removeEventListener('pointermove', resize); window.removeEventListener('pointerup', stop) }
  }, [])

  async function handleUpload(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setError('Choose a PDF file to upload.')
      return
    }
    setError('')
    setUploading(true)
    try {
      const result = await uploadPdf(file)
      setDocument({ ...result, objectUrl: URL.createObjectURL(file) })
      setPage(1)
      setMessages([])
    } catch (cause) {
      setError(cause.message || 'The PDF could not be uploaded.')
    } finally {
      setUploading(false)
    }
  }

  async function sendQuestion(text = question) {
    const cleanQuestion = text.trim()
    if (!cleanQuestion || asking || (mode === 'document_only' && !document)) return
    setError('')
    setQuestion('')
    setMessages((current) => [...current, { role: 'user', text: cleanQuestion }])
    setAsking(true)
    try {
      const result = await askQuestion(cleanQuestion, mode, document?.document_id)
      setMessages((current) => [...current, { role: 'assistant', text: result.answer, sources: result.sources || [], model: result.model, mode: result.mode, answerBasis: result.answer_basis, retrieval: result.retrieval }])
    } catch (cause) {
      setMessages((current) => {
        const last = current[current.length - 1]
        return last?.role === 'user' && last.text === cleanQuestion ? current.slice(0, -1) : current
      })
      setQuestion(cleanQuestion)
      setError(cause.message || 'The answer could not be generated. Your question is ready to retry.')
    } finally {
      setAsking(false)
    }
  }

  function useAction(action) {
    if (action.label === 'Ask a question') {
      if (mode === 'document_only' && !document) fileInput.current?.click()
      else questionInput.current?.focus()
      return
    }
    if (mode === 'general_knowledge') {
      setQuestion(action.general)
      questionInput.current?.focus()
      return
    }
    if (!document) {
      setError('Upload a PDF before using document actions.')
      fileInput.current?.click()
      return
    }
    sendQuestion(action.prompt)
  }

  function goToPage(number) {
    if (!document || !Number.isFinite(number)) return
    setPage(Math.max(1, Math.min(document.page_count, number)))
    setMobilePanel('document')
  }

  function newConversation() {
    setMessages([])
    setError('')
    setQuestion('')
  }

  return (
    <div className="app-shell" style={{ '--chat-width': `${chatWidth}px` }}>
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Icon name="file" size={23} /><span><Icon name="search" size={12} /></span></div>
          <div className="brand-copy"><strong>DocuMind</strong><small>DOCUMENT RESEARCH</small></div>
        </div>
        <button className="new-conversation" onClick={newConversation}><span>＋</span> New conversation</button>
        <div className="side-section">
          <p className="side-label">WORKSPACE</p>
          <div className="side-current"><span className="active-rail"/><Icon name="book" size={17}/><span>Document workspace</span></div>
        </div>
        <div className="side-section document-list">
          <div className="side-heading"><p className="side-label">DOCUMENTS</p><button aria-label="Upload a PDF" title="Upload a PDF" onClick={() => fileInput.current?.click()}>＋</button></div>
          {document ? <div className="document-item"><Icon name="file" size={16}/><span title={document.filename}>{document.filename}</span><i aria-label="Ready"/></div> : <p className="side-empty">Uploaded PDFs will appear here.</p>}
        </div>
        <div className="side-section conversations">
          <p className="side-label">CONVERSATION</p>
          {messages.length ? <div className="conversation-item"><Icon name="chat" size={16}/><span title={messages.find((message) => message.role === 'user')?.text}>{messages.find((message) => message.role === 'user')?.text}</span></div> : <p className="side-empty">Your current session will appear here.</p>}
        </div>
        <div className="sidebar-footer"><span className="footer-dot"/> In-memory workspace</div>
      </aside>

      <main className={`pdf-panel ${mobilePanel === 'document' ? 'mobile-active' : ''}`}>
        <header className="panel-toolbar pdf-toolbar">
          <div className="file-title"><div className="file-icon"><Icon name="file" size={17}/></div><div><strong>{document?.filename || 'Document viewer'}</strong><small>{document ? `${document.page_count} ${document.page_count === 1 ? 'page' : 'pages'}` : 'PDF workspace'}</small></div></div>
          <div className="page-controls">
            <button aria-label="Previous page" disabled={!document || page <= 1} onClick={() => goToPage(page - 1)}><Icon name="left" size={16}/></button>
            <span>Page</span><input aria-label="Current PDF page" type="number" min="1" max={document?.page_count || 1} value={document ? page : 0} disabled={!document} onChange={(event) => goToPage(Number(event.target.value))}/>
            <span>of {document?.page_count || '—'}</span>
            <button aria-label="Next page" disabled={!document || page >= document.page_count} onClick={() => goToPage(page + 1)}><Icon name="right" size={16}/></button>
          </div>
          <button className="toolbar-upload" disabled={uploading} onClick={() => fileInput.current?.click()}><Icon name="upload" size={16}/><span>{uploading ? 'Uploading…' : 'Upload PDF'}</span></button>
        </header>
        <div className="pdf-canvas">
          {document ? <Suspense fallback={<div className="pdf-loading"><span className="spinner"/> Loading PDF viewer…</div>}><PdfPage url={document.objectUrl} pageNumber={page}/></Suspense> : (
            <div className="empty-document"><div className="empty-file-mark"><Icon name="file" size={31}/><span/></div><h1>Your document workspace</h1><p>Upload a PDF to read it here and ask questions grounded in its pages.</p><button className="primary-button" onClick={() => fileInput.current?.click()} disabled={uploading}><Icon name="upload" size={17}/>{uploading ? 'Preparing document…' : 'Choose a PDF'}</button><small>PDF files with extractable text</small></div>
          )}
        </div>
      </main>

      <div className="resize-divider" role="separator" aria-label="Resize document and chat panels" aria-orientation="vertical" onPointerDown={(event) => { drag.current = { x: event.clientX, width: chatWidth }; event.currentTarget.setPointerCapture(event.pointerId) }}><span/></div>

      <section className={`chat-panel ${mobilePanel === 'chat' ? 'mobile-active' : ''}`}>
        <header className="panel-toolbar chat-toolbar"><div><p className="eyebrow">DOCUMIND ASSISTANT</p><h2>{mode === 'general_knowledge' || (mode === 'adaptive' && !document) ? 'Ask a question' : 'Ask your document'}</h2></div><label className="mode-control"><span className="sr-only">Answer mode</span><select aria-label="Answer mode" value={mode} onChange={(event) => { setMode(event.target.value); setError('') }}><option value="document_only">Document Only</option><option value="general_knowledge">General Knowledge</option><option value="adaptive">Adaptive</option></select></label></header>
        <div className="mobile-switch" role="tablist" aria-label="Workspace view"><button className={mobilePanel === 'document' ? 'selected' : ''} onClick={() => setMobilePanel('document')}>Document</button><button className={mobilePanel === 'chat' ? 'selected' : ''} onClick={() => setMobilePanel('chat')}>AI chat</button></div>
        <div className="chat-scroll" aria-live="polite">
          {messages.length === 0 ? (
            <div className="welcome-state"><div className="welcome-mark"><Icon name="search" size={22}/></div><p className="welcome-kicker">{document ? 'DOCUMENT READY' : 'READY TO RESEARCH'}</p><h3>{document ? 'What would you like to explore?' : 'Start a research session'}</h3><p className="welcome-description">{mode === 'general_knowledge' ? 'General answers use Gemini without searching or citing your PDF.' : document ? <>Answers use <strong>{document.filename}</strong> according to the selected mode.</> : mode === 'adaptive' ? 'Adaptive can answer general questions now, or cite a PDF after you upload one.' : 'Upload a PDF for answers grounded in its pages.'}</p><div className="suggested-actions">{actions.map((action) => <button key={action.label} onClick={() => useAction(action)} disabled={asking}><Icon name={action.icon} size={17}/><span>{action.label}</span><Icon name="right" size={15}/></button>)}<button onClick={() => useAction({ label: 'Ask a question' })}><Icon name="chat" size={17}/><span>Ask a question</span><Icon name="right" size={15}/></button></div></div>
          ) : <div className="message-list">{messages.map((message, index) => message.role === 'user' ? <div className="user-turn" key={index}><span className="turn-label">YOU</span><p>{message.text}</p></div> : <article className="assistant-turn" key={index}><div className="assistant-label"><span className="assistant-dot"><Icon name="search" size={13}/></span><span>DOCUMIND</span><span className="answer-basis">{message.answerBasis === 'document' ? (message.mode === 'adaptive' ? 'Adaptive · document evidence' : 'From your document') : (message.mode === 'adaptive' ? 'Adaptive · general knowledge' : 'General knowledge')}</span></div><div className="answer-copy">{answerParts(message.text, goToPage)}</div>{message.retrieval?.decision && <p className="routing-note">{message.retrieval.decision}</p>}{message.sources?.length > 0 && <div className="sources"><div className="sources-heading"><span>SUPPORTING PASSAGES</span><span>{message.sources.length} {message.sources.length === 1 ? 'source' : 'sources'}</span></div>{message.sources.map((source, sourceIndex) => <div className="source-card" key={`${source.source_id}-${sourceIndex}`}><button className="source-page" onClick={() => goToPage(source.page_number)}><Icon name="file" size={13}/> p. {source.page_number}</button><p>{source.text}</p></div>)}</div>}</article>)}</div>}
          {asking && <div className="pending-answer"><span className="spinner"/>{mode === 'general_knowledge' ? 'Preparing a general answer…' : mode === 'adaptive' ? 'Checking the question mode and preparing an answer…' : 'Searching the document and preparing an answer…'}</div>}
        </div>
        {error && <div className="error-banner" role="alert"><strong>Something went wrong</strong><span>{error}</span></div>}
        <form className="composer" onSubmit={(event) => { event.preventDefault(); sendQuestion() }}>
          <label className="sr-only" htmlFor="question-input">{mode === 'general_knowledge' ? 'Ask a general question' : mode === 'adaptive' && !document ? 'Ask a general or document-specific question' : 'Ask a question about your document'}</label>
          <textarea ref={questionInput} id="question-input" rows="2" value={question} onChange={(event) => setQuestion(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); sendQuestion() } }} placeholder={mode === 'general_knowledge' ? 'Ask a general question…' : mode === 'adaptive' && !document ? 'Ask a general or document-specific question…' : document ? 'Ask a question about this PDF…' : 'Upload a PDF to ask about it'} disabled={(mode === 'document_only' && !document) || asking}/>
          <div className="composer-footer"><span>{mode === 'general_knowledge' ? 'No document search or citations · Enter to send' : mode === 'adaptive' ? 'Adaptive routing · Enter to send' : 'Document evidence only · Enter to send'}</span><button type="submit" aria-label="Send question" disabled={(mode === 'document_only' && !document) || !question.trim() || asking}><Icon name="send" size={16}/></button></div>
        </form>
      </section>
      <input ref={fileInput} className="sr-only" type="file" accept="application/pdf,.pdf" onChange={handleUpload}/>
      <div className="mobile-view-tabs"><button className={mobilePanel === 'document' ? 'selected' : ''} onClick={() => setMobilePanel('document')}><Icon name="file"/> Document</button><button className={mobilePanel === 'chat' ? 'selected' : ''} onClick={() => setMobilePanel('chat')}><Icon name="chat"/> AI chat</button></div>
    </div>
  )
}
