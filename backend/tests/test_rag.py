from app.repositories import documents as doc_repo
from app.services import rag as rag_service


def test_chunk_pages_preserves_page_numbers_and_overlap():
    long_text = " ".join(
        f"Sentence {i} explains transformer attention mechanisms." for i in range(40)
    )
    chunks = rag_service.chunk_pages(
        [(1, long_text), (2, "Short page two note.")], chunk_size=300, overlap=60
    )
    assert len(chunks) >= 3
    assert chunks[0]["page_number"] == 1
    assert chunks[-1]["page_number"] == 2


def test_bm25_and_hybrid_rrf_ranking(db_session):
    chunks = [
        {
            "chunk_index": 0,
            "page_number": 1,
            "content": "Scaled dot-product attention divides by sqrt(d_k) to prevent softmax saturation.",
            "embedding": [1.0, 0.0, 0.0],
        },
        {
            "chunk_index": 1,
            "page_number": 2,
            "content": "Raft consensus elects a leader using monotonic term numbers and heartbeat RPCs.",
            "embedding": [0.0, 1.0, 0.0],
        },
        {
            "chunk_index": 2,
            "page_number": 3,
            "content": "AdamW decouples weight decay from adaptive gradient updates.",
            "embedding": [0.0, 0.0, 1.0],
        },
    ]
    doc_repo.create_document_with_chunks(
        db_session,
        filename="notes.md",
        title="CS324 Notes",
        course="CS324",
        page_count=3,
        chunks=chunks,
    )

    bm25_res = rag_service.hybrid_search(
        db_session, query="Raft leader election heartbeat", top_k=2, mode="bm25"
    )
    assert len(bm25_res) >= 1
    assert bm25_res[0].page_number == 2

    # Hybrid RRF with explicit query embedding pointing to chunk 0
    hybrid_res = rag_service.hybrid_search(
        db_session,
        query="softmax saturation attention",
        top_k=2,
        mode="hybrid",
        query_embedding=[0.99, 0.01, 0.0],
    )
    assert len(hybrid_res) >= 1
    assert hybrid_res[0].page_number == 1
    assert hybrid_res[0].dense_score > 0.9
    assert hybrid_res[0].bm25_score > 0.0


def test_document_upload_search_and_delete_api(client):
    content = b"Hybrid RAG uses BM25 lexical search and dense embeddings merged via Reciprocal Rank Fusion."
    up = client.post(
        "/api/documents/upload",
        files={"file": ("rag_notes.md", content, "text/markdown")},
        data={"course": "CS324"},
    )
    assert up.status_code == 201
    doc = up.json()
    assert doc["chunk_count"] >= 1

    search = client.post(
        "/api/documents/search",
        json={"query": "Reciprocal Rank Fusion", "top_k": 3, "mode": "bm25"},
    )
    assert search.status_code == 200
    hits = search.json()
    assert len(hits) == 1
    assert hits[0]["document_id"] == doc["id"]

    delete_resp = client.delete(f"/api/documents/{doc['id']}")
    assert delete_resp.status_code == 204
