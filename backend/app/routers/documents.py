from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from sqlalchemy.orm import Session

from app.db import get_db
from app.repositories import documents as doc_repo
from app.schemas import (
    DocumentOut,
    SearchRequest,
    SearchResult,
    SyllabusCommitResult,
    SyllabusDraft,
    SyllabusTextRequest,
)
from app.services import rag as rag_service
from app.services import syllabus as syllabus_service

router = APIRouter(prefix="/api", tags=["knowledge"])

ALLOWED_EXTENSIONS = (".pdf", ".txt", ".md")


@router.get("/documents", response_model=list[DocumentOut])
def list_documents(db: Session = Depends(get_db)):
    return doc_repo.list_documents(db)


@router.post("/documents/upload", response_model=DocumentOut, status_code=201)
async def upload_document(
    file: UploadFile = File(...),
    course: str | None = Form(default=None),
    title: str | None = Form(default=None),
    db: Session = Depends(get_db),
):
    filename = file.filename or "document.txt"
    if not filename.lower().endswith(ALLOWED_EXTENSIONS):
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type. Please upload .pdf, .md, or .txt files.",
        )
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    return rag_service.ingest_document(
        db,
        filename=filename,
        content=content,
        course=course,
        title=title,
    )


@router.delete("/documents/{doc_id}", status_code=204)
def delete_document(doc_id: str, db: Session = Depends(get_db)):
    if not doc_repo.delete_document(db, doc_id):
        raise HTTPException(status_code=404, detail="Document not found")
    return Response(status_code=204)


@router.post("/documents/search", response_model=list[SearchResult])
def search_documents(payload: SearchRequest, db: Session = Depends(get_db)):
    return rag_service.hybrid_search(
        db,
        query=payload.query,
        top_k=payload.top_k,
        mode=payload.mode,
        document_id=payload.document_id,
    )


@router.post("/syllabus/extract", response_model=SyllabusDraft)
async def extract_syllabus_from_file(
    file: UploadFile = File(...),
):
    filename = file.filename or "syllabus.txt"
    if not filename.lower().endswith(ALLOWED_EXTENSIONS):
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type. Upload a .pdf, .md, or .txt syllabus.",
        )
    content = await file.read()
    pages = rag_service.extract_text_pages(filename, content)
    combined = "\n".join(text for _, text in pages).strip()
    if not combined:
        raise HTTPException(status_code=400, detail="Could not extract text from uploaded file.")
    return syllabus_service.extract_syllabus_draft(combined, filename=filename)


@router.post("/syllabus/extract-text", response_model=SyllabusDraft)
def extract_syllabus_from_text(payload: SyllabusTextRequest):
    return syllabus_service.extract_syllabus_draft(payload.text, filename=payload.filename)


@router.post("/syllabus/commit", response_model=SyllabusCommitResult, status_code=201)
def commit_syllabus(draft: SyllabusDraft, db: Session = Depends(get_db)):
    return syllabus_service.commit_syllabus_draft(db, draft)
