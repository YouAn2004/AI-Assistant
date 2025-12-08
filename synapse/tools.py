import datetime
import streamlit as st

from .state import new_id, save_persisted_state

def switch_page(page_name: str) -> str:
    valid_pages = ["Chat", "Schedule", "Tasks", "Assignments", "Tests"]
    if page_name in valid_pages:
        st.session_state.page = page_name
        return f"Navigated to {page_name}."
    return f"Page '{page_name}' not found. Available pages: {', '.join(valid_pages)}."

def add_todo(task: str) -> str:
    st.session_state.todos.append({"id": new_id(), "task": task, "completed": False})
    save_persisted_state()
    return f"Added task: {task}"

def get_todos() -> str:
    if not st.session_state.todos:
        return "You have no tasks yet."
    lines = []
    for t in st.session_state.todos:
        status = "✅" if t["completed"] else "⬜"
        lines.append(f"{status} {t['task']} (id={t['id']})")
    return "\n".join(lines)

def add_assignment(title: str, subject: str, due_date: str) -> str:
    st.session_state.assignments.append(
        {"id": new_id(), "title": title, "subject": subject, "due_date": due_date}
    )
    save_persisted_state()
    return f"Added assignment: {title} ({subject}) due on {due_date}."

def get_assignments() -> str:
    if not st.session_state.assignments:
        return "You don't have any assignments saved."
    lines = []
    for a in st.session_state.assignments:
        lines.append(f"- {a['title']} ({a['subject']}) due {a['due_date']} (id={a['id']})")
    return "\n".join(lines)

def remove_assignment(assignment_id: str) -> str:
    before = len(st.session_state.assignments)
    st.session_state.assignments = [a for a in st.session_state.assignments if a["id"] != assignment_id]
    if len(st.session_state.assignments) < before:
        save_persisted_state()
        return "Assignment removed."
    return "Assignment ID not found."

def add_test(subject: str, date: str, topics: str = "") -> str:
    st.session_state.tests.append(
        {"id": new_id(), "subject": subject, "date": date, "topics": topics}
    )
    save_persisted_state()
    return f"Added test for {subject} on {date}."

def get_tests() -> str:
    if not st.session_state.tests:
        return "You don't have any upcoming tests."
    lines = []
    for t in st.session_state.tests:
        line = f"- {t['subject']} on {t['date']}"
        if t["topics"]:
            line += f" (topics: {t['topics']})"
        line += f" (id={t['id']})"
        lines.append(line)
    return "\n".join(lines)

def get_schedule() -> str:
    if not st.session_state.schedule:
        return "Your schedule is currently empty."
    lines = []
    for s in sorted(st.session_state.schedule, key=lambda x: (x["day"], x["time"])):
        lines.append(f"- {s['day']} {s['time']}: {s['subject']} in {s['room']} (id={s['id']})")
    return "\n".join(lines)

def remove_schedule_item(item_id: str) -> str:
    before = len(st.session_state.schedule)
    st.session_state.schedule = [s for s in st.session_state.schedule if s["id"] != item_id]
    if len(st.session_state.schedule) < before:
        save_persisted_state()
        return "Schedule item removed successfully."
    return "Schedule item ID not found."

# list of tools exposed to the LLM
TOOLS_LIST = [
    switch_page,
    add_todo,
    get_todos,
    add_assignment,
    get_assignments,
    remove_assignment,
    add_test,
    get_tests,
    get_schedule,
    remove_schedule_item,
]