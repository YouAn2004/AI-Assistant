from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Assignment, ScheduleItem, Task, TestItem
from app.schemas import (
    WEEKDAY_ORDER,
    AssignmentCreate,
    AssignmentUpdate,
    ScheduleCreate,
    TaskCreate,
    TaskUpdate,
    TestCreate,
)


# --- Schedule ---
def list_schedule(db: Session) -> list[ScheduleItem]:
    items = list(db.scalars(select(ScheduleItem)).all())
    items.sort(key=lambda x: (WEEKDAY_ORDER.get(x.day, 99), x.start_time, x.subject.lower()))
    return items


def find_schedule_conflicts(
    db: Session,
    day: str,
    start_time: str,
    end_time: str,
) -> list[ScheduleItem]:
    same_day = list(db.scalars(select(ScheduleItem).where(ScheduleItem.day == day)).all())
    conflicts = [
        item
        for item in same_day
        if not (end_time <= item.start_time or start_time >= item.end_time)
    ]
    conflicts.sort(key=lambda x: x.start_time)
    return conflicts


def create_schedule_item(
    db: Session, payload: ScheduleCreate
) -> tuple[ScheduleItem, list[ScheduleItem]]:
    end_time = payload.end_time or payload.start_time
    conflicts = find_schedule_conflicts(db, payload.day, payload.start_time, end_time)
    item = ScheduleItem(
        day=payload.day,
        start_time=payload.start_time,
        end_time=end_time,
        subject=payload.subject.strip(),
        room=payload.room.strip(),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item, conflicts


def delete_schedule_item(db: Session, item_id: str) -> bool:
    item = db.get(ScheduleItem, item_id)
    if not item:
        return False
    db.delete(item)
    db.commit()
    return True


# --- Tasks ---
def list_tasks(db: Session, completed: bool | None = None) -> list[Task]:
    stmt = select(Task)
    if completed is not None:
        stmt = stmt.where(Task.completed == completed)
    tasks = list(db.scalars(stmt).all())
    priority_rank = {"high": 0, "medium": 1, "low": 2}
    tasks.sort(
        key=lambda t: (
            t.completed,
            priority_rank.get(t.priority, 1),
            t.due_date or "9999-99-99",
            t.created_at,
        )
    )
    return tasks


def create_task(db: Session, payload: TaskCreate) -> Task:
    task = Task(
        title=payload.title.strip(),
        priority=payload.priority,
        due_date=payload.due_date,
        completed=False,
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return task


def update_task(db: Session, task_id: str, payload: TaskUpdate) -> Task | None:
    task = db.get(Task, task_id)
    if not task:
        return None
    if payload.title is not None:
        task.title = payload.title.strip()
    if payload.completed is not None:
        task.completed = payload.completed
    if payload.priority is not None:
        task.priority = payload.priority
    if payload.due_date is not None:
        task.due_date = payload.due_date
    db.commit()
    db.refresh(task)
    return task


def delete_task(db: Session, task_id: str) -> bool:
    task = db.get(Task, task_id)
    if not task:
        return False
    db.delete(task)
    db.commit()
    return True


# --- Assignments ---
def list_assignments(db: Session, status: str | None = None) -> list[Assignment]:
    stmt = select(Assignment)
    if status is not None:
        stmt = stmt.where(Assignment.status == status)
    items = list(db.scalars(stmt).all())
    items.sort(key=lambda a: (a.status == "completed", a.due_date, a.title.lower()))
    return items


def create_assignment(db: Session, payload: AssignmentCreate) -> Assignment:
    item = Assignment(
        title=payload.title.strip(),
        subject=payload.subject.strip(),
        due_date=payload.due_date,
        status=payload.status,
        notes=payload.notes.strip(),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


def update_assignment(
    db: Session, assignment_id: str, payload: AssignmentUpdate
) -> Assignment | None:
    item = db.get(Assignment, assignment_id)
    if not item:
        return None
    if payload.title is not None:
        item.title = payload.title.strip()
    if payload.subject is not None:
        item.subject = payload.subject.strip()
    if payload.due_date is not None:
        item.due_date = payload.due_date
    if payload.status is not None:
        item.status = payload.status
    if payload.notes is not None:
        item.notes = payload.notes.strip()
    db.commit()
    db.refresh(item)
    return item


def delete_assignment(db: Session, assignment_id: str) -> bool:
    item = db.get(Assignment, assignment_id)
    if not item:
        return False
    db.delete(item)
    db.commit()
    return True


# --- Tests ---
def list_tests(db: Session) -> list[TestItem]:
    items = list(db.scalars(select(TestItem)).all())
    items.sort(key=lambda t: (t.date, t.subject.lower()))
    return items


def create_test(db: Session, payload: TestCreate) -> TestItem:
    item = TestItem(
        subject=payload.subject.strip(),
        date=payload.date,
        topics=payload.topics.strip(),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


def delete_test(db: Session, test_id: str) -> bool:
    item = db.get(TestItem, test_id)
    if not item:
        return False
    db.delete(item)
    db.commit()
    return True
