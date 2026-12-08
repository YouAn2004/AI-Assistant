import json

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Document, DocumentChunk


def create_document_with_chunks(
    db: Session,
    *,
    filename: str,
    title: str,
    course: str | None,
    page_count: int,
    chunks: list[dict],
) -> Document:
    doc = Document(
        filename=filename,
        title=title,
        course=course.strip() if course else None,
        page_count=page_count,
        chunk_count=len(chunks),
    )
    db.add(doc)
    db.flush()

    for ch in chunks:
        embedding = ch.get("embedding")
        db.add(
            DocumentChunk(
                document_id=doc.id,
                chunk_index=ch["chunk_index"],
                page_number=ch["page_number"],
                content=ch["content"],
                embedding_json=json.dumps(embedding) if embedding is not None else None,
            )
        )

    db.commit()
    db.refresh(doc)
    return doc


def list_documents(db: Session) -> list[Document]:
    stmt = select(Document).order_by(Document.created_at.desc())
    return list(db.scalars(stmt).all())


def get_document(db: Session, doc_id: str) -> Document | None:
    return db.get(Document, doc_id)


def delete_document(db: Session, doc_id: str) -> bool:
    doc = db.get(Document, doc_id)
    if not doc:
        return False
    db.delete(doc)
    db.commit()
    return True


def list_chunks_with_document(
    db: Session,
    document_id: str | None = None,
) -> list[tuple[DocumentChunk, Document]]:
    stmt = select(DocumentChunk, Document).join(Document, DocumentChunk.document_id == Document.id)
    if document_id:
        stmt = stmt.where(DocumentChunk.document_id == document_id)
    stmt = stmt.order_by(Document.created_at.desc(), DocumentChunk.chunk_index.asc())
    return [(row[0], row[1]) for row in db.execute(stmt).all()]
