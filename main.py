import re
from enum import Enum

import pymupdf
from fastapi import FastAPI, File, HTTPException, UploadFile
from pydantic import BaseModel, Field
from starlette.middleware.cors import CORSMiddleware

from answering import (
    GeminiConfigurationError,
    GeminiProviderError,
    generate_general_answer,
    generate_grounded_answer,
)
from retrieval import EmbeddingModelError, index_document, search_document

app = FastAPI(
    title="DocuMind AI",
    description="A document-grounded PDF question-answering assistant.",
    version="0.1.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:5173", "http://localhost:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


@app.get("/health")
def health_check() -> dict[str, str]:
    """Report that the API process is running."""
    return {"status": "ok"}


@app.post("/documents/upload")
async def upload_document(file: UploadFile = File(...)) -> dict:
    """Extract text from a PDF, keeping the original one-based page numbers."""
    filename = file.filename or "uploaded.pdf"
    pdf_bytes = await file.read()

    try:
        with pymupdf.open(stream=pdf_bytes, filetype="pdf") as document:
            if document.page_count == 0:
                raise HTTPException(
                    status_code=422,
                    detail="The PDF contains no pages.",
                )

            pages = [
                {"page_number": page_number, "text": page.get_text("text").strip()}
                for page_number, page in enumerate(document, start=1)
            ]
    except HTTPException:
        raise
    except (pymupdf.FileDataError, RuntimeError, ValueError) as exc:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is not a valid, readable PDF.",
        ) from exc
    finally:
        await file.close()

    if not any(page["text"] for page in pages):
        raise HTTPException(
            status_code=422,
            detail="The PDF contains no extractable text. It may be scanned or image-only.",
        )

    try:
        document_id, chunk_count = index_document(filename, pages)
    except EmbeddingModelError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    return {
        "document_id": document_id,
        "filename": filename,
        "page_count": len(pages),
        "chunk_count": chunk_count,
        "pages": pages,
    }


class SearchRequest(BaseModel):
    query: str
    top_k: int = Field(default=5, ge=1, le=20)


@app.post("/documents/{document_id}/search")
def search_uploaded_document(document_id: str, request: SearchRequest) -> dict:
    """Search one uploaded document and return ranked text with page metadata."""
    if not request.query.strip():
        raise HTTPException(status_code=422, detail="Query must not be empty.")

    try:
        results = search_document(document_id, request.query, request.top_k)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc).strip("'")) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except EmbeddingModelError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    return {
        "document_id": document_id,
        "query": request.query,
        "results": results,
    }


class AskRequest(BaseModel):
    question: str
    top_k: int = Field(default=5, ge=1, le=20)
    mode: str = "document_only"
    document_id: str | None = None


class AnswerMode(str, Enum):
    DOCUMENT_ONLY = "document_only"
    GENERAL_KNOWLEDGE = "general_knowledge"
    ADAPTIVE = "adaptive"


def _adaptive_retrieval_decision(question: str, has_document: bool) -> tuple[bool, str]:
    """Use explicit document wording first, then a small rule-based general-question list."""
    cleaned = question.strip().lower()
    document_cues = (
        r"\b(this|that|the|uploaded)\s+(document|pdf|file|report|paper)\b",
        r"\b(according to|in the document|from the pdf|based on the document|on page)\b",
        r"\b(cited|citation|passage|source page)\b",
    )
    if any(re.search(pattern, cleaned) for pattern in document_cues):
        return True, "The question explicitly refers to the uploaded document or its pages."

    general_cues = (
        r"\b(capital of|define\b|definition of|meaning of|currency of|population of)\b",
        r"\b(who is|when was|what causes|how does .+ work)\b",
        r"\b(general knowledge|in general|without using (the )?(document|pdf))\b",
    )
    if any(re.search(pattern, cleaned) for pattern in general_cues):
        return False, "The question is phrased as a general-knowledge question."
    if has_document:
        return True, "The wording is ambiguous, so the available document is checked by default."
    return False, "No document was supplied and the question does not explicitly request one."


def _answer_question(question: str, mode: str, document_id: str | None, top_k: int) -> dict:
    if not question.strip():
        raise HTTPException(status_code=422, detail="Question must not be empty.")
    try:
        selected_mode = AnswerMode(mode)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Mode must be document_only, general_knowledge, or adaptive.") from exc

    should_retrieve = selected_mode == AnswerMode.DOCUMENT_ONLY
    decision = "Document Only mode always retrieves evidence from the selected document."
    if selected_mode == AnswerMode.GENERAL_KNOWLEDGE:
        decision = "General Knowledge mode skips document retrieval by design."
    elif selected_mode == AnswerMode.ADAPTIVE:
        should_retrieve, decision = _adaptive_retrieval_decision(question, bool(document_id))

    if should_retrieve:
        if not document_id:
            raise HTTPException(status_code=422, detail="This question mode needs an uploaded document. Upload a PDF first.")
        try:
            retrieved = search_document(document_id, question, top_k)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc).strip("'")) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except EmbeddingModelError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        sources = [{"source_id": f"S{index}", **source} for index, source in enumerate(retrieved, start=1)]
        answer_basis = "document"
        try:
            answer, model_name = generate_grounded_answer(question, sources)
        except GeminiConfigurationError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except GeminiProviderError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc
    else:
        sources = []
        answer_basis = "general_knowledge"
        try:
            answer, model_name = generate_general_answer(question)
        except GeminiConfigurationError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except GeminiProviderError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc

    return {
        "document_id": document_id if should_retrieve else None,
        "question": question,
        "answer": answer,
        "model": model_name,
        "mode": selected_mode.value,
        "answer_basis": answer_basis,
        "retrieval": {"performed": should_retrieve, "decision": decision},
        "sources": sources,
    }


@app.post("/documents/{document_id}/ask")
def ask_about_document(document_id: str, request: AskRequest) -> dict:
    """Backward-compatible document route with support for all answer modes."""
    effective_document_id = request.document_id or document_id
    return _answer_question(request.question, request.mode, effective_document_id, request.top_k)


@app.post("/ask")
def ask_question(request: AskRequest) -> dict:
    """Ask in any mode; General Knowledge works without an uploaded document."""
    return _answer_question(request.question, request.mode, request.document_id, request.top_k)
