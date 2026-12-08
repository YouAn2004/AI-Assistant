import json
import re
import time
from collections.abc import Generator
from datetime import date
from typing import Any

from google import genai
from google.genai import types
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.repositories import chat as chat_repo
from app.schemas import WEEKDAYS
from app.services.tools import execute_tool, to_gemini_function_declarations

MAX_AGENT_STEPS = 6


def build_system_instruction(today: date | None = None) -> str:
    ref = today or date.today()
    weekday = WEEKDAYS[ref.weekday()]
    return (
        f"You are Synapse, an academic study assistant. Today is {ref.isoformat()} ({weekday}).\n"
        "You help university students manage their weekly class schedule, tasks, assignments, "
        "upcoming tests, study plans, and uploaded course notes.\n"
        "Rules:\n"
        "- Always use the provided tools to read or modify academic data rather than guessing.\n"
        "- Resolve relative dates (such as 'tomorrow', 'next Monday', or 'this Friday') into "
        "YYYY-MM-DD using today's date.\n"
        "- For conceptual study questions, call search_course_notes first and cite the document "
        "title and page number in your answer.\n"
        "- Be concise, clear, and factual."
    )


def route_demo_intent(message: str) -> list[tuple[str, dict[str, Any]]]:
    """Deterministic intent router used in Demo Mode (when GEMINI_API_KEY is unset) and offline evals."""
    text = message.strip()
    lower = text.lower()

    # Add task
    m_task = re.match(
        r"^(?:please\s+)?add\s+(?:a\s+)?(?:task|todo|to-do)\s*[:|-]?\s*(.+)$", text, re.IGNORECASE
    )
    if m_task:
        title = m_task.group(1).strip()
        priority = "high" if "high priority" in lower or "urgent" in lower else "medium"
        title = re.sub(
            r"\b(with\s+)?(high|low|medium)\s+priority\b", "", title, flags=re.IGNORECASE
        ).strip(" ,.-")
        return [("add_task", {"title": title or text, "priority": priority})]

    # Add assignment
    m_asn = re.search(
        r"add\s+(?:an?\s+)?assignment\s+(.+?)\s+(?:for|in)\s+(.+?)\s+(?:due(?:\s+on)?)\s+(\d{4}-\d{2}-\d{2})",
        text,
        re.IGNORECASE,
    )
    if m_asn:
        return [
            (
                "add_assignment",
                {
                    "title": m_asn.group(1).strip(" '\""),
                    "subject": m_asn.group(2).strip(" '\""),
                    "due_date": m_asn.group(3),
                },
            )
        ]

    # Add test
    m_test = re.search(
        r"add\s+(?:an?\s+)?(?:test|exam|midterm)\s+(?:for|in)\s+(.+?)\s+on\s+(\d{4}-\d{2}-\d{2})(?:\s+(?:covering|topics?)\s*[:|-]?\s*(.+))?$",
        text,
        re.IGNORECASE,
    )
    if m_test:
        return [
            (
                "add_test",
                {
                    "subject": m_test.group(1).strip(" '\""),
                    "date": m_test.group(2),
                    "topics": (m_test.group(3) or "").strip(),
                },
            )
        ]

    # Add class to schedule
    m_cls = re.search(
        r"add\s+(?:a\s+)?class\s+(.+?)\s+on\s+(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\s+(?:at\s+)?(\d{2}:\d{2})(?:\s+in\s+(.+))?$",
        text,
        re.IGNORECASE,
    )
    if m_cls:
        return [
            (
                "add_schedule_item",
                {
                    "subject": m_cls.group(1).strip(" '\""),
                    "day": m_cls.group(2).capitalize(),
                    "start_time": m_cls.group(3),
                    "room": (m_cls.group(4) or "").strip(),
                },
            )
        ]

    # Study plan
    if any(k in lower for k in ("study plan", "plan my study", "revision plan", "study schedule")):
        return [("generate_study_plan", {"days_ahead": 7, "daily_hours": 2.0})]

    # Multi-step overview ("what do I have coming up", "summary", "this week")
    if any(k in lower for k in ("coming up", "this week", "overview", "summary", "deadlines")):
        return [("get_assignments", {}), ("get_tests", {}), ("get_tasks", {})]

    # Schedule query
    if any(k in lower for k in ("schedule", "timetable", "classes", "lectures")):
        return [("get_schedule", {})]

    # Tasks query
    if any(k in lower for k in ("task", "todo", "to-do", "to do")):
        return [("get_tasks", {})]

    # Assignments query
    if any(k in lower for k in ("assignment", "homework", "coursework", "lab report")):
        return [("get_assignments", {})]

    # Tests query
    if any(k in lower for k in ("test", "exam", "midterm", "quiz")):
        return [("get_tests", {})]

    # Default: search uploaded course notes via hybrid RAG
    return [("search_course_notes", {"query": text, "top_k": 3})]


def _format_sse(event: str, data: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def _build_demo_answer(tool_traces: list[dict[str, Any]], citations: list[dict[str, Any]]) -> str:
    if not tool_traces:
        return "I can help with your schedule, tasks, assignments, tests, study plan, and uploaded course notes."

    if len(tool_traces) == 1 and tool_traces[0]["tool"] == "search_course_notes":
        if not citations:
            return (
                "I searched your indexed course notes but found no matching passages for that query. "
                "Try uploading notes in the Knowledge tab or asking about your schedule, tasks, assignments, or tests."
            )
        top = citations[0]
        body = (
            f"Based on your notes in **{top['document_title']}** (p.{top['page_number']}):\n\n"
            f"> {top['snippet']}\n\n"
        )
        if len(citations) > 1:
            others = ", ".join(
                f"{c['document_title']} (p.{c['page_number']})" for c in citations[1:]
            )
            body += f"Additional relevant references: {others}."
        return body

    sections = []
    for trace in tool_traces:
        sections.append(trace["result"])
    return "\n\n".join(sections)


def stream_agent_turn(
    db: Session,
    *,
    session_id: str,
    user_message: str,
    settings: Settings | None = None,
    llm_client: Any | None = None,
) -> Generator[str, None, None]:
    cfg = settings or get_settings()
    t0 = time.perf_counter()

    # Load prior history BEFORE saving current user message so live contents don't duplicate.
    history = chat_repo.list_recent_messages(db, session_id, limit=12)
    chat_repo.append_message(db, session_id=session_id, role="user", content=user_message)

    tool_traces: list[dict[str, Any]] = []
    all_citations: list[dict[str, Any]] = []
    prompt_tokens = 0
    completion_tokens = 0
    answer_text = ""
    mode = "live" if (cfg.is_live_llm or llm_client is not None) else "demo"
    model_name = cfg.gemini_model if mode == "live" else "demo-deterministic-router"

    try:
        if mode == "live":
            client = llm_client or genai.Client(api_key=cfg.gemini_api_key)
            contents: list[types.Content] = []
            for msg in history:
                role = "user" if msg.role == "user" else "model"
                contents.append(
                    types.Content(role=role, parts=[types.Part.from_text(text=msg.content)])
                )
            contents.append(
                types.Content(role="user", parts=[types.Part.from_text(text=user_message)])
            )

            gen_config = types.GenerateContentConfig(
                system_instruction=build_system_instruction(),
                tools=[types.Tool(function_declarations=to_gemini_function_declarations())],
                automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
            )

            for _ in range(MAX_AGENT_STEPS):
                response = client.models.generate_content(
                    model=cfg.gemini_model,
                    contents=contents,
                    config=gen_config,
                )
                usage = getattr(response, "usage_metadata", None)
                if usage is not None:
                    prompt_tokens += int(getattr(usage, "prompt_token_count", 0) or 0)
                    completion_tokens += int(getattr(usage, "candidates_token_count", 0) or 0)

                fn_calls = getattr(response, "function_calls", None) or []
                if not fn_calls:
                    answer_text = (getattr(response, "text", None) or "").strip() or "Done."
                    break

                # Append model's tool-call turn
                if getattr(response, "candidates", None):
                    contents.append(response.candidates[0].content)

                response_parts: list[types.Part] = []
                for call in fn_calls:
                    call_name = call.name
                    call_args = dict(call.args or {})
                    yield _format_sse("tool_call", {"tool": call_name, "args": call_args})

                    step_start = time.perf_counter()
                    result_text, citations, ok = execute_tool(
                        db, call_name, call_args, settings=cfg
                    )
                    step_ms = round((time.perf_counter() - step_start) * 1000, 2)

                    trace_entry = {
                        "tool": call_name,
                        "args": call_args,
                        "result": result_text,
                        "duration_ms": step_ms,
                        "ok": ok,
                    }
                    tool_traces.append(trace_entry)
                    yield _format_sse("tool_result", trace_entry)

                    for cit in citations:
                        all_citations.append(cit)
                        yield _format_sse("citation", cit)

                    response_parts.append(
                        types.Part.from_function_response(
                            name=call_name,
                            response={"result": result_text},
                        )
                    )

                contents.append(types.Content(role="user", parts=response_parts))
            else:
                answer_text = (
                    "Reached maximum tool steps for this turn. Please check the trace details."
                )
        else:
            planned_calls = route_demo_intent(user_message)
            for call_name, call_args in planned_calls:
                yield _format_sse("tool_call", {"tool": call_name, "args": call_args})
                step_start = time.perf_counter()
                result_text, citations, ok = execute_tool(db, call_name, call_args, settings=cfg)
                step_ms = round((time.perf_counter() - step_start) * 1000, 2)

                trace_entry = {
                    "tool": call_name,
                    "args": call_args,
                    "result": result_text,
                    "duration_ms": step_ms,
                    "ok": ok,
                }
                tool_traces.append(trace_entry)
                yield _format_sse("tool_result", trace_entry)

                for cit in citations:
                    all_citations.append(cit)
                    yield _format_sse("citation", cit)

            answer_text = _build_demo_answer(tool_traces, all_citations)

        # Stream answer tokens cleanly
        words = answer_text.split(" ")
        chunk_size = 6
        for i in range(0, len(words), chunk_size):
            piece = " ".join(words[i : i + chunk_size])
            if i + chunk_size < len(words):
                piece += " "
            yield _format_sse("token", {"text": piece})

        total_ms = round((time.perf_counter() - t0) * 1000, 2)
        assistant_msg = chat_repo.append_message(
            db,
            session_id=session_id,
            role="assistant",
            content=answer_text,
            citations=all_citations,
        )
        trace_row = chat_repo.save_trace(
            db,
            session_id=session_id,
            message_id=assistant_msg.id,
            model=model_name,
            mode=mode,
            tool_calls=tool_traces,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            total_latency_ms=total_ms,
        )
        yield _format_sse(
            "done",
            {
                "session_id": session_id,
                "message_id": assistant_msg.id,
                "trace_id": trace_row.id,
                "mode": mode,
                "model": model_name,
                "total_latency_ms": total_ms,
                "prompt_tokens": prompt_tokens,
                "completion_tokens": completion_tokens,
            },
        )
    except Exception as exc:
        yield _format_sse("error", {"message": str(exc)})
