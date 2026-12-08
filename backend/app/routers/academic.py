from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.repositories import academic as academic_repo
from app.repositories import documents as doc_repo
from app.schemas import (
    WEEKDAYS,
    AssignmentCreate,
    AssignmentOut,
    AssignmentUpdate,
    DashboardSummary,
    ScheduleCreate,
    ScheduleCreateResponse,
    ScheduleOut,
    StudyPlanRequest,
    StudyPlanResponse,
    TaskCreate,
    TaskOut,
    TaskUpdate,
    TestCreate,
    TestOut,
)
from app.services import ics_service, planner

router = APIRouter(prefix="/api", tags=["academic"])


@router.get("/dashboard/summary", response_model=DashboardSummary)
def get_dashboard_summary(db: Session = Depends(get_db)):
    settings = get_settings()
    today = date.today()
    weekday = WEEKDAYS[today.weekday()]
    schedule = academic_repo.list_schedule(db)
    tasks = academic_repo.list_tasks(db)
    assignments = academic_repo.list_assignments(db)
    tests = academic_repo.list_tests(db)
    docs = doc_repo.list_documents(db)

    todays_classes = [ScheduleOut.model_validate(s) for s in schedule if s.day == weekday]
    open_assignments = [a for a in assignments if a.status != "completed"]
    upcoming_tests = [t for t in tests if t.date >= today.isoformat()]

    return DashboardSummary(
        today=today.isoformat(),
        weekday=weekday,
        mode="live" if settings.is_live_llm else "demo",
        model=settings.gemini_model if settings.is_live_llm else "demo-deterministic-router",
        counts={
            "classes": len(schedule),
            "active_tasks": sum(1 for t in tasks if not t.completed),
            "open_assignments": len(open_assignments),
            "upcoming_tests": len(upcoming_tests),
            "documents": len(docs),
        },
        todays_classes=todays_classes,
        next_assignment=AssignmentOut.model_validate(open_assignments[0])
        if open_assignments
        else None,
        next_test=TestOut.model_validate(upcoming_tests[0]) if upcoming_tests else None,
    )


# --- Schedule ---
@router.get("/schedule", response_model=list[ScheduleOut])
def list_schedule(db: Session = Depends(get_db)):
    return academic_repo.list_schedule(db)


@router.post("/schedule", response_model=ScheduleCreateResponse, status_code=201)
def create_schedule_item(payload: ScheduleCreate, db: Session = Depends(get_db)):
    item, conflicts = academic_repo.create_schedule_item(db, payload)
    return ScheduleCreateResponse(
        item=ScheduleOut.model_validate(item),
        conflicts=[ScheduleOut.model_validate(c) for c in conflicts],
    )


@router.delete("/schedule/{item_id}", status_code=204)
def delete_schedule_item(item_id: str, db: Session = Depends(get_db)):
    if not academic_repo.delete_schedule_item(db, item_id):
        raise HTTPException(status_code=404, detail="Schedule item not found")
    return Response(status_code=204)


# --- Tasks ---
@router.get("/tasks", response_model=list[TaskOut])
def list_tasks(
    completed: bool | None = Query(default=None),
    db: Session = Depends(get_db),
):
    return academic_repo.list_tasks(db, completed=completed)


@router.post("/tasks", response_model=TaskOut, status_code=201)
def create_task(payload: TaskCreate, db: Session = Depends(get_db)):
    return academic_repo.create_task(db, payload)


@router.patch("/tasks/{task_id}", response_model=TaskOut)
def update_task(task_id: str, payload: TaskUpdate, db: Session = Depends(get_db)):
    task = academic_repo.update_task(db, task_id, payload)
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return task


@router.delete("/tasks/{task_id}", status_code=204)
def delete_task(task_id: str, db: Session = Depends(get_db)):
    if not academic_repo.delete_task(db, task_id):
        raise HTTPException(status_code=404, detail="Task not found")
    return Response(status_code=204)


# --- Assignments ---
@router.get("/assignments", response_model=list[AssignmentOut])
def list_assignments(
    status: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    return academic_repo.list_assignments(db, status=status)


@router.post("/assignments", response_model=AssignmentOut, status_code=201)
def create_assignment(payload: AssignmentCreate, db: Session = Depends(get_db)):
    return academic_repo.create_assignment(db, payload)


@router.patch("/assignments/{assignment_id}", response_model=AssignmentOut)
def update_assignment(
    assignment_id: str,
    payload: AssignmentUpdate,
    db: Session = Depends(get_db),
):
    item = academic_repo.update_assignment(db, assignment_id, payload)
    if not item:
        raise HTTPException(status_code=404, detail="Assignment not found")
    return item


@router.delete("/assignments/{assignment_id}", status_code=204)
def delete_assignment(assignment_id: str, db: Session = Depends(get_db)):
    if not academic_repo.delete_assignment(db, assignment_id):
        raise HTTPException(status_code=404, detail="Assignment not found")
    return Response(status_code=204)


# --- Tests ---
@router.get("/tests", response_model=list[TestOut])
def list_tests(db: Session = Depends(get_db)):
    return academic_repo.list_tests(db)


@router.post("/tests", response_model=TestOut, status_code=201)
def create_test(payload: TestCreate, db: Session = Depends(get_db)):
    return academic_repo.create_test(db, payload)


@router.delete("/tests/{test_id}", status_code=204)
def delete_test(test_id: str, db: Session = Depends(get_db)):
    if not academic_repo.delete_test(db, test_id):
        raise HTTPException(status_code=404, detail="Test not found")
    return Response(status_code=204)


# --- Study Planner & ICS Export ---
@router.post("/study-plan", response_model=StudyPlanResponse)
def build_study_plan(payload: StudyPlanRequest, db: Session = Depends(get_db)):
    return planner.generate_study_plan(
        db,
        days_ahead=payload.days_ahead,
        daily_hours=payload.daily_hours,
    )


@router.get("/export/ics")
def export_ics(db: Session = Depends(get_db)):
    ics_text = ics_service.build_ics_calendar(db)
    return Response(
        content=ics_text,
        media_type="text/calendar; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="synapse-schedule.ics"'},
    )
