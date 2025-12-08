import os
import json
import uuid
import datetime
import streamlit as st

from .config import DATA_FILE

def new_id() -> str:
    return str(uuid.uuid4())

def init_session_state():
    """Initialize default session_state keys if missing."""
    if "page" not in st.session_state:
        st.session_state.page = "Chat"

    if "messages" not in st.session_state:
        st.session_state.messages = [
            {
                "role": "assistant",
                "content": (
                    "Hello! I'm **synapse-assistant** \n\n"
                    "I can help you manage your **schedule, tasks, assignments, and tests**."
                ),
            }
        ]

    if "todos" not in st.session_state:
        st.session_state.todos = []

    if "assignments" not in st.session_state:
        st.session_state.assignments = []

    if "tests" not in st.session_state:
        st.session_state.tests = []

    if "schedule" not in st.session_state:
        st.session_state.schedule = [
            {"id": new_id(), "day": "Monday", "time": "09:00", "subject": "Mathematics", "room": "101"},
            {"id": new_id(), "day": "Monday", "time": "11:00", "subject": "Physics", "room": "Lab A"},
            {"id": new_id(), "day": "Tuesday", "time": "10:00", "subject": "History", "room": "204"},
            {"id": new_id(), "day": "Wednesday", "time": "09:00", "subject": "Mathematics", "room": "101"},
        ]


def load_persisted_state():
    """Override defaults with data from JSON file, if it exists."""
    if not os.path.exists(DATA_FILE):
        return

    try:
        with open(DATA_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)

        for key in ["todos", "assignments", "tests", "schedule"]:
            if key in data:
                st.session_state[key] = data[key]
    except Exception as e:
        print("Failed to load persisted state:", e)


def save_persisted_state():
    """Save current in-memory state to JSON file."""
    data = {
        "todos": st.session_state.get("todos", []),
        "assignments": st.session_state.get("assignments", []),
        "tests": st.session_state.get("tests", []),
        "schedule": st.session_state.get("schedule", []),
    }
    try:
        with open(DATA_FILE, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
    except Exception as e:
        print("Failed to save persisted state:", e)