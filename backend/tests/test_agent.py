import json
from datetime import date
from types import SimpleNamespace

from google.genai import types

from app.config import Settings
from app.repositories import chat as chat_repo
from app.services import agent as agent_service


def test_system_instruction_includes_current_date():
    prompt = agent_service.build_system_instruction(today=date(2026, 12, 7))
    assert "2026-12-07" in prompt
    assert "Monday" in prompt


def test_demo_mode_stream_persists_message_and_trace(client):
    session = client.post("/api/chat/sessions", json={"title": "Study chat"}).json()
    resp = client.post(
        "/api/chat/stream",
        json={"session_id": session["id"], "message": "Add a task: Finish RAG evaluation report"},
    )
    assert resp.status_code == 200
    assert "event: tool_call" in resp.text
    assert "add_task" in resp.text
    assert "event: done" in resp.text

    # Verify DB state updated by tool call
    tasks = client.get("/api/tasks").json()
    assert any("Finish RAG evaluation report" in t["title"] for t in tasks)

    # Verify session history + trace stored
    detail = client.get(f"/api/chat/sessions/{session['id']}").json()
    assert len(detail["messages"]) == 2
    assert detail["messages"][1]["trace"] is not None
    assert detail["messages"][1]["trace"]["tool_calls"][0]["tool"] == "add_task"

    stats = client.get("/api/chat/traces").json()
    assert stats["total_runs"] == 1
    assert stats["tool_usage"]["add_task"] == 1


def test_explicit_live_agent_tool_calling_loop_with_mock_gemini(db_session):
    session = chat_repo.create_session(db_session, title="Live loop test")

    # Turn 1 returns a function_call; Turn 2 returns the final assistant answer.
    call_count = {"n": 0}

    class FakeModels:
        def generate_content(self, **_kwargs):
            call_count["n"] += 1
            if call_count["n"] == 1:
                fn_call = SimpleNamespace(
                    name="add_task", args={"title": "Read Attention paper", "priority": "high"}
                )
                return SimpleNamespace(
                    function_calls=[fn_call],
                    candidates=[
                        SimpleNamespace(
                            content=types.Content(
                                role="model", parts=[types.Part.from_text(text="")]
                            )
                        )
                    ],
                    text="",
                    usage_metadata=SimpleNamespace(
                        prompt_token_count=120, candidates_token_count=25
                    ),
                )
            return SimpleNamespace(
                function_calls=[],
                candidates=[],
                text="I added 'Read Attention paper' as a high-priority task.",
                usage_metadata=SimpleNamespace(prompt_token_count=180, candidates_token_count=18),
            )

    fake_client = SimpleNamespace(models=FakeModels())
    fake_settings = Settings(gemini_api_key="test-key", gemini_model="gemini-2.5-flash")

    events = list(
        agent_service.stream_agent_turn(
            db_session,
            session_id=session.id,
            user_message="Please add a high priority task to read the Attention paper",
            settings=fake_settings,
            llm_client=fake_client,
        )
    )
    raw = "".join(events)
    assert "event: tool_call" in raw
    assert "event: tool_result" in raw
    assert "event: done" in raw
    assert call_count["n"] == 2

    # Verify tokens & latency persisted in AgentTrace
    stats = chat_repo.get_trace_stats(db_session)
    assert stats.total_runs == 1
    assert stats.total_prompt_tokens == 300
    assert stats.total_completion_tokens == 43
    assert stats.recent_traces[0].mode == "live"
    assert (
        json.loads(json.dumps(stats.recent_traces[0].tool_calls[0].model_dump()))["tool"]
        == "add_task"
    )
