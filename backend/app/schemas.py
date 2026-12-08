import re
from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

WEEKDAYS = (
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
)
WEEKDAY_ORDER = {day: idx for idx, day in enumerate(WEEKDAYS)}

_TIME_RE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")
_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _validate_day(value: str) -> str:
    normalised = value.strip().capitalize()
    if normalised not in WEEKDAY_ORDER:
        raise ValueError(f"Day must be one of: {', '.join(WEEKDAYS)}")
    return normalised


def _validate_time(value: str) -> str:
    v = value.strip()
    if not _TIME_RE.match(v):
        raise ValueError("Time must be in 24-hour HH:MM format (e.g. 09:00)")
    return v


def _validate_iso_date(value: str) -> str:
    v = value.strip()
    if not _DATE_RE.match(v):
        raise ValueError("Date must be in YYYY-MM-DD format")
    date.fromisoformat(v)
    return v


def _add_one_hour(start_time: str) -> str:
    hour, minute = map(int, start_time.split(":"))
    end_hour = min(hour + 1, 23)
    return f"{end_hour:02d}:{minute:02d}"


# --- Schedule ---
class ScheduleCreate(BaseModel):
    day: str
    start_time: str
    end_time: str | None = None
    subject: str = Field(min_length=1, max_length=160)
    room: str = Field(default="", max_length=120)

    @field_validator("day")
    @classmethod
    def check_day(cls, v: str) -> str:
        return _validate_day(v)

    @field_validator("start_time")
    @classmethod
    def check_start_time(cls, v: str) -> str:
        return _validate_time(v)

    @field_validator("end_time")
    @classmethod
    def check_end_time(cls, v: str | None) -> str | None:
        if v is None or not v.strip():
            return None
        return _validate_time(v)

    @model_validator(mode="after")
    def populate_end_time(self) -> "ScheduleCreate":
        if not self.end_time:
            self.end_time = _add_one_hour(self.start_time)
        if self.end_time <= self.start_time:
            raise ValueError("end_time must be after start_time")
        return self


class ScheduleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    day: str
    start_time: str
    end_time: str
    subject: str
    room: str
    created_at: datetime


class ScheduleCreateResponse(BaseModel):
    item: ScheduleOut
    conflicts: list[ScheduleOut] = Field(default_factory=list)


# --- Tasks ---
class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    priority: Literal["low", "medium", "high"] = "medium"
    due_date: str | None = None

    @field_validator("due_date")
    @classmethod
    def check_due_date(cls, v: str | None) -> str | None:
        if v is None or not v.strip():
            return None
        return _validate_iso_date(v)


class TaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=240)
    completed: bool | None = None
    priority: Literal["low", "medium", "high"] | None = None
    due_date: str | None = None

    @field_validator("due_date")
    @classmethod
    def check_due_date(cls, v: str | None) -> str | None:
        if v is None or not v.strip():
            return None
        return _validate_iso_date(v)


class TaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    completed: bool
    priority: str
    due_date: str | None
    created_at: datetime


# --- Assignments ---
class AssignmentCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    subject: str = Field(min_length=1, max_length=160)
    due_date: str
    status: Literal["pending", "in_progress", "completed"] = "pending"
    notes: str = ""

    @field_validator("due_date")
    @classmethod
    def check_due_date(cls, v: str) -> str:
        return _validate_iso_date(v)


class AssignmentUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=240)
    subject: str | None = Field(default=None, min_length=1, max_length=160)
    due_date: str | None = None
    status: Literal["pending", "in_progress", "completed"] | None = None
    notes: str | None = None

    @field_validator("due_date")
    @classmethod
    def check_due_date(cls, v: str | None) -> str | None:
        if v is None or not v.strip():
            return None
        return _validate_iso_date(v)


class AssignmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    subject: str
    due_date: str
    status: str
    notes: str
    created_at: datetime


# --- Tests ---
class TestCreate(BaseModel):
    subject: str = Field(min_length=1, max_length=160)
    date: str
    topics: str = ""

    @field_validator("date")
    @classmethod
    def check_date(cls, v: str) -> str:
        return _validate_iso_date(v)


class TestOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    subject: str
    date: str
    topics: str
    created_at: datetime


# --- Dashboard & Study Planner ---
class DashboardSummary(BaseModel):
    today: str
    weekday: str
    mode: Literal["live", "demo"]
    model: str
    counts: dict[str, int]
    todays_classes: list[ScheduleOut]
    next_assignment: AssignmentOut | None
    next_test: TestOut | None


class StudyPlanRequest(BaseModel):
    days_ahead: int = Field(default=7, ge=1, le=21)
    daily_hours: float = Field(default=2.0, ge=0.5, le=8.0)


class StudyBlock(BaseModel):
    date: str
    day: str
    start_time: str
    end_time: str
    focus: str
    subject: str
    kind: Literal["test", "assignment", "task"]
    rationale: str


class StudyPlanResponse(BaseModel):
    generated_for_date: str
    total_blocks: int
    blocks: list[StudyBlock]


# --- Documents & RAG ---
class DocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    filename: str
    title: str
    course: str | None
    page_count: int
    chunk_count: int
    created_at: datetime


class SearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=500)
    top_k: int = Field(default=5, ge=1, le=20)
    mode: Literal["bm25", "dense", "hybrid"] = "hybrid"
    document_id: str | None = None


class SearchResult(BaseModel):
    document_id: str
    document_title: str
    page_number: int
    chunk_index: int
    snippet: str
    score: float
    bm25_score: float
    dense_score: float


# --- Syllabus Structured Extraction (Human-in-the-Loop) ---
class SyllabusScheduleDraft(BaseModel):
    day: str
    start_time: str
    end_time: str | None = None
    subject: str
    room: str = ""


class SyllabusAssignmentDraft(BaseModel):
    title: str
    subject: str
    due_date: str
    notes: str = ""


class SyllabusTestDraft(BaseModel):
    subject: str
    date: str
    topics: str = ""


class SyllabusDraft(BaseModel):
    course_name: str = ""
    schedule_items: list[SyllabusScheduleDraft] = Field(default_factory=list)
    assignments: list[SyllabusAssignmentDraft] = Field(default_factory=list)
    tests: list[SyllabusTestDraft] = Field(default_factory=list)


class SyllabusTextRequest(BaseModel):
    text: str = Field(min_length=10)
    filename: str = "syllabus.txt"


class SyllabusCommitResult(BaseModel):
    schedule_created: int
    assignments_created: int
    tests_created: int


# --- Chat & Observability ---
class Citation(BaseModel):
    document_id: str
    document_title: str
    page_number: int
    snippet: str
    score: float = 0.0


class ToolCallTrace(BaseModel):
    tool: str
    args: dict[str, Any] = Field(default_factory=dict)
    result: str
    duration_ms: float
    ok: bool = True


class ChatSessionCreate(BaseModel):
    title: str = "New chat"


class ChatSessionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    created_at: datetime
    updated_at: datetime


class ChatMessageOut(BaseModel):
    id: str
    session_id: str
    role: str
    content: str
    citations: list[Citation] = Field(default_factory=list)
    trace: "AgentTraceOut | None" = None
    created_at: datetime


class ChatSessionDetail(ChatSessionOut):
    messages: list[ChatMessageOut] = Field(default_factory=list)


class ChatRequest(BaseModel):
    session_id: str | None = None
    message: str = Field(min_length=1, max_length=4000)


class AgentTraceOut(BaseModel):
    id: str
    session_id: str
    message_id: str | None
    model: str
    mode: str
    tool_calls: list[ToolCallTrace] = Field(default_factory=list)
    prompt_tokens: int
    completion_tokens: int
    total_latency_ms: float
    created_at: datetime


class TraceStatsOut(BaseModel):
    total_runs: int
    avg_latency_ms: float
    p50_latency_ms: float
    p95_latency_ms: float
    total_prompt_tokens: int
    total_completion_tokens: int
    tool_usage: dict[str, int]
    recent_traces: list[AgentTraceOut]
