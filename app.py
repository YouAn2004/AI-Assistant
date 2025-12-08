import streamlit as st

from synapse.state import init_session_state, load_persisted_state
from synapse.ui import (
    render_sidebar,
    render_chat,
    render_schedule,
    render_tasks,
    render_assignments,
    render_tests,
)

st.set_page_config(
    page_title="synapse-assistant Student Assistant",
    layout="wide",
    initial_sidebar_state="expanded",
)

# custom css
st.markdown(
    """
    <style>
        .stButton>button {
            width: 100%;
            page_icon="",
            border-radius: 8px;
        }
        .block-container {
            padding-top: 2rem;
        }
    </style>
    """,
    unsafe_allow_html=True,
)

# init and load persisted JSON
init_session_state()
load_persisted_state()

# sidebar + router
render_sidebar()

if st.session_state.page == "Chat":
    render_chat()
elif st.session_state.page == "Schedule":
    render_schedule()
elif st.session_state.page == "Tasks":
    render_tasks()
elif st.session_state.page == "Assignments":
    render_assignments()
elif st.session_state.page == "Tests":
    render_tests()