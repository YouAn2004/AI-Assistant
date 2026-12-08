import io
import json
import math
import re
from collections import Counter
from typing import Literal

import numpy as np
from google import genai
from pypdf import PdfReader
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.repositories import documents as doc_repo
from app.schemas import SearchResult

_TOKEN_RE = re.compile(r"[a-z0-9_]+")
_STOPWORDS = {
    "a",
    "an",
    "and",
    "are",
    "as",
    "at",
    "be",
    "by",
    "for",
    "from",
    "in",
    "into",
    "is",
    "it",
    "of",
    "on",
    "or",
    "that",
    "the",
    "this",
    "to",
    "was",
    "were",
    "what",
    "when",
    "where",
    "which",
    "who",
    "why",
    "with",
    "how",
    "can",
    "does",
    "do",
    "about",
    "explain",
    "tell",
    "me",
}


def tokenize(text: str) -> list[str]:
    tokens = _TOKEN_RE.findall(text.lower())
    filtered = [t for t in tokens if len(t) > 1 and t not in _STOPWORDS]
    return filtered or tokens


def extract_text_pages(filename: str, content: bytes) -> list[tuple[int, str]]:
    lower = filename.lower()
    if lower.endswith(".pdf"):
        reader = PdfReader(io.BytesIO(content))
        pages: list[tuple[int, str]] = []
        for idx, page in enumerate(reader.pages, start=1):
            text = (page.extract_text() or "").strip()
            if text:
                pages.append((idx, text))
        return pages or [(1, "")]

    decoded = content.decode("utf-8", errors="replace").strip()
    if not decoded:
        return [(1, "")]
    # Split markdown/text by explicit page breaks if present; otherwise single page.
    if "\f" in decoded:
        parts = [p.strip() for p in decoded.split("\f") if p.strip()]
        return [(idx, part) for idx, part in enumerate(parts, start=1)]
    return [(1, decoded)]


def chunk_pages(
    pages: list[tuple[int, str]],
    chunk_size: int = 700,
    overlap: int = 120,
) -> list[dict]:
    chunks: list[dict] = []
    chunk_idx = 0
    step = max(chunk_size - overlap, 100)

    for page_num, raw_text in pages:
        cleaned = re.sub(r"\s+", " ", raw_text).strip()
        if not cleaned:
            continue
        if len(cleaned) <= chunk_size:
            chunks.append({"chunk_index": chunk_idx, "page_number": page_num, "content": cleaned})
            chunk_idx += 1
            continue

        start = 0
        while start < len(cleaned):
            end = min(start + chunk_size, len(cleaned))
            if end < len(cleaned):
                # Snap to sentence or word boundary when possible.
                boundary = max(
                    cleaned.rfind(". ", start + step // 2, end),
                    cleaned.rfind(" ", start + step // 2, end),
                )
                if boundary > start:
                    end = boundary + 1
            piece = cleaned[start:end].strip()
            if piece:
                chunks.append({"chunk_index": chunk_idx, "page_number": page_num, "content": piece})
                chunk_idx += 1
            if end >= len(cleaned):
                break
            start = max(end - overlap, start + 1)

    return chunks


def embed_texts(
    texts: list[str],
    settings: Settings | None = None,
) -> list[list[float] | None]:
    cfg = settings or get_settings()
    if not cfg.is_live_llm or not texts:
        return [None for _ in texts]

    try:
        client = genai.Client(api_key=cfg.gemini_api_key)
        vectors: list[list[float] | None] = []
        for text in texts:
            resp = client.models.embed_content(
                model=cfg.gemini_embedding_model,
                contents=text,
            )
            emb = resp.embeddings[0].values if resp.embeddings else None
            vectors.append(list(emb) if emb is not None else None)
        return vectors
    except Exception:
        return [None for _ in texts]


def bm25_scores(
    query: str,
    corpus_texts: list[str],
    k1: float = 1.5,
    b: float = 0.75,
) -> list[float]:
    if not corpus_texts:
        return []
    query_tokens = tokenize(query)
    if not query_tokens:
        return [0.0 for _ in corpus_texts]

    doc_tokens = [tokenize(doc) for doc in corpus_texts]
    doc_lens = [len(toks) for toks in doc_tokens]
    avgdl = sum(doc_lens) / max(len(doc_lens), 1)
    n_docs = len(corpus_texts)

    df: Counter[str] = Counter()
    for toks in doc_tokens:
        for term in set(toks):
            df[term] += 1

    scores: list[float] = []
    for toks, dl in zip(doc_tokens, doc_lens, strict=True):
        tf = Counter(toks)
        score = 0.0
        for term in query_tokens:
            freq = tf.get(term, 0)
            if freq == 0:
                continue
            doc_freq = df.get(term, 0)
            idf = math.log((n_docs - doc_freq + 0.5) / (doc_freq + 0.5) + 1.0)
            denom = freq + k1 * (1.0 - b + b * (dl / max(avgdl, 1.0)))
            score += idf * (freq * (k1 + 1.0)) / max(denom, 1e-9)
        scores.append(score)
    return scores


def dense_cosine_scores(
    query_vec: list[float] | None,
    chunk_vecs: list[list[float] | None],
) -> list[float]:
    if query_vec is None or not chunk_vecs:
        return [0.0 for _ in chunk_vecs]
    q = np.asarray(query_vec, dtype=np.float32)
    q_norm = float(np.linalg.norm(q))
    if q_norm == 0.0:
        return [0.0 for _ in chunk_vecs]

    scores: list[float] = []
    for vec in chunk_vecs:
        if not vec or len(vec) != len(query_vec):
            scores.append(0.0)
            continue
        v = np.asarray(vec, dtype=np.float32)
        v_norm = float(np.linalg.norm(v))
        if v_norm == 0.0:
            scores.append(0.0)
            continue
        scores.append(float(np.dot(q, v) / (q_norm * v_norm)))
    return scores


def reciprocal_rank_fusion(
    ranked_lists: list[list[int]],
    k: int = 60,
) -> dict[int, float]:
    fused: dict[int, float] = {}
    for ranking in ranked_lists:
        for rank, idx in enumerate(ranking, start=1):
            fused[idx] = fused.get(idx, 0.0) + 1.0 / (k + rank)
    return fused


def ingest_document(
    db: Session,
    *,
    filename: str,
    content: bytes,
    course: str | None = None,
    title: str | None = None,
    settings: Settings | None = None,
):
    pages = extract_text_pages(filename, content)
    chunks = chunk_pages(pages)
    embeddings = embed_texts([c["content"] for c in chunks], settings=settings)
    for chunk, emb in zip(chunks, embeddings, strict=True):
        chunk["embedding"] = emb

    clean_title = (title or filename.rsplit(".", 1)[0].replace("_", " ").replace("-", " ")).strip()
    return doc_repo.create_document_with_chunks(
        db,
        filename=filename,
        title=clean_title or filename,
        course=course,
        page_count=len(pages),
        chunks=chunks,
    )


def hybrid_search(
    db: Session,
    *,
    query: str,
    top_k: int = 5,
    mode: Literal["bm25", "dense", "hybrid"] = "hybrid",
    document_id: str | None = None,
    query_embedding: list[float] | None = None,
    settings: Settings | None = None,
) -> list[SearchResult]:
    rows = doc_repo.list_chunks_with_document(db, document_id=document_id)
    if not rows:
        return []

    corpus = [chunk.content for chunk, _ in rows]
    lex_scores = bm25_scores(query, corpus)

    chunk_vecs: list[list[float] | None] = [
        json.loads(chunk.embedding_json) if chunk.embedding_json else None for chunk, _ in rows
    ]
    has_embeddings = any(v is not None for v in chunk_vecs)

    q_vec = query_embedding
    if mode in ("dense", "hybrid") and has_embeddings and q_vec is None:
        embedded = embed_texts([query], settings=settings)
        q_vec = embedded[0] if embedded else None

    vec_scores = (
        dense_cosine_scores(q_vec, chunk_vecs) if has_embeddings and q_vec else [0.0] * len(rows)
    )

    if mode == "bm25" or not (has_embeddings and q_vec is not None):
        final_scores = lex_scores
    elif mode == "dense":
        final_scores = vec_scores
    else:
        bm25_rank = sorted(
            [i for i, s in enumerate(lex_scores) if s > 0],
            key=lambda i: lex_scores[i],
            reverse=True,
        )
        dense_rank = sorted(
            [i for i, s in enumerate(vec_scores) if s > 0],
            key=lambda i: vec_scores[i],
            reverse=True,
        )
        fused = reciprocal_rank_fusion([bm25_rank, dense_rank])
        final_scores = [fused.get(i, 0.0) for i in range(len(rows))]

    ranked_indices = sorted(
        range(len(rows)),
        key=lambda i: (final_scores[i], lex_scores[i], vec_scores[i]),
        reverse=True,
    )

    results: list[SearchResult] = []
    for idx in ranked_indices:
        if final_scores[idx] <= 0 and lex_scores[idx] <= 0 and vec_scores[idx] <= 0:
            continue
        chunk, doc = rows[idx]
        snippet = (
            chunk.content if len(chunk.content) <= 320 else chunk.content[:317].rstrip() + "..."
        )
        results.append(
            SearchResult(
                document_id=doc.id,
                document_title=doc.title,
                page_number=chunk.page_number,
                chunk_index=chunk.chunk_index,
                snippet=snippet,
                score=round(float(final_scores[idx]), 4),
                bm25_score=round(float(lex_scores[idx]), 4),
                dense_score=round(float(vec_scores[idx]), 4),
            )
        )
        if len(results) >= top_k:
            break
    return results
