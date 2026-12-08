from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Literal

from google.genai import types
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy.orm import Session

from app.config import Settings
from app.repositories import academic as academic_repo
from app.schemas import (
    AssignmentCreate,
    AssignmentUpdate,
    ScheduleCreate,
    TaskCreate,
    TaskUpdate,
    TestCreate,
)
from app.services import planner as planner_service
from app.services import rag as rag_service


# --- Tool Argument Schemas ---
class EmptyArgs(BaseModel):
    pass


class AddScheduleArgs(BaseModel):
    day: str = Field(description="Weekday name, e.g. Monday, Tuesday, Wednesday, Thursday, Friday.")
    start_time: str = Field(description="Start time in 24-hour HH:MM format, e.g. 09:00.")
    end_time: str | None = Field(default=None, description="Optional end time in HH:MM format.")
    subject: str = Field(description="Course or class name.")
    room: str = Field(default="", description="Room or lecture theatre location.")


class RemoveByIdArgs(BaseModel):
    item_id: str = Field(description="UUID of the item to remove.")


class AddTaskArgs(BaseModel):
    title: str = Field(description="Short actionable task description.")
    priority: Literal["low", "medium", "high"] = Field(
        default="medium", description="Task priority."
    )
    due_date: str | None = Field(
        default=None, description="Optional due date in YYYY-MM-DD format."
    )


class ToggleTaskArgs(BaseModel):
    task_id: str = Field(description="UUID of the task to update.")
    completed: bool = Field(description="True to mark completed, False for active.")


class AddAssignmentArgs(BaseModel):
    title: str = Field(description="Assignment title.")
    subject: str = Field(description="Course or subject name.")
    due_date: str = Field(description="Due date in YYYY-MM-DD format.")
    notes: str = Field(default="", description="Optional notes or instructions.")


class UpdateAssignmentStatusArgs(BaseModel):
    assignment_id: str = Field(description="UUID of the assignment.")
    status: Literal["pending", "in_progress", "completed"] = Field(
        description="New assignment status."
    )


class AddTestArgs(BaseModel):
    subject: str = Field(description="Course or subject name.")
    date: str = Field(description="Test date in YYYY-MM-DD format.")
    topics: str = Field(default="", description="Comma-separated exam topics.")


class SearchNotesArgs(BaseModel):
    query: str = Field(description="Search query for uploaded course notes and PDFs.")
    top_k: int = Field(default=4, ge=1, le=10, description="Number of passages to retrieve.")


class GenerateStudyPlanArgs(BaseModel):
    days_ahead: int = Field(default=7, ge=1, le=14, description="Number of days to plan.")
    daily_hours: float = Field(
        default=2.0, ge=1.0, le=6.0, description="Target study hours per day."
    )


@dataclass(frozen=True)
class ToolSpec:
    name: str
    description: str
    args_model: type[BaseModel]
    handler: Callable[[Session, Any, Settings | None], tuple[str, list[dict]]]


# --- Tool Handlers ---
def _get_schedule(
    db: Session, _args: EmptyArgs, _settings: Settings | None
) -> tuple[str, list[dict]]:
    items = academic_repo.list_schedule(db)
    if not items:
        return "Your weekly schedule is currently empty.", []
    lines = [
        f"- {s.day} {s.start_time}-{s.end_time}: {s.subject} (Room: {s.room or 'TBA'}, id={s.id})"
        for s in items
    ]
    return "\n".join(lines), []


def _add_schedule(
    db: Session, args: AddScheduleArgs, _settings: Settings | None
) -> tuple[str, list[dict]]:
    payload = ScheduleCreate(
        day=args.day,
        start_time=args.start_time,
        end_time=args.end_time,
        subject=args.subject,
        room=args.room,
    )
    item, conflicts = academic_repo.create_schedule_item(db, payload)
    msg = f"Added class: {item.subject} on {item.day} {item.start_time}-{item.end_time} ({item.room or 'TBA'})."
    if conflicts:
        conflict_names = ", ".join(f"{c.subject} ({c.start_time}-{c.end_time})" for c in conflicts)
        msg += f" Warning: overlaps with {conflict_names}."
    return msg, []


def _remove_schedule(
    db: Session, args: RemoveByIdArgs, _settings: Settings | None
) -> tuple[str, list[dict]]:
    ok = academic_repo.delete_schedule_item(db, args.item_id)
    return ("Schedule item removed." if ok else f"Schedule item {args.item_id} not found."), []


def _get_tasks(db: Session, _args: EmptyArgs, _settings: Settings | None) -> tuple[str, list[dict]]:
    tasks = academic_repo.list_tasks(db)
    if not tasks:
        return "You have no tasks.", []
    lines = [
        f"- [{'done' if t.completed else 'open'}] {t.title} "
        f"(priority={t.priority}, due={t.due_date or 'none'}, id={t.id})"
        for t in tasks
    ]
    return "\n".join(lines), []


def _add_task(db: Session, args: AddTaskArgs, _settings: Settings | None) -> tuple[str, list[dict]]:
    task = academic_repo.create_task(
        db,
        TaskCreate(title=args.title, priority=args.priority, due_date=args.due_date),
    )
    return f"Added task '{task.title}' (priority: {task.priority}, id={task.id}).", []


def _toggle_task(
    db: Session, args: ToggleTaskArgs, _settings: Settings | None
) -> tuple[str, list[dict]]:
    task = academic_repo.update_task(db, args.task_id, TaskUpdate(completed=args.completed))
    if not task:
        return f"Task {args.task_id} not found.", []
    state = "completed" if task.completed else "active"
    return f"Marked task '{task.title}' as {state}.", []


def _remove_task(
    db: Session, args: RemoveByIdArgs, _settings: Settings | None
) -> tuple[str, list[dict]]:
    ok = academic_repo.delete_task(db, args.item_id)
    return ("Task removed." if ok else f"Task {args.item_id} not found."), []


def _get_assignments(
    db: Session, _args: EmptyArgs, _settings: Settings | None
) -> tuple[str, list[dict]]:
    items = academic_repo.list_assignments(db)
    if not items:
        return "You have no assignments saved.", []
    lines = [
        f"- {a.title} ({a.subject}) due {a.due_date} [status={a.status}] (id={a.id})" for a in items
    ]
    return "\n".join(lines), []


def _add_assignment(
    db: Session, args: AddAssignmentArgs, _settings: Settings | None
) -> tuple[str, list[dict]]:
    item = academic_repo.create_assignment(
        db,
        AssignmentCreate(
            title=args.title,
            subject=args.subject,
            due_date=args.due_date,
            notes=args.notes,
        ),
    )
    return (
        f"Added assignment '{item.title}' ({item.subject}) due {item.due_date} (id={item.id}).",
        [],
    )


def _update_assignment_status(
    db: Session,
    args: UpdateAssignmentStatusArgs,
    _settings: Settings | None,
) -> tuple[str, list[dict]]:
    item = academic_repo.update_assignment(
        db,
        args.assignment_id,
        AssignmentUpdate(status=args.status),
    )
    if not item:
        return f"Assignment {args.assignment_id} not found.", []
    return f"Updated assignment '{item.title}' status to {item.status}.", []


def _remove_assignment(
    db: Session, args: RemoveByIdArgs, _settings: Settings | None
) -> tuple[str, list[dict]]:
    ok = academic_repo.delete_assignment(db, args.item_id)
    return ("Assignment removed." if ok else f"Assignment {args.item_id} not found."), []


def _get_tests(db: Session, _args: EmptyArgs, _settings: Settings | None) -> tuple[str, list[dict]]:
    items = academic_repo.list_tests(db)
    if not items:
        return "You have no upcoming tests.", []
    lines = [
        f"- {t.subject} on {t.date}"
        + (f" (topics: {t.topics})" if t.topics else "")
        + f" (id={t.id})"
        for t in items
    ]
    return "\n".join(lines), []


def _add_test(db: Session, args: AddTestArgs, _settings: Settings | None) -> tuple[str, list[dict]]:
    item = academic_repo.create_test(
        db,
        TestCreate(subject=args.subject, date=args.date, topics=args.topics),
    )
    return f"Added test for {item.subject} on {item.date} (id={item.id}).", []


def _remove_test(
    db: Session, args: RemoveByIdArgs, _settings: Settings | None
) -> tuple[str, list[dict]]:
    ok = academic_repo.delete_test(db, args.item_id)
    return ("Test removed." if ok else f"Test {args.item_id} not found."), []


def _search_notes(
    db: Session, args: SearchNotesArgs, settings: Settings | None
) -> tuple[str, list[dict]]:
    results = rag_service.hybrid_search(
        db,
        query=args.query,
        top_k=args.top_k,
        mode="hybrid",
        settings=settings,
    )
    if not results:
        return "No relevant passages found in uploaded course notes.", []

    citations = [
        {
            "document_id": r.document_id,
            "document_title": r.document_title,
            "page_number": r.page_number,
            "snippet": r.snippet,
            "score": r.score,
        }
        for r in results
    ]
    lines = [
        f"[{idx}] {r.document_title} (p.{r.page_number}, score={r.score:.3f}): {r.snippet}"
        for idx, r in enumerate(results, start=1)
    ]
    return "\n".join(lines), citations


def _generate_study_plan(
    db: Session,
    args: GenerateStudyPlanArgs,
    _settings: Settings | None,
) -> tuple[str, list[dict]]:
    plan = planner_service.generate_study_plan(
        db,
        days_ahead=args.days_ahead,
        daily_hours=args.daily_hours,
    )
    if not plan.blocks:
        return "No upcoming tests, assignments, or tasks found to schedule.", []
    lines = [
        f"- {b.date} ({b.day}) {b.start_time}-{b.end_time}: {b.focus} [{b.rationale}]"
        for b in plan.blocks[:10]
    ]
    return f"Generated {plan.total_blocks} conflict-free study blocks:\n" + "\n".join(lines), []


TOOL_SPECS: list[ToolSpec] = [
    ToolSpec(
        "get_schedule",
        "List the student's weekly class schedule in chronological order.",
        EmptyArgs,
        _get_schedule,
    ),
    ToolSpec(
        "add_schedule_item",
        "Add a recurring weekly class to the schedule and check for conflicts.",
        AddScheduleArgs,
        _add_schedule,
    ),
    ToolSpec(
        "remove_schedule_item",
        "Remove a class from the weekly schedule by its UUID.",
        RemoveByIdArgs,
        _remove_schedule,
    ),
    ToolSpec(
        "get_tasks",
        "List all tasks and their completion status and priority.",
        EmptyArgs,
        _get_tasks,
    ),
    ToolSpec("add_task", "Create a new task/to-do item.", AddTaskArgs, _add_task),
    ToolSpec("toggle_task", "Mark a task as completed or active.", ToggleTaskArgs, _toggle_task),
    ToolSpec("remove_task", "Delete a task by its UUID.", RemoveByIdArgs, _remove_task),
    ToolSpec(
        "get_assignments", "List all assignments sorted by due date.", EmptyArgs, _get_assignments
    ),
    ToolSpec(
        "add_assignment",
        "Create a new academic assignment with a YYYY-MM-DD due date.",
        AddAssignmentArgs,
        _add_assignment,
    ),
    ToolSpec(
        "update_assignment_status",
        "Update an assignment's status (pending, in_progress, completed).",
        UpdateAssignmentStatusArgs,
        _update_assignment_status,
    ),
    ToolSpec(
        "remove_assignment", "Delete an assignment by its UUID.", RemoveByIdArgs, _remove_assignment
    ),
    ToolSpec(
        "get_tests", "List all upcoming tests and exams sorted by date.", EmptyArgs, _get_tests
    ),
    ToolSpec("add_test", "Add an upcoming test or exam.", AddTestArgs, _add_test),
    ToolSpec("remove_test", "Delete an upcoming test by its UUID.", RemoveByIdArgs, _remove_test),
    ToolSpec(
        "search_course_notes",
        "Search uploaded course notes and PDFs using hybrid BM25 + vector retrieval and return cited passages.",
        SearchNotesArgs,
        _search_notes,
    ),
    ToolSpec(
        "generate_study_plan",
        "Generate a conflict-free study plan around the student's weekly class schedule, prioritising upcoming tests and assignments.",
        GenerateStudyPlanArgs,
        _generate_study_plan,
    ),
]

TOOL_REGISTRY: dict[str, ToolSpec] = {spec.name: spec for spec in TOOL_SPECS}


def _clean_json_schema(schema: dict[str, Any]) -> dict[str, Any]:
    cleaned = {k: v for k, v in schema.items() if k not in ("title", "$defs")}
    if "properties" in cleaned:
        props = {}
        for key, val in cleaned["properties"].items():
            if isinstance(val, dict):
                props[key] = {k: v for k, v in val.items() if k != "title"}
            else:
                props[key] = val
        cleaned["properties"] = props
    return cleaned


def to_gemini_function_declarations() -> list[types.FunctionDeclaration]:
    declarations: list[types.FunctionDeclaration] = []
    for spec in TOOL_SPECS:
        declarations.append(
            types.FunctionDeclaration(
                name=spec.name,
                description=spec.description,
                parameters_json_schema=_clean_json_schema(spec.args_model.model_json_schema()),
            )
        )
    return declarations


def execute_tool(
    db: Session,
    name: str,
    raw_args: dict[str, Any] | None,
    settings: Settings | None = None,
) -> tuple[str, list[dict], bool]:
    spec = TOOL_REGISTRY.get(name)
    if not spec:
        return f"Unknown tool '{name}'.", [], False
    try:
        validated = spec.args_model.model_validate(raw_args or {})
        result_text, citations = spec.handler(db, validated, settings)
        return result_text, citations, True
    except ValidationError as exc:
        return f"Invalid arguments for {name}: {exc.errors()[0]['msg']}", [], False
    except Exception as exc:
        return f"Tool {name} failed: {exc}", [], False
