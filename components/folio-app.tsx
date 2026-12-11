"use client";

import {
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { readDocument } from "@/lib/documents";
import { searchDocuments } from "@/lib/retrieval";
import {
  createLocalAccount,
  loadDocuments,
  removeDocument,
  saveDocument,
  unlockLocalAccount,
} from "@/lib/storage";
import type { ChatCitation, ChatMessage, DocumentPayload, LocalSession } from "@/lib/types";

type IconName = "sparkles" | "upload" | "search" | "message" | "file" | "shield" | "plus" | "trash" | "arrow" | "lock" | "logout" | "check" | "chevron" | "refresh" | "quote" | "close";

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const shapes: Record<IconName, ReactNode> = {
    sparkles: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z"/><path d="m19 14 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14Z"/></>,
    upload: <><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M20 16.5v2A1.5 1.5 0 0 1 18.5 20h-13A1.5 1.5 0 0 1 4 18.5v-2"/></>,
    search: <><circle cx="10.8" cy="10.8" r="6.6"/><path d="m16 16 4.3 4.3"/></>,
    message: <><path d="M20 11.5a7.5 7.5 0 0 1-8 7.5 8.6 8.6 0 0 1-3.7-.8L4 20l1.2-3.4A7.1 7.1 0 0 1 4 12.5 7.5 7.5 0 0 1 12 5a7.5 7.5 0 0 1 8 6.5Z"/><path d="M8 12h8M8 15h5"/></>,
    file: <><path d="M7 3.8h6.8L19 9v11.2a1.8 1.8 0 0 1-1.8 1.8H7a2 2 0 0 1-2-2V5.8a2 2 0 0 1 2-2Z"/><path d="M13 4v5h5M8.5 14h7M8.5 17.5h7"/></>,
    shield: <><path d="M12 3 20 6v5.4c0 5-3.4 8.1-8 9.6-4.6-1.5-8-4.6-8-9.6V6l8-3Z"/><path d="m8.5 12.2 2.2 2.2 4.8-5"/></>,
    plus: <><path d="M12 5v14M5 12h14"/></>,
    trash: <><path d="M4 7h16M9 7V4h6v3M7 7l.8 13h8.4L17 7M10 11v5m4-5v5"/></>,
    arrow: <><path d="M4 12h15M13 6l6 6-6 6"/></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3M12 14v3"/></>,
    logout: <><path d="M10 5H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4M14 16l4-4-4-4M18 12H9"/></>,
    check: <path d="m5 12 4.5 4.5L19 7"/>,
    chevron: <path d="m7 10 5 5 5-5"/>,
    refresh: <><path d="M20 7v5h-5"/><path d="M19 12a7 7 0 1 1-2-4.9L20 12"/></>,
    quote: <><path d="M5 11h6v7H4v-5c0-4.2 1.7-6.7 5-8M14 11h6v7h-7v-5c0-4.2 1.7-6.7 5-8"/></>,
    close: <><path d="m6 6 12 12M18 6 6 18"/></>,
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{shapes[name]}</svg>;
}

function BrandMark() {
  return <span className="brand-mark"><svg aria-hidden="true" viewBox="0 0 36 36"><path d="M18 2.5 31.4 10v16L18 33.5 4.6 26V10L18 2.5Z" fill="currentColor"/><path d="m10.5 18 4.2 4.2 10.8-11" fill="none" stroke="#fffaf2" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"/></svg></span>;
}

function formatBytes(bytes: number): string {
  return bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1_000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}

export default function FolioApp() {
  const [session, setSession] = useState<LocalSession | null>(null);
  const [documents, setDocuments] = useState<DocumentPayload[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeDocumentId, setActiveDocumentId] = useState<string | null>(null);
  const [citationFocus, setCitationFocus] = useState<ChatCitation | null>(null);
  const [authMode, setAuthMode] = useState<"signup" | "login">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [useModel, setUseModel] = useState(false);
  const [modelConfigured, setModelConfigured] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [mobileSourcesOpen, setMobileSourcesOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const chatEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/health").then((response) => response.ok ? response.json() : null)
      .then((health: { modelConfigured?: boolean } | null) => setModelConfigured(Boolean(health?.modelConfigured)))
      .catch(() => setModelConfigured(false));
  }, []);

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (password.length < 8) throw new Error("Use a password with at least 8 characters.");
      const nextSession = authMode === "signup"
        ? await createLocalAccount(email, password)
        : await unlockLocalAccount(email, password);
      setSession(nextSession);
      setDocuments(await loadDocuments(nextSession));
      setMessages([]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not open your private workspace.");
    } finally {
      setBusy(false);
    }
  }

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!session || !files.length) return;
    setError("");
    setUploading(true);
    let added = 0;
    let replaced = 0;
    const failures: string[] = [];
    for (const file of files) {
      try {
        const parsed = await readDocument(file);
        const previous = documents.find((document) => document.name.trim().toLocaleLowerCase() === file.name.trim().toLocaleLowerCase());
        const next: DocumentPayload = previous
          ? { ...parsed, id: previous.id, version: previous.version + 1 }
          : parsed;
        await saveDocument(session, next);
        setDocuments((current) => [next, ...current.filter((document) => document.id !== next.id)].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)));
        if (previous) {
          replaced += 1;
          setMessages([]);
          setCitationFocus(null);
        } else added += 1;
      } catch (cause) {
        failures.push(`${file.name}: ${cause instanceof Error ? cause.message : "Could not read this file."}`);
      }
    }
    setUploading(false);
    if (added || replaced) {
      setNotice(`${added ? `${added} document${added === 1 ? "" : "s"} added` : ""}${added && replaced ? " · " : ""}${replaced ? `${replaced} newer version${replaced === 1 ? "" : "s"} replaced` : ""}.`);
      window.setTimeout(() => setNotice(""), 5000);
    }
    if (failures.length) setError(failures.join(" "));
  }

  async function handleRemoveDocument(document: DocumentPayload) {
    if (!session) return;
    const confirmed = window.confirm(`Delete “${document.name}” and its encrypted local copy? This also clears the current chat.`);
    if (!confirmed) return;
    try {
      await removeDocument(document.id);
      setDocuments((current) => current.filter((item) => item.id !== document.id));
      setMessages([]);
      setCitationFocus(null);
      if (activeDocumentId === document.id) setActiveDocumentId(null);
      setNotice("Document and chat references deleted from this browser.");
      window.setTimeout(() => setNotice(""), 5000);
    } catch {
      setError("That document could not be deleted. Please try again.");
    }
  }

  async function askQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const prompt = question.trim();
    if (!prompt || !session || !documents.length || busy) return;
    setQuestion("");
    setError("");
    const userMessage: ChatMessage = { id: crypto.randomUUID(), role: "user", content: prompt, createdAt: new Date().toISOString() };
    setMessages((current) => [...current, userMessage]);
    setBusy(true);
    try {
      const passages = searchDocuments(prompt, documents, 6);
      if (!passages.length) {
        setMessages((current) => [...current, {
          id: crypto.randomUUID(), role: "assistant", mode: "local",
          content: "I couldn’t find a relevant passage in your current documents. Try different wording or add a source that covers this question.",
          citations: [], createdAt: new Date().toISOString(),
        }]);
        setBusy(false);
        return;
      }
      const response = await fetch("/api/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: prompt, passages, useModel }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "The answer service could not complete this question.");
      const assistantMessage: ChatMessage = {
        id: crypto.randomUUID(), role: "assistant", content: result.answer,
        citations: Array.isArray(result.citations) ? result.citations : [],
        mode: result.mode === "ai" ? "ai" : "local", createdAt: new Date().toISOString(),
      };
      setMessages((current) => [...current, assistantMessage]);
    } catch (cause) {
      setMessages((current) => [...current, {
        id: crypto.randomUUID(), role: "assistant", mode: "local",
        content: cause instanceof Error ? cause.message : "The answer service could not complete this question.",
        citations: [], createdAt: new Date().toISOString(),
      }]);
    } finally {
      setBusy(false);
    }
  }

  function signOut() {
    setSession(null);
    setDocuments([]);
    setMessages([]);
    setQuestion("");
    setCitationFocus(null);
    setEmail("");
    setPassword("");
  }

  const activeDocument = documents.find((document) => document.id === activeDocumentId) ?? null;
  const focusedDocument = citationFocus ? documents.find((document) => document.id === citationFocus.documentId) ?? null : activeDocument;

  if (!session) {
    return (
      <main className="auth-screen">
        <div className="auth-left soft-grid">
          <div className="auth-brand"><BrandMark /><span>Folio<span className="brand-by">by ViralLens</span></span></div>
          <div className="auth-story">
            <div className="eyebrow"><span className="eyebrow-dot" />A clearer way to find what matters</div>
            <h1>Your documents,<br/><em>in conversation.</em></h1>
            <p>Ask a question. Get a grounded answer with the exact source beside it.</p>
            <div className="auth-proof">
              <div className="proof-icon"><Icon name="shield" size={20}/></div>
              <div><strong>Private by design</strong><span>Your files stay encrypted in this browser.</span></div>
            </div>
            <div className="auth-decor" aria-hidden="true"><div className="decor-paper decor-paper-one"><span className="paper-dot"/><i/><i/><i/><i/></div><div className="decor-paper decor-paper-two"><span className="paper-pill"/> <i/><i/><i/><b/></div><div className="decor-orbit"/></div>
          </div>
          <div className="auth-footer"><span>FOLIO · DOCUMENT INTELLIGENCE</span><span>BUILT FOR WHAT YOU NEED TO KNOW</span></div>
        </div>
        <section className="auth-panel">
          <div className="auth-panel-top"><span>YOUR PRIVATE WORKSPACE</span><span className="secure-label"><Icon name="lock" size={13}/> END-TO-END LOCAL ENCRYPTION</span></div>
          <div className="auth-form-wrap">
            <div className="auth-mobile-brand"><BrandMark/>Folio</div>
            <div className="auth-heading"><span className="small-caps">{authMode === "signup" ? "GET STARTED" : "WELCOME BACK"}</span><h2>{authMode === "signup" ? "Create your workspace" : "Unlock your workspace"}</h2><p>{authMode === "signup" ? "Your account and documents are kept on this device." : "Enter the email and password for this browser."}</p></div>
            <form className="auth-form" onSubmit={submitAuth}>
              <label htmlFor="email">Email address</label>
              <input id="email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} required/>
              <label htmlFor="password">Password</label>
              <input id="password" type="password" autoComplete={authMode === "signup" ? "new-password" : "current-password"} placeholder="At least 8 characters" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} required/>
              <div className="form-hint"><Icon name="lock" size={13}/> Used to unlock your local vault. It is never sent to a server.</div>
              {error && <div className="form-error" role="alert">{error}</div>}
              <button className="primary-button auth-submit" type="submit" disabled={busy}>{busy ? <span className="spinner"/> : null}{authMode === "signup" ? "Create workspace" : "Unlock workspace"}<Icon name="arrow" size={16}/></button>
            </form>
            <div className="auth-switch">{authMode === "signup" ? "Already have a workspace on this device?" : "New to Folio?"}<button onClick={() => { setAuthMode(authMode === "signup" ? "login" : "signup"); setError(""); }}>{authMode === "signup" ? "Sign in" : "Create an account"}</button></div>
            <div className="auth-note"><div className="auth-note-line"/><p>Folio runs locally first. Creating an account does not send your documents anywhere.</p><div className="auth-note-line"/></div>
          </div>
          <footer className="auth-panel-footer"><span>© 2026 FOLIO</span><span>YOUR WORKSPACE STAYS YOURS</span></footer>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand"><BrandMark/><div>Folio<span>by ViralLens</span></div><button className="sidebar-collapse" aria-label="Hide source panel" onClick={() => setMobileSourcesOpen(false)}><Icon name="chevron" size={15}/></button></div>
        <div className="workspace-picker"><div className="workspace-avatar">{session.email.charAt(0).toUpperCase()}</div><div className="workspace-copy"><strong>My workspace</strong><span>Personal vault</span></div><Icon name="chevron" size={15}/></div>
        <div className="sidebar-section-label">WORKSPACE</div>
        <button className="side-link side-link-active"><span className="side-icon"><Icon name="message" size={17}/></span>Ask your documents<span className="side-count">{messages.length ? Math.floor(messages.length / 2) : "⌘ K"}</span></button>
        <div className="documents-heading"><span>YOUR SOURCES</span><button className="icon-button tiny" aria-label="Add documents" onClick={() => fileInput.current?.click()}><Icon name="plus" size={17}/></button></div>
        <div className="source-list scrollbar-thin">
          {documents.length ? documents.map((document) => (
            <button key={document.id} className={`source-item ${activeDocumentId === document.id ? "source-item-active" : ""}`} onClick={() => { setActiveDocumentId(document.id); setCitationFocus(null); }} title={document.name}>
              <span className="source-file-icon"><Icon name="file" size={16}/></span><span className="source-copy"><strong>{document.name}</strong><span>{document.pageCount ? `${document.pageCount} pages` : `${document.passages.length} sections`}{document.version > 1 ? ` · v${document.version}` : ""}</span></span><span className="source-status"/>
            </button>
          )) : <div className="sidebar-empty">Your sources will appear here.</div>}
        </div>
        <button className="add-source-link" onClick={() => fileInput.current?.click()}><span><Icon name="plus" size={16}/></span>Add a source</button>
        <div className="sidebar-spacer"/>
        <div className="privacy-card"><div className="privacy-card-icon"><Icon name="shield" size={17}/></div><div><strong>Your vault is private</strong><p>Encrypted on this device. Only selected passages are used to answer.</p></div></div>
        <button className="account-row" onClick={signOut}><span className="account-avatar">{session.email.charAt(0).toUpperCase()}</span><span className="account-text"><strong>{session.email}</strong><small>Local account</small></span><Icon name="logout" size={17}/></button>
      </aside>

      <section className="main-workspace">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><span className="breadcrumb-slash">/</span><strong>Ask</strong></div>
          <div className="topbar-actions"><div className="status-pill"><span className="status-dot"/>Private session</div><button className="topbar-add" onClick={() => fileInput.current?.click()}><Icon name="plus" size={16}/> Add documents</button><button className="mobile-sources-toggle" onClick={() => setMobileSourcesOpen(!mobileSourcesOpen)} aria-label="Toggle sources"><Icon name="file" size={18}/></button></div>
        </header>
        <input ref={fileInput} className="visually-hidden" type="file" accept=".pdf,.docx,.txt,.md,.csv,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown,text/csv" multiple onChange={handleFiles}/>
        <div className="conversation-layout">
          <div className="conversation-column">
            <div className="conversation-heading"><div><div className="eyebrow"><span className="eyebrow-dot"/>DOCUMENT INTELLIGENCE</div><h1>Ask your documents</h1><p>Find the answer in your files, with a source you can check.</p></div><div className="heading-badge"><Icon name="shield" size={16}/><span>GROUNDED IN YOUR SOURCES</span></div></div>
            {(error || notice) && <div className={`notice-banner ${error ? "notice-error" : "notice-success"}`} role={error ? "alert" : "status"}><span>{error || notice}</span><button onClick={() => { setError(""); setNotice(""); }} aria-label="Dismiss"><Icon name="close" size={15}/></button></div>}
            {uploading && <div className="upload-progress"><span className="spinner"/> Reading and encrypting your documents on this device…</div>}
            <div className="chat-stream scrollbar-thin" aria-live="polite">
              {!messages.length ? (
                <div className="welcome-state">
                  <div className="welcome-symbol"><div className="welcome-symbol-inner"><Icon name="sparkles" size={23}/></div><i/><i/><i/><i/></div>
                  <span className="small-caps">YOUR PRIVATE RESEARCH SPACE</span>
                  <h2>{documents.length ? "What would you like to know?" : "Start with a source."}</h2>
                  <p>{documents.length ? "Ask a specific question. Folio will look across your sources and show where every answer came from." : "Upload a PDF, Word document, or text file. Your files are processed and encrypted in this browser."}</p>
                  {documents.length ? <div className="suggestion-grid"><button onClick={() => setQuestion("Summarize the key points in my documents")}>Summarize the key points <Icon name="arrow" size={14}/></button><button onClick={() => setQuestion("What dates or deadlines are mentioned?")}>Find dates and deadlines <Icon name="arrow" size={14}/></button><button onClick={() => setQuestion("What should I know before making a decision?")}>Surface important details <Icon name="arrow" size={14}/></button></div> : <button className="empty-upload" onClick={() => fileInput.current?.click()}><Icon name="upload" size={17}/> Choose a document</button>}
                </div>
              ) : messages.map((message) => (
                <article key={message.id} className={`message-row ${message.role === "user" ? "message-user" : "message-assistant"}`}>
                  <div className={`message-avatar ${message.role === "assistant" ? "folio-avatar" : "user-avatar"}`}>{message.role === "assistant" ? <BrandMark/> : session.email.charAt(0).toUpperCase()}</div>
                  <div className="message-body">
                    <div className="message-meta"><strong>{message.role === "assistant" ? "Folio" : "You"}</strong><span>{new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" }).format(new Date(message.createdAt))}</span>{message.role === "assistant" && <span className="answer-mode"><span className="answer-mode-dot"/>{message.mode === "ai" ? "AI answer" : "Source extract"}</span>}</div>
                    <div className="message-content">{message.content.split("\n").map((line, index) => <p key={index}>{line || <br/>}</p>)}</div>
                    {message.citations?.length ? <div className="citation-section"><div className="citation-label"><span>GROUNDED IN</span><span className="citation-rule"/><span>{message.citations.length} SOURCE{message.citations.length === 1 ? "" : "S"}</span></div><div className="citation-list">{message.citations.map((citation, index) => <button key={`${citation.passageId}-${index}`} className="citation-card" onClick={() => { setCitationFocus(citation); setActiveDocumentId(citation.documentId); setMobileSourcesOpen(true); }}><span className="citation-index">{String(index + 1).padStart(2, "0")}</span><span className="citation-content"><strong>{citation.documentName}</strong><span>{citation.page ? `Page ${citation.page}` : "Document excerpt"} · “{citation.quote.slice(0, 150)}{citation.quote.length > 150 ? "…" : ""}”</span></span><Icon name="arrow" size={15}/></button>)}</div><div className="citation-footnote"><Icon name="shield" size={13}/> Check the cited passage before relying on this answer.</div></div> : null}
                  </div>
                </article>
              ))}
              {busy && <div className="thinking-row"><span className="message-avatar folio-avatar"><BrandMark/></span><div><span className="thinking-dot"/><span className="thinking-dot"/><span className="thinking-dot"/><span className="thinking-label">Searching your sources</span></div></div>}
              <div ref={chatEnd}/>
            </div>
            <div className="composer-wrap">
              <form className="composer" onSubmit={askQuestion}>
                <div className="composer-top"><span><Icon name="search" size={14}/> Search across {documents.length || "your"} source{documents.length === 1 ? "" : "s"}</span><span className="composer-private"><Icon name="lock" size={12}/> PRIVATE</span></div>
                <textarea aria-label="Ask a question about your documents" rows={2} placeholder={documents.length ? "Ask a question grounded in your documents…" : "Upload a document to start asking questions…"} value={question} onChange={(event) => setQuestion(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} disabled={!documents.length || busy}/>
                <div className="composer-bottom"><div className="composer-options"><span className="rag-indicator"><span/>RAG search</span><label className={`model-switch ${!modelConfigured ? "model-switch-disabled" : ""}`} title={modelConfigured ? "Use grounded AI generation" : "Add an API key to enable AI-generated answers"}><input type="checkbox" checked={useModel} onChange={(event) => setUseModel(event.target.checked)} disabled={!modelConfigured}/><span className="switch-track"/><span>AI answer</span>{!modelConfigured && <span className="optional-tag">OPTIONAL</span>}</label></div><button className="send-button" aria-label="Send question" disabled={!documents.length || !question.trim() || busy}><Icon name="arrow" size={17}/></button></div>
              </form>
              <div className="composer-disclaimer">Folio searches your documents and cites the passages it used. <span>Always verify important details.</span></div>
            </div>
          </div>

          <aside className={`source-panel ${mobileSourcesOpen ? "source-panel-open" : ""}`}>
            <div className="source-panel-heading"><div><span className="small-caps">YOUR LIBRARY</span><h2>Sources <span>{documents.length.toString().padStart(2, "0")}</span></h2></div><button className="icon-button" aria-label="Add a source" onClick={() => fileInput.current?.click()}><Icon name="plus" size={18}/></button><button className="icon-button source-panel-close" aria-label="Close sources" onClick={() => setMobileSourcesOpen(false)}><Icon name="close" size={17}/></button></div>
            <div className="source-panel-body scrollbar-thin">
              {focusedDocument ? (
                <div className="document-detail">
                  <div className="detail-toolbar"><button className="back-to-sources" onClick={() => { setCitationFocus(null); setActiveDocumentId(null); }}><span>‹</span> All sources</button><button className="delete-document" onClick={() => handleRemoveDocument(focusedDocument)} title="Delete this document" aria-label="Delete this document"><Icon name="trash" size={15}/></button></div>
                  <div className="detail-file-icon"><Icon name="file" size={25}/></div><h3>{focusedDocument.name}</h3><div className="detail-meta">{focusedDocument.pageCount ? `${focusedDocument.pageCount} pages` : `${focusedDocument.passages.length} sections`} <span/> {formatBytes(focusedDocument.size)}</div>
                  <div className="detail-version"><span className="version-check"><Icon name="check" size={13}/></span><span><strong>Current version</strong><small>Version {focusedDocument.version} · Added {formatDate(focusedDocument.uploadedAt)}</small></span></div>
                  <div className="detail-section-label"><span>{citationFocus ? "CITED PASSAGE" : "DOCUMENT STATUS"}</span></div>
                  <div className="detail-excerpt">{citationFocus?.documentId === focusedDocument.id ? <><div className="excerpt-ref">{citationFocus.page ? `PAGE ${citationFocus.page}` : "SOURCE EXCERPT"}</div><p>{citationFocus.quote}</p></> : <><div className="detail-empty-icon"><Icon name="shield" size={18}/></div><p>This document is encrypted in your browser. It is only opened when you unlock this workspace.</p></>}</div>
                  <button className="replace-version-button" onClick={() => fileInput.current?.click()}><Icon name="refresh" size={15}/> Upload a newer version</button>
                  <p className="replace-note">Use the same filename to replace this source and update future answers.</p>
                </div>
              ) : documents.length ? (
                <div className="library-list">{documents.map((document) => <button key={document.id} className="library-card" onClick={() => setActiveDocumentId(document.id)}><span className="library-file"><Icon name="file" size={19}/></span><span className="library-copy"><strong>{document.name}</strong><small>{document.pageCount ? `${document.pageCount} pages` : `${document.passages.length} sections`} · {formatBytes(document.size)}</small><small>Version {document.version} · {formatDate(document.uploadedAt)}</small></span><span className="library-arrow"><Icon name="chevron" size={15}/></span></button>)}</div>
              ) : (
                <div className="library-empty"><div className="library-empty-art"><div/><div/><div/></div><h3>No sources yet</h3><p>Add a document to build your private, searchable library.</p><button onClick={() => fileInput.current?.click()}><Icon name="upload" size={15}/> Upload first source</button><span>PDF · DOCX · TXT · MD · CSV</span></div>
              )}
            </div>
            <div className="source-panel-footer"><span className="footer-shield"><Icon name="lock" size={14}/></span><div><strong>Private by default</strong><small>Documents stay in this browser.</small></div><span className="footer-dot"/></div>
          </aside>
        </div>
      </section>
    </main>
  );
}
