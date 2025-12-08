import datetime
import streamlit as st

from .state import save_persisted_state
from .tools import (
    add_todo, remove_schedule_item,
    add_assignment, remove_assignment,
    add_test,
)
from .llm import ask_synapse

def render_sidebar():
    with st.sidebar:
        st.title("synapse-assistant")
        st.markdown("Student Assistant")
        st.divider()

        pages = ["Chat", "Schedule", "Tasks", "Assignments", "Tests"]
        for p in pages:
            btn_type = "primary" if st.session_state.page == p else "secondary"
            if st.button(p, type=btn_type, use_container_width=True):
                st.session_state.page = p
                st.rerun()

        st.divider()
        st.caption("v1.1.0 • Modular edition")

def render_chat():
    st.header("AI Assistant")

    for msg in st.session_state.messages:
        with st.chat_message(msg["role"]):
            st.markdown(msg["content"])

    prompt = st.chat_input("Ask me to add a task, check your schedule, etc...")
    if not prompt:
        return

    # user message
    st.session_state.messages.append({"role": "user", "content": prompt})
    with st.chat_message("user"):
        st.markdown(prompt)

    # assistant
    with st.chat_message("assistant"):
        try:
            with st.spinner("Thinking..."):
                answer = ask_synapse(prompt)
            st.markdown(answer)
            st.session_state.messages.append({"role": "assistant", "content": answer})
            st.rerun()
        except Exception as e:
            st.error(f"An error occurred: {e}")

def render_schedule():
    st.header("Weekly Schedule")

    # add class
    with st.expander("Add Class"):
        with st.form("add_class_form"):
            c1, c2, c3, c4 = st.columns(4)
            d = c1.selectbox("Day", ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"])
            t = c2.time_input("Time", datetime.time(9, 0))
            s = c3.text_input("Subject")
            r = c4.text_input("Room")
            if st.form_submit_button("Add to Schedule"):
                st.session_state.schedule.append(
                    {
                        "id": str(datetime.datetime.now().timestamp()),
                        "day": d,
                        "time": t.strftime("%H:%M"),
                        "subject": s,
                        "room": r,
                    }
                )
                save_persisted_state()
                st.rerun()

    days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]
    cols = st.columns(5)
    for i, day in enumerate(days):
        with cols[i]:
            st.subheader(day)
            day_items = [item for item in st.session_state.schedule if item["day"] == day]
            day_items.sort(key=lambda x: x["time"])
            if not day_items:
                st.caption("No classes")

            for item in day_items:
                with st.container(border=True):
                    st.markdown(f"**{item['subject']}**")
                    st.caption(f" {item['time']} |  {item['room']}")
                    st.caption(f"ID: `{item['id']}`")
                    if st.button("✖", key=f"del_sch_{item['id']}", help="Remove class"):
                        remove_schedule_item(item["id"])
                        st.rerun()

def render_tasks():
    st.header("Tasks & Todos")
    c1, c2 = st.columns([4, 1])
    with c1:
        new_task = st.text_input("New Task", key="new_task_input",
                                 label_visibility="collapsed",
                                 placeholder="Enter a new task...")
    with c2:
        if st.button("Add Task", type="primary"):
            if new_task:
                add_todo(new_task)
                st.rerun()

    if not st.session_state.todos:
        st.info("No tasks pending. Nice work!")

    for todo in st.session_state.todos[:]:
        col1, col2, col3 = st.columns([0.1, 0.8, 0.1])
        done = col1.checkbox("", value=todo["completed"], key=f"chk_{todo['id']}")
        if done != todo["completed"]:
            todo["completed"] = done
            save_persisted_state()
            st.rerun()

        if todo["completed"]:
            col2.markdown(f"~~{todo['task']}~~")
        else:
            col2.markdown(todo["task"])

        if col3.button("✖", key=f"del_todo_{todo['id']}"):
            st.session_state.todos.remove(todo)
            save_persisted_state()
            st.rerun()

def render_assignments():
    st.header("Assignments")

    with st.expander("New Assignment"):
        with st.form("new_assignment"):
            c1, c2, c3 = st.columns(3)
            title = c1.text_input("Title")
            subj = c2.text_input("Subject")
            due = c3.date_input("Due Date")
            if st.form_submit_button("Save Assignment"):
                if title and subj:
                    add_assignment(title, subj, str(due))
                    st.rerun()
                else:
                    st.warning("Please fill in title and subject.")

    if not st.session_state.assignments:
        st.info("No assignments due.")

    cols = st.columns(3)
    for i, a in enumerate(st.session_state.assignments):
        with cols[i % 3]:
            with st.container(border=True):
                st.caption(f"{a['subject']} • {a['due_date']}")
                st.markdown(f"#### {a['title']}")
                st.caption(f"ID: `{a['id']}`")
                if st.button("Mark Done", key=f"done_asn_{a['id']}", type="primary"):
                    remove_assignment(a["id"])
                    st.rerun()

def render_tests():
    st.header("Upcoming Tests")

    with st.form("new_test"):
        c1, c2, c3, c4 = st.columns([2, 2, 3, 1])
        subj = c1.text_input("Subject")
        date = c2.date_input("Date")
        topics = c3.text_input("Topics (Optional)")
        if c4.form_submit_button("Add"):
            if subj:
                add_test(subj, str(date), topics)
                st.rerun()
            else:
                st.warning("Please enter a subject.")

    if not st.session_state.tests:
        st.info("No tests added yet.")

    for t in st.session_state.tests[:]:
        with st.container(border=True):
            c1, c2 = st.columns([0.9, 0.1])
            c1.markdown(f"**{t['subject']}** on `{t['date']}`")
            if t["topics"]:
                c1.caption(f"Topics: {t['topics']}")
            c1.caption(f"ID: `{t['id']}`")
            if c2.button("✖", key=f"del_test_{t['id']}"):
                st.session_state.tests.remove(t)
                save_persisted_state()
                st.rerun()