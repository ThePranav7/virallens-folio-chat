# Folio by ViralLens

A private, cited chat workspace for personal documents. Upload a PDF, DOCX, TXT, Markdown, or CSV file, ask a question in plain language, and inspect the passages used to answer it.

## Run it locally

Requirements: Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Create a local workspace with an email address and an eight-character password, then add a document. The same email and password unlock that vault in this browser later. No account server or email service is required.

For a quick demo, upload [`examples/employee-handbook.md`](./examples/employee-handbook.md) and ask about paid time off, receipt thresholds, or review dates. [`DEMO_SCRIPT.md`](./DEMO_SCRIPT.md) has a short recording outline. [`ViralLens_Demo.mp4`](./ViralLens_Demo.mp4) is the narrated illustrated walkthrough of upload, cited answers, version replacement, deletion, and the privacy trade-off.

For optional generated answers, copy `.env.example` to `.env.local`, add an OpenAI API key, and set `OPENAI_MODEL` to a model available to your account. Restart the dev server. Without a key, retrieval still works and Folio returns source-based extracts. Never commit `.env.local`.

## How it works

1. PDF.js extracts selectable text a page at a time. Mammoth extracts DOCX text, and the browser reads text, Markdown, and CSV files directly. PDF text is kept in reading order; wide gaps between text items are retained as tabs to preserve many table rows and columns.
2. Text is split into overlapping passages. A BM25-style ranker searches all current documents in the browser and returns the six best matching passages.
3. The browser sends only the question and those passages to the Express answer endpoint. If `OPENAI_API_KEY` is configured and AI answers are enabled, the endpoint asks the OpenAI Responses API to answer only from the evidence. Otherwise, it selects matching sentences locally. Both paths return citations linked to document name, page, and excerpt.
4. Documents are encrypted with AES-GCM before they are stored in IndexedDB. The encryption key is derived in the browser from the user's password using PBKDF2-SHA-256. The password and full document never go to the app server. The in-memory key is discarded when the user locks the workspace.

The frontend is Next.js, React, TypeScript, and Tailwind CSS. `server/app.ts` is the Express API, exposed through a Next.js API route so the frontend and answer endpoint can be deployed together.

## Product and security decisions

- **Local-first account:** sign-up creates a browser-local vault, rather than a hosted identity. This keeps the demo self-contained and avoids storing document content on a server. It also means there is no cross-device sync, password recovery, or email verification.
- **Evidence before fluency:** local mode returns matched source sentences, and generated mode is instructed to use only supplied evidence. Answers show source excerpts and page numbers. A missing match returns an explicit “couldn’t find” response.
- **Version replacement:** uploading a file with the same name replaces its stored content and increments its version. Existing chat is cleared after replacement so a previous answer cannot be mistaken for an answer from the current version.
- **Deletion:** deleting a source removes its encrypted IndexedDB record and clears chat history that could contain derived text. This cannot erase operating-system backups or browser-profile backups.
- **Untrusted document text:** the model prompt treats document passages as untrusted data and rejects instructions embedded in them. The model can still make mistakes, so citations are intended to be checked.
- **Table-heavy and scanned PDFs:** layout whitespace is preserved as tabs where possible. The parser does not run OCR, and complex multi-column layouts or merged tables may still be read in the wrong order.
- **No ready-made document-chat service:** parsing, chunking, ranking, storage, and answer orchestration are implemented in this project.

## Trade-offs and next steps

This is a reviewable first version, not a multi-tenant production service. The local vault has browser storage limits and only works on the device where it was created. A production release should add a real identity provider, a server-side encrypted storage design with per-user access controls, account recovery, retention controls, and a durable rate limiter before enabling a shared AI key. OCR, semantic embeddings, and robust table reconstruction are also not included. These omissions are deliberate: source visibility and a small, understandable privacy boundary are more important in this take-home than pretending those systems are complete.

## Configuration

| Variable | Required | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY` | No | Enables optional generated answers. Only selected passages are sent. |
| `OPENAI_MODEL` | No | Model name for the Responses API; choose one enabled for your API account. |

## AI-assisted development

See [AI_NOTES.md](./AI_NOTES.md) for the working prompt, safety constraints, and one implementation assumption that was caught and corrected.
