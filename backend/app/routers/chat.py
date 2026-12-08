from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.db import get_db
from app.repositories import chat as chat_repo
from app.schemas import (
    ChatMessageOut,
    ChatRequest,
    ChatSessionCreate,
    ChatSessionDetail,
    ChatSessionOut,
    TraceStatsOut,
)
from app.services import agent as agent_service

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.get("/sessions", response_model=list[ChatSessionOut])
def list_sessions(db: Session = Depends(get_db)):
    return chat_repo.list_sessions(db)


@router.post("/sessions", response_model=ChatSessionOut, status_code=201)
def create_session(payload: ChatSessionCreate, db: Session = Depends(get_db)):
    return chat_repo.create_session(db, title=payload.title)


@router.get("/sessions/{session_id}", response_model=ChatSessionDetail)
def get_session_detail(session_id: str, db: Session = Depends(get_db)):
    session = chat_repo.get_session(db, session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Chat session not found")

    messages = chat_repo.list_all_messages(db, session_id)
    traces_by_msg = chat_repo.list_traces_by_session(db, session_id)

    return ChatSessionDetail(
        id=session.id,
        title=session.title,
        created_at=session.created_at,
        updated_at=session.updated_at,
        messages=[
            ChatMessageOut(
                id=m.id,
                session_id=m.session_id,
                role=m.role,
                content=m.content,
                citations=chat_repo.parse_citations(m.citations_json),
                trace=traces_by_msg.get(m.id),
                created_at=m.created_at,
            )
            for m in messages
        ],
    )


@router.delete("/sessions/{session_id}", status_code=204)
def delete_session(session_id: str, db: Session = Depends(get_db)):
    if not chat_repo.delete_session(db, session_id):
        raise HTTPException(status_code=404, detail="Chat session not found")
    return Response(status_code=204)


@router.post("/stream")
def stream_chat(payload: ChatRequest, db: Session = Depends(get_db)):
    session_id = payload.session_id
    if session_id:
        session = chat_repo.get_session(db, session_id)
        if not session:
            raise HTTPException(status_code=404, detail="Chat session not found")
    else:
        session = chat_repo.create_session(db, title=payload.message[:60])
        session_id = session.id

    generator = agent_service.stream_agent_turn(
        db,
        session_id=session_id,
        user_message=payload.message,
    )
    return StreamingResponse(
        generator,
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Session-Id": session_id,
        },
    )


@router.get("/traces", response_model=TraceStatsOut)
def get_traces(db: Session = Depends(get_db)):
    return chat_repo.get_trace_stats(db)
