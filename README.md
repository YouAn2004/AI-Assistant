# Synapse AI Assistant

An academic AI assistant and study workspace built with **FastAPI**, **Next.js (TypeScript)**, **SQLAlchemy 2.0**, and **Google Gemini**. Synapse combines an explicit multi-turn tool-calling agent loop, a hybrid BM25 + dense vector RAG pipeline over uploaded course notes, human-in-the-loop structured syllabus extraction, conflict-aware study planning, and an automated 40-case evaluation suite.

## Screenshots

### Assistant Workspace (Streaming Chat, Citations & Agent Trace)
![Synapse Assistant Workspace with Agent Trace and Citations](docs/screenshots/assistant-workspace.png)

### Evaluations & Live Agent Telemetry Dashboard
![Synapse Evaluations and Agent Telemetry Dashboard](docs/screenshots/evaluations-dashboard.png)

## Architecture

```mermaid
flowchart LR
    UI["Next.js App Router (TypeScript + Tailwind)"] -->|REST + SSE Stream| API["FastAPI Backend"]
    API --> AGENT["Explicit Multi-Turn Agent Loop"]
    API --> RAG["Hybrid RAG Pipeline (BM25 + Cosine RRF)"]
    API --> SYL["Structured Syllabus Extractor (HITL)"]
    API --> PLAN["Conflict-Aware Study Planner + ICS Export"]
    AGENT --> TOOLS["Typed Pydantic Tool Registry (16 Tools)"]
    TOOLS --> DB[("SQLite / SQLAlchemy 2.0")]
    RAG --> DB
    SYL --> DB
    AGENT -->|Gemini 2.5 Flash| LLM["Google GenAI API"]
    RAG -->|text-embedding-004| LLM
    EVAL["Offline & Live Eval Harness (40 Cases)"] --> AGENT
    EVAL --> RAG
    EVAL --> SYL
```

## AI Engineering Highlights

* **Explicit Multi-Turn Agent Loop & Observability (`backend/app/services/agent.py`)**: Replaces black-box SDK auto-calling with an explicit bounded loop (`max_steps = 6`) using Pydantic-validated tool schemas (`backend/app/services/tools.py`). Injects current date and weekday on every turn for relative date resolution, persists sliding-window conversation history, streams SSE events (`tool_call`, `tool_result`, `citation`, `token`, `done`), and logs latency and token usage into `agent_traces`.
* **Hybrid RAG Pipeline from Scratch (`backend/app/services/rag.py`)**: Parses `.pdf`, `.md`, and `.txt` lecture notes with page-aware overlapping chunking. Combines Okapi BM25 lexical scoring (`k1=1.5`, `b=0.75`) with NumPy dense cosine similarity via Reciprocal Rank Fusion (`score(d) = sum(1 / (60 + rank_i(d)))`), returning clickable document and page citations.
* **Human-in-the-Loop Structured Syllabus Extraction (`backend/app/services/syllabus.py`)**: Extracts weekly lectures, assignment deadlines, and exam dates from a syllabus into a Pydantic `SyllabusDraft` schema (`response_schema`), presenting an editable review table so users approve or filter items before committing to the database.
* **Automated Evaluation Suite (`backend/evals/`)**: 40-case golden benchmark covering tool routing (20 cases), RAG retrieval quality (15 queries measuring Recall@3 and MRR@5), and syllabus extraction F1 (5 cases). Runs deterministically in CI without API keys (`python -m evals.runner`) and supports `--live` mode against Gemini.
* **Zero-Friction Demo Mode**: When `GEMINI_API_KEY` is not configured, the backend falls back cleanly to a deterministic intent router paired with real BM25 retrieval and heuristic syllabus parsing so recruiters and reviewers can explore the full application immediately.

## Evaluation Benchmarks (Offline Suite)

| Metric | Score |
| :--- | :---: |
| Tool Routing Accuracy (20 cases) | 100.0% |
| RAG Recall@3 (15 queries) | 100.0% |
| RAG MRR@5 (15 queries) | 1.000 |
| Syllabus Extraction F1 (5 cases) | 94.7% |
| Overall Pass Rate | 39 / 40 (97.5%) |

## Quick Start

### 1. Configure Environment

Copy `.env.example` to `.env`. Leave `GEMINI_API_KEY` blank to run in Demo Mode, or provide a Gemini API key to enable live Gemini 2.5 Flash tool calling and embeddings.

```bash
cp .env.example .env
```

### 2. Run Locally (Backend + Frontend)

**Backend (FastAPI on port 8000):**

```bash
cd backend
uv venv .venv
uv pip install --python .venv/Scripts/python.exe -e ".[dev]"
.venv/Scripts/uvicorn.exe app.main:app --reload --port 8000
```

**Frontend (Next.js on port 3000):**

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` in your browser. On first boot against an empty database, Synapse seeds a sample CS/AI timetable, upcoming deadlines, and indexed machine learning lecture notes so every feature can be tested immediately.

### 3. Run with Docker Compose

```bash
docker compose up --build
```

## Testing, Linting & Evaluations

```bash
# Backend lint, unit/integration tests, and evaluation suite
cd backend
ruff check app evals tests
pytest -v
python -m evals.runner          # offline deterministic benchmark
python -m evals.runner --live   # live Gemini benchmark (requires GEMINI_API_KEY)

# Frontend typecheck, lint, and production build
cd frontend
npx tsc --noEmit
npm run lint
npm run build
```

## Project Structure

```text
.
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app, lifespan, CORS, healthcheck
│   │   ├── config.py            # Pydantic Settings (.env loading)
│   │   ├── db.py                # SQLAlchemy 2.0 engine & session management
│   │   ├── models.py            # ORM models (academic, documents, chat, traces)
│   │   ├── schemas.py           # Pydantic v2 validation & extraction schemas
│   │   ├── repositories/        # Database CRUD & telemetry aggregation
│   │   ├── services/            # Agent loop, hybrid RAG, syllabus HITL, planner, ICS
│   │   └── routers/             # REST & SSE API endpoints
│   ├── evals/                   # 40-case golden dataset & runner
│   └── tests/                   # Pytest unit & integration suite
├── frontend/
│   └── src/
│       ├── app/                 # Next.js App Router pages
│       ├── components/          # Sidebar, ChatWorkspace, TraceInspector
│       └── lib/                 # Typed API client & SSE stream parser
├── .github/workflows/ci.yml     # GitHub Actions CI (backend + frontend)
└── docker-compose.yml
```

## Licence

This project is licensed under the MIT Licence. See [LICENSE](LICENSE) for details.
