import json
from datetime import UTC, datetime

import numpy as np
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import AgentTrace, ChatMessage, ChatSession
from app.schemas import AgentTraceOut, Citation, ToolCallTrace, TraceStatsOut


def create_session(db: Session, title: str = "New chat") -> ChatSession:
    session = ChatSession(title=title.strip() or "New chat")
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


def list_sessions(db: Session) -> list[ChatSession]:
    stmt = select(ChatSession).order_by(ChatSession.updated_at.desc())
    return list(db.scalars(stmt).all())


def get_session(db: Session, session_id: str) -> ChatSession | None:
    return db.get(ChatSession, session_id)


def delete_session(db: Session, session_id: str) -> bool:
    session = db.get(ChatSession, session_id)
    if not session:
        return False
    db.delete(session)
    db.commit()
    return True


def append_message(
    db: Session,
    *,
    session_id: str,
    role: str,
    content: str,
    citations: list[dict] | None = None,
) -> ChatMessage:
    msg = ChatMessage(
        session_id=session_id,
        role=role,
        content=content,
        citations_json=json.dumps(citations) if citations else None,
    )
    db.add(msg)
    session = db.get(ChatSession, session_id)
    if session:
        session.updated_at = datetime.now(UTC)
        if session.title == "New chat" and role == "user":
            session.title = content.strip()[:60]
    db.commit()
    db.refresh(msg)
    return msg


def list_recent_messages(db: Session, session_id: str, limit: int = 12) -> list[ChatMessage]:
    stmt = (
        select(ChatMessage)
        .where(ChatMessage.session_id == session_id)
        .order_by(ChatMessage.created_at.desc())
        .limit(limit)
    )
    rows = list(db.scalars(stmt).all())
    rows.reverse()
    return rows


def list_all_messages(db: Session, session_id: str) -> list[ChatMessage]:
    stmt = (
        select(ChatMessage)
        .where(ChatMessage.session_id == session_id)
        .order_by(ChatMessage.created_at.asc())
    )
    return list(db.scalars(stmt).all())


def save_trace(
    db: Session,
    *,
    session_id: str,
    message_id: str | None,
    model: str,
    mode: str,
    tool_calls: list[dict],
    prompt_tokens: int,
    completion_tokens: int,
    total_latency_ms: float,
) -> AgentTrace:
    trace = AgentTrace(
        session_id=session_id,
        message_id=message_id,
        model=model,
        mode=mode,
        tool_calls_json=json.dumps(tool_calls),
        prompt_tokens=prompt_tokens,
        completion_tokens=completion_tokens,
        total_latency_ms=round(total_latency_ms, 2),
    )
    db.add(trace)
    db.commit()
    db.refresh(trace)
    return trace


def serialize_trace(trace: AgentTrace) -> AgentTraceOut:
    raw_calls = json.loads(trace.tool_calls_json or "[]")
    return AgentTraceOut(
        id=trace.id,
        session_id=trace.session_id,
        message_id=trace.message_id,
        model=trace.model,
        mode=trace.mode,
        tool_calls=[ToolCallTrace(**c) for c in raw_calls],
        prompt_tokens=trace.prompt_tokens,
        completion_tokens=trace.completion_tokens,
        total_latency_ms=trace.total_latency_ms,
        created_at=trace.created_at,
    )


def parse_citations(citations_json: str | None) -> list[Citation]:
    if not citations_json:
        return []
    return [Citation(**c) for c in json.loads(citations_json)]


def list_traces_by_session(db: Session, session_id: str) -> dict[str, AgentTraceOut]:
    stmt = select(AgentTrace).where(AgentTrace.session_id == session_id)
    traces = list(db.scalars(stmt).all())
    return {t.message_id: serialize_trace(t) for t in traces if t.message_id}


def get_trace_stats(db: Session, limit: int = 30) -> TraceStatsOut:
    all_traces = list(db.scalars(select(AgentTrace).order_by(AgentTrace.created_at.desc())).all())
    if not all_traces:
        return TraceStatsOut(
            total_runs=0,
            avg_latency_ms=0.0,
            p50_latency_ms=0.0,
            p95_latency_ms=0.0,
            total_prompt_tokens=0,
            total_completion_tokens=0,
            tool_usage={},
            recent_traces=[],
        )

    latencies = [t.total_latency_ms for t in all_traces]
    tool_usage: dict[str, int] = {}
    for t in all_traces:
        for call in json.loads(t.tool_calls_json or "[]"):
            name = call.get("tool", "unknown")
            tool_usage[name] = tool_usage.get(name, 0) + 1

    return TraceStatsOut(
        total_runs=len(all_traces),
        avg_latency_ms=round(float(np.mean(latencies)), 1),
        p50_latency_ms=round(float(np.percentile(latencies, 50)), 1),
        p95_latency_ms=round(float(np.percentile(latencies, 95)), 1),
        total_prompt_tokens=sum(t.prompt_tokens for t in all_traces),
        total_completion_tokens=sum(t.completion_tokens for t in all_traces),
        tool_usage=dict(sorted(tool_usage.items(), key=lambda kv: kv[1], reverse=True)),
        recent_traces=[serialize_trace(t) for t in all_traces[:limit]],
    )
