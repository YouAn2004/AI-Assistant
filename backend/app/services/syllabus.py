import re
from datetime import date

from google import genai
from google.genai import types
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.repositories import academic as academic_repo
from app.schemas import (
    WEEKDAYS,
    AssignmentCreate,
    ScheduleCreate,
    SyllabusAssignmentDraft,
    SyllabusCommitResult,
    SyllabusDraft,
    SyllabusScheduleDraft,
    SyllabusTestDraft,
    TestCreate,
)

_DAY_PATTERN = "|".join(WEEKDAYS)
_CLASS_RE = re.compile(
    rf"(?P<day>{_DAY_PATTERN})[s]?\s*(?:at\s+)?(?P<start>\d{{1,2}}:\d{{2}})"
    rf"(?:\s*[-–to]+\s*(?P<end>\d{{1,2}}:\d{{2}}))?"
    rf"(?:.*?(?:Room|Hall|Lab|LT|SR|Bldg)\s*[:#-]?\s*(?P<room>[A-Za-z0-9-]+))?",
    re.IGNORECASE,
)
_ISO_DATE_RE = re.compile(r"\b(20\d{2}-\d{2}-\d{2})\b")
_MONTH_DATE_RE = re.compile(
    r"\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|"
    r"Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)"
    r"\s+(\d{1,2})(?:,?\s*(20\d{2}))?\b",
    re.IGNORECASE,
)
_MONTHS = {
    "jan": 1,
    "feb": 2,
    "mar": 3,
    "apr": 4,
    "may": 5,
    "jun": 6,
    "jul": 7,
    "aug": 8,
    "sep": 9,
    "oct": 10,
    "nov": 11,
    "dec": 12,
}


def _pad_time(hhmm: str) -> str:
    h, m = hhmm.split(":")
    return f"{int(h):02d}:{int(m):02d}"


def _extract_date_from_line(line: str, default_year: int) -> str | None:
    iso = _ISO_DATE_RE.search(line)
    if iso:
        return iso.group(1)
    m = _MONTH_DATE_RE.search(line)
    if m:
        month_num = _MONTHS[m.group(1)[:3].lower()]
        day_num = int(m.group(2))
        year_num = int(m.group(3)) if m.group(3) else default_year
        try:
            return date(year_num, month_num, day_num).isoformat()
        except ValueError:
            return None
    return None


def _heuristic_extract_syllabus(text: str, filename: str) -> SyllabusDraft:
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    default_year = date.today().year

    course_name = ""
    for ln in lines[:5]:
        m = re.match(r"^(?:Course|Subject|Module)\s*[:|-]\s*(.+)$", ln, re.IGNORECASE)
        if m:
            course_name = m.group(1).strip()
            break
    if not course_name and lines:
        course_name = lines[0][:80]
    if not course_name:
        course_name = filename.rsplit(".", 1)[0]

    schedule_items: list[SyllabusScheduleDraft] = []
    assignments: list[SyllabusAssignmentDraft] = []
    tests: list[SyllabusTestDraft] = []

    for ln in lines:
        lower = ln.lower()

        # Classes / weekly lectures
        for match in _CLASS_RE.finditer(ln):
            day = match.group("day").capitalize()
            start = _pad_time(match.group("start"))
            end = _pad_time(match.group("end")) if match.group("end") else None
            room = (match.group("room") or "").strip()
            schedule_items.append(
                SyllabusScheduleDraft(
                    day=day,
                    start_time=start,
                    end_time=end,
                    subject=course_name,
                    room=room,
                )
            )

        found_date = _extract_date_from_line(ln, default_year)
        if not found_date:
            continue

        if any(k in lower for k in ("midterm", "exam", "final", "quiz", "test")):
            topics = ""
            topic_match = re.search(r"(?:topics?|covers?)\s*[:|-]\s*(.+)$", ln, re.IGNORECASE)
            if topic_match:
                topics = topic_match.group(1).strip()
            else:
                topics = re.sub(_ISO_DATE_RE, "", ln).strip(" -:|,")
            tests.append(
                SyllabusTestDraft(
                    subject=course_name,
                    date=found_date,
                    topics=topics[:200],
                )
            )
        elif any(
            k in lower
            for k in ("assignment", "homework", "lab", "project", "report", "essay", "due")
        ):
            title = re.sub(r"\b(due|by|on)\b.*$", "", ln, flags=re.IGNORECASE).strip(" -:|,")
            if not title or len(title) < 3:
                title = ln[:80]
            assignments.append(
                SyllabusAssignmentDraft(
                    title=title[:140],
                    subject=course_name,
                    due_date=found_date,
                    notes="",
                )
            )

    return SyllabusDraft(
        course_name=course_name,
        schedule_items=schedule_items,
        assignments=assignments,
        tests=tests,
    )


def extract_syllabus_draft(
    text: str,
    filename: str = "syllabus.txt",
    settings: Settings | None = None,
) -> SyllabusDraft:
    cfg = settings or get_settings()
    if cfg.is_live_llm:
        try:
            client = genai.Client(api_key=cfg.gemini_api_key)
            today_str = date.today().isoformat()
            prompt = (
                f"Today's date is {today_str}. Extract all recurring weekly class times, "
                "assignments/labs/projects with due dates, and upcoming tests/midterms/exams "
                "from the following university syllabus. Format all dates as YYYY-MM-DD and "
                "all times as 24-hour HH:MM.\n\n"
                f"Syllabus ({filename}):\n{text[:15000]}"
            )
            response = client.models.generate_content(
                model=cfg.gemini_model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=SyllabusDraft,
                ),
            )
            if response.text:
                return SyllabusDraft.model_validate_json(response.text)
        except Exception:
            pass

    return _heuristic_extract_syllabus(text, filename)


def commit_syllabus_draft(db: Session, draft: SyllabusDraft) -> SyllabusCommitResult:
    sch_count = 0
    asn_count = 0
    tst_count = 0

    for item in draft.schedule_items:
        payload = ScheduleCreate(
            day=item.day,
            start_time=item.start_time,
            end_time=item.end_time,
            subject=item.subject or draft.course_name or "Course",
            room=item.room,
        )
        academic_repo.create_schedule_item(db, payload)
        sch_count += 1

    for asn in draft.assignments:
        payload = AssignmentCreate(
            title=asn.title,
            subject=asn.subject or draft.course_name or "Course",
            due_date=asn.due_date,
            notes=asn.notes,
        )
        academic_repo.create_assignment(db, payload)
        asn_count += 1

    for tst in draft.tests:
        payload = TestCreate(
            subject=tst.subject or draft.course_name or "Course",
            date=tst.date,
            topics=tst.topics,
        )
        academic_repo.create_test(db, payload)
        tst_count += 1

    return SyllabusCommitResult(
        schedule_created=sch_count,
        assignments_created=asn_count,
        tests_created=tst_count,
    )
