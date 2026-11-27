# DocuMind AI (MVP)

DocuMind AI is a Rowen-inspired document research assistant. The backend accepts PDFs, extracts page-aware text, chunks and indexes it with Sentence Transformers and FAISS, and can answer questions using retrieved passages through Gemini. The React frontend provides a three-panel PDF research workspace.

## Requirements

- Windows with Python 3.14 (the version used for this setup)
- Internet access for package installation, first-time embedding-model download, and Gemini API requests
- A Gemini API key for `/ask`
- Node.js 20.19 or newer and npm for the frontend

## Setup (PowerShell)

Run from the project folder. `--without-pip` avoids the virtual-environment pip bootstrap issue on this Python installation; base Python's pip installs packages into the project interpreter:

```powershell
python -m venv --without-pip .venv
python -m pip --python .venv\Scripts\python.exe install -r requirements.txt
```

Keep credentials in the project-root `.env` file. If creating it for a fresh checkout, use `.env.example` as a guide, set `GEMINI_API_KEY` to your own key, and optionally set `GEMINI_MODEL`. Never commit `.env`; it is ignored by Git. The default model is `gemini-3.5-flash-lite`.

Start the backend:

```powershell
.venv\Scripts\python.exe -m uvicorn main:app --reload
```

The first PDF upload downloads `sentence-transformers/all-MiniLM-L6-v2` into the local model cache. No key is needed for embeddings. Uploaded document text and FAISS indices live in process memory and are cleared when the backend restarts.

## Upload, retrieve, and ask

Upload a PDF:

```powershell
$upload = Invoke-RestMethod -Uri 'http://127.0.0.1:8000/documents/upload' `
  -Method Post `
  -Form @{ file = Get-Item -LiteralPath '.\sample.pdf' }
$upload | Select-Object document_id, filename, page_count, chunk_count
```

Retrieve relevant passages:

```powershell
$searchBody = @{ query = 'What does the document say about its main topic?'; top_k = 5 } |
  ConvertTo-Json
Invoke-RestMethod -Uri "http://127.0.0.1:8000/documents/$($upload.document_id)/search" `
  -Method Post -ContentType 'application/json' -Body $searchBody
```

Ask Gemini using retrieved passages:

```powershell
$askBody = @{ question = 'What is the main finding?'; top_k = 5 } | ConvertTo-Json
Invoke-RestMethod -Uri "http://127.0.0.1:8000/documents/$($upload.document_id)/ask" `
  -Method Post -ContentType 'application/json' -Body $askBody
```

The frontend uses `POST /ask` with `{ question, mode, document_id }`. `mode` is `document_only`, `general_knowledge`, or `adaptive`. General Knowledge can omit `document_id`; it does not call retrieval and returns no document sources. Document Only requires an uploaded document and uses only retrieved passages. Adaptive uses a small, explicit ruleset: phrases referring to the uploaded PDF trigger retrieval, clearly general question patterns skip retrieval, and ambiguous wording checks the available document when one is selected (otherwise it answers generally). The response includes `answer_basis`, `retrieval.performed`, and `retrieval.decision`; this is an MVP routing rule, not a reproduction of the full Rowen research architecture.

Answers are instructed to use only the retrieved evidence and cite provided source IDs. The API maps valid source IDs to page citations and returns the actual retrieved passages with their original page numbers and similarity scores. Similarity ranks vector closeness; it is not proof that an answer is factually correct. For insufficient evidence, the model is instructed to say so rather than guess.

## Retrieval design

- Text is split into chunks of up to 180 words with a 40-word overlap. Chunks never cross page boundaries, preserving original one-based page numbers.
- `sentence-transformers/all-MiniLM-L6-v2` creates semantic embeddings.
- Normalized embeddings are stored in a FAISS `IndexFlatIP` index; inner-product ranking is cosine similarity.
- Search and ask endpoints accept `top_k` from 1 to 20 (default 5).
- Empty queries/questions return 422, unknown document IDs return 404, missing Gemini configuration returns 503, and Gemini provider failures return 502. Error responses do not include provider exception text or API keys.

Existing endpoints are `GET /health`, `POST /documents/upload`, `POST /documents/{document_id}/search`, and `POST /documents/{document_id}/ask`. Interactive API docs are at `http://127.0.0.1:8000/docs`.

## Frontend setup (PowerShell)

In a second terminal, from the project folder:

```powershell
cd frontend
npm ci
Copy-Item .env.example .env.local
npm run dev
```

The frontend defaults to `http://127.0.0.1:8000` for its API. To use a different backend URL, change `VITE_API_BASE_URL` in `frontend/.env.local`, then restart Vite. The Gemini key stays in the backend's project-root `.env` and is never sent to the browser. PDF.js renders the selected page in the browser; uploaded documents and conversation messages are held in memory and are not persisted.
