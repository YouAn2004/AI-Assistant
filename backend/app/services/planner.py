from datetime import date, timedelta

from sqlalchemy.orm import Session

from app.repositories import academic as academic_repo
from app.schemas import WEEKDAYS, StudyBlock, StudyPlanResponse


def _to_minutes(hhmm: str) -> int:
    h, m = map(int, hhmm.split(":"))
    return h * 60 + m


def _to_hhmm(minutes: int) -> str:
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


def _free_windows(
    busy_intervals: list[tuple[int, int]], start_min: int = 9 * 60, end_min: int = 21 * 60
) -> list[tuple[int, int]]:
    merged: list[tuple[int, int]] = []
    for s, e in sorted(busy_intervals):
        if s >= end_min or e <= start_min:
            continue
        s, e = max(s, start_min), min(e, end_min)
        if merged and s <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], e))
        else:
            merged.append((s, e))

    windows: list[tuple[int, int]] = []
    cursor = start_min
    for s, e in merged:
        if s - cursor >= 60:
            windows.append((cursor, s))
        cursor = max(cursor, e)
    if end_min - cursor >= 60:
        windows.append((cursor, end_min))
    return windows


def generate_study_plan(
    db: Session,
    *,
    days_ahead: int = 7,
    daily_hours: float = 2.0,
    today: date | None = None,
) -> StudyPlanResponse:
    ref_today = today or date.today()
    schedule = academic_repo.list_schedule(db)
    tests = academic_repo.list_tests(db)
    assignments = [a for a in academic_repo.list_assignments(db) if a.status != "completed"]
    tasks = academic_repo.list_tasks(db, completed=False)

    # Build urgency-ranked backlog of study targets.
    targets: list[tuple[int, str, str, str, str]] = []
    for t in tests:
        delta = (date.fromisoformat(t.date) - ref_today).days
        if delta >= 0:
            urgency = max(delta, 0) * 2
            topics = f" ({t.topics})" if t.topics else ""
            targets.append(
                (
                    urgency,
                    "test",
                    t.subject,
                    f"Exam revision: {t.subject}{topics}",
                    f"Test scheduled in {delta} day(s) on {t.date}",
                )
            )

    for a in assignments:
        delta = (date.fromisoformat(a.due_date) - ref_today).days
        urgency = max(delta, 0) * 2 + 1
        targets.append(
            (
                urgency,
                "assignment",
                a.subject,
                f"Work on {a.title}",
                f"Assignment due in {max(delta, 0)} day(s) on {a.due_date}",
            )
        )

    for task in tasks[:3]:
        targets.append(
            (
                20,
                "task",
                "General",
                task.title,
                f"Pending {task.priority}-priority task",
            )
        )

    targets.sort(key=lambda item: item[0])
    if not targets:
        return StudyPlanResponse(
            generated_for_date=ref_today.isoformat(),
            total_blocks=0,
            blocks=[],
        )

    schedule_by_day: dict[str, list[tuple[int, int]]] = {d: [] for d in WEEKDAYS}
    for cls in schedule:
        schedule_by_day.setdefault(cls.day, []).append(
            (_to_minutes(cls.start_time), _to_minutes(cls.end_time))
        )

    blocks: list[StudyBlock] = []
    target_idx = 0
    block_minutes = 60
    max_daily_minutes = max(int(daily_hours * 60), 60)

    for offset in range(days_ahead):
        current_date = ref_today + timedelta(days=offset)
        weekday = WEEKDAYS[current_date.weekday()]
        windows = _free_windows(schedule_by_day.get(weekday, []))

        allocated = 0
        for w_start, w_end in windows:
            cursor = w_start
            while (
                cursor + block_minutes <= w_end and allocated + block_minutes <= max_daily_minutes
            ):
                _, kind, subject, focus, rationale = targets[target_idx % len(targets)]
                blocks.append(
                    StudyBlock(
                        date=current_date.isoformat(),
                        day=weekday,
                        start_time=_to_hhmm(cursor),
                        end_time=_to_hhmm(cursor + block_minutes),
                        focus=focus,
                        subject=subject,
                        kind=kind,  # type: ignore[arg-type]
                        rationale=rationale,
                    )
                )
                target_idx += 1
                cursor += block_minutes + 15  # 15-minute break between study blocks
                allocated += block_minutes
            if allocated >= max_daily_minutes:
                break

    return StudyPlanResponse(
        generated_for_date=ref_today.isoformat(),
        total_blocks=len(blocks),
        blocks=blocks,
    )
