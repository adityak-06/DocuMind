"""Small in-memory chunking and semantic-search helpers for the MVP."""

from dataclasses import dataclass
from uuid import uuid4

import faiss
import numpy as np
from sentence_transformers import SentenceTransformer


CHUNK_SIZE_WORDS = 180
CHUNK_OVERLAP_WORDS = 40
EMBEDDING_MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"


@dataclass
class IndexedDocument:
    filename: str
    chunks: list[dict[str, str | int]]
    index: faiss.IndexFlatIP


documents: dict[str, IndexedDocument] = {}
_embedding_model: SentenceTransformer | None = None


class EmbeddingModelError(Exception):
    """Raised when the local embedding model cannot be loaded or used."""


def _get_embedding_model() -> SentenceTransformer:
    global _embedding_model

    if _embedding_model is None:
        try:
            _embedding_model = SentenceTransformer(EMBEDDING_MODEL_NAME)
        except Exception as exc:
            raise EmbeddingModelError(
                "The embedding model could not be loaded. Check the model download and retry."
            ) from exc
    return _embedding_model


def chunk_pages(
    filename: str,
    pages: list[dict[str, str | int]],
) -> list[dict[str, str | int]]:
    """Split each page independently so chunk citations keep exact page numbers."""
    chunks: list[dict[str, str | int]] = []
    step = CHUNK_SIZE_WORDS - CHUNK_OVERLAP_WORDS

    for page in pages:
        words = str(page["text"]).split()
        for start in range(0, len(words), step):
            text = " ".join(words[start : start + CHUNK_SIZE_WORDS])
            if text:
                chunks.append(
                    {
                        "source_filename": filename,
                        "page_number": int(page["page_number"]),
                        "text": text,
                    }
                )
            if start + CHUNK_SIZE_WORDS >= len(words):
                break

    return chunks


def index_document(
    filename: str,
    pages: list[dict[str, str | int]],
) -> tuple[str, int]:
    """Create a document ID, embed its chunks, and keep its FAISS index in memory."""
    chunks = chunk_pages(filename, pages)
    if not chunks:
        raise ValueError("The document contains no searchable text.")

    model = _get_embedding_model()
    try:
        embeddings = model.encode(
            [str(chunk["text"]) for chunk in chunks],
            convert_to_numpy=True,
            normalize_embeddings=True,
            show_progress_bar=False,
        )
    except Exception as exc:
        raise EmbeddingModelError("The document text could not be embedded.") from exc

    vectors = np.ascontiguousarray(embeddings, dtype=np.float32)
    vector_index = faiss.IndexFlatIP(vectors.shape[1])
    vector_index.add(vectors)

    document_id = str(uuid4())
    documents[document_id] = IndexedDocument(
        filename=filename,
        chunks=chunks,
        index=vector_index,
    )
    return document_id, len(chunks)


def search_document(
    document_id: str,
    query: str,
    top_k: int = 5,
) -> list[dict[str, str | int | float]]:
    """Return nearest chunks. Normalized embeddings make FAISS inner product cosine similarity."""
    cleaned_query = query.strip()
    if not cleaned_query:
        raise ValueError("Query must not be empty.")

    document = documents.get(document_id)
    if document is None:
        raise KeyError("Document not found.")
    if not document.chunks:
        raise ValueError("The document contains no searchable text.")

    model = _get_embedding_model()
    try:
        query_vector = model.encode(
            [cleaned_query],
            convert_to_numpy=True,
            normalize_embeddings=True,
            show_progress_bar=False,
        )
    except Exception as exc:
        raise EmbeddingModelError("The query could not be embedded.") from exc

    distances, positions = document.index.search(
        np.ascontiguousarray(query_vector, dtype=np.float32),
        min(top_k, len(document.chunks)),
    )

    results: list[dict[str, str | int | float]] = []
    for similarity, position in zip(distances[0], positions[0]):
        if position < 0:
            continue
        chunk = document.chunks[int(position)]
        results.append({**chunk, "similarity": float(similarity)})
    return results
