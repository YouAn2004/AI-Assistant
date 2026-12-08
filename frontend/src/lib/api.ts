import type {
  AssignmentItem,
  ChatSession,
  ChatSessionDetail,
  Citation,
  DashboardSummary,
  DocumentItem,
  EvalReport,
  ScheduleCreateResponse,
  ScheduleItem,
  SearchResult,
  StudyPlanResponse,
  SyllabusCommitResult,
  SyllabusDraft,
  TaskItem,
  TestItem,
  ToolCallTrace,
  TraceStats,
} from "./types";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed (${res.status})`);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export const api = {
  getSummary: () => request<DashboardSummary>("/api/dashboard/summary"),

  // Schedule
  listSchedule: () => request<ScheduleItem[]>("/api/schedule"),
  createSchedule: (payload: {
    day: string;
    start_time: string;
    end_time?: string;
    subject: string;
    room: string;
  }) =>
    request<ScheduleCreateResponse>("/api/schedule", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteSchedule: (id: string) => request<void>(`/api/schedule/${id}`, { method: "DELETE" }),
  generateStudyPlan: (days_ahead = 7, daily_hours = 2) =>
    request<StudyPlanResponse>("/api/study-plan", {
      method: "POST",
      body: JSON.stringify({ days_ahead, daily_hours }),
    }),
  icsExportUrl: `${API_BASE}/api/export/ics`,

  // Tasks
  listTasks: () => request<TaskItem[]>("/api/tasks"),
  createTask: (payload: { title: string; priority: "low" | "medium" | "high"; due_date?: string | null }) =>
    request<TaskItem>("/api/tasks", { method: "POST", body: JSON.stringify(payload) }),
  updateTask: (id: string, payload: Partial<Pick<TaskItem, "title" | "completed" | "priority" | "due_date">>) =>
    request<TaskItem>(`/api/tasks/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteTask: (id: string) => request<void>(`/api/tasks/${id}`, { method: "DELETE" }),

  // Assignments
  listAssignments: () => request<AssignmentItem[]>("/api/assignments"),
  createAssignment: (payload: {
    title: string;
    subject: string;
    due_date: string;
    status?: "pending" | "in_progress" | "completed";
    notes?: string;
  }) =>
    request<AssignmentItem>("/api/assignments", { method: "POST", body: JSON.stringify(payload) }),
  updateAssignment: (
    id: string,
    payload: Partial<Pick<AssignmentItem, "title" | "subject" | "due_date" | "status" | "notes">>,
  ) =>
    request<AssignmentItem>(`/api/assignments/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteAssignment: (id: string) => request<void>(`/api/assignments/${id}`, { method: "DELETE" }),

  // Tests
  listTests: () => request<TestItem[]>("/api/tests"),
  createTest: (payload: { subject: string; date: string; topics: string }) =>
    request<TestItem>("/api/tests", { method: "POST", body: JSON.stringify(payload) }),
  deleteTest: (id: string) => request<void>(`/api/tests/${id}`, { method: "DELETE" }),

  // Documents & RAG
  listDocuments: () => request<DocumentItem[]>("/api/documents"),
  uploadDocument: (file: File, course?: string) => {
    const fd = new FormData();
    fd.append("file", file);
    if (course) fd.append("course", course);
    return request<DocumentItem>("/api/documents/upload", { method: "POST", body: fd });
  },
  deleteDocument: (id: string) => request<void>(`/api/documents/${id}`, { method: "DELETE" }),
  searchDocuments: (query: string, mode: "bm25" | "dense" | "hybrid" = "hybrid", top_k = 5) =>
    request<SearchResult[]>("/api/documents/search", {
      method: "POST",
      body: JSON.stringify({ query, mode, top_k }),
    }),

  // Syllabus HITL
  extractSyllabusFile: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<SyllabusDraft>("/api/syllabus/extract", { method: "POST", body: fd });
  },
  extractSyllabusText: (text: string, filename = "syllabus.txt") =>
    request<SyllabusDraft>("/api/syllabus/extract-text", {
      method: "POST",
      body: JSON.stringify({ text, filename }),
    }),
  commitSyllabus: (draft: SyllabusDraft) =>
    request<SyllabusCommitResult>("/api/syllabus/commit", {
      method: "POST",
      body: JSON.stringify(draft),
    }),

  // Chat
  listSessions: () => request<ChatSession[]>("/api/chat/sessions"),
  createSession: (title = "New chat") =>
    request<ChatSession>("/api/chat/sessions", { method: "POST", body: JSON.stringify({ title }) }),
  getSession: (id: string) => request<ChatSessionDetail>(`/api/chat/sessions/${id}`),
  deleteSession: (id: string) => request<void>(`/api/chat/sessions/${id}`, { method: "DELETE" }),
  getTraces: () => request<TraceStats>("/api/chat/traces"),

  // Evals
  getLatestEvals: () => request<EvalReport>("/api/evals/latest"),
  runEvals: () => request<EvalReport>("/api/evals/run", { method: "POST" }),
};

export interface StreamHandlers {
  onToolCall?: (data: { tool: string; args: Record<string, unknown> }) => void;
  onToolResult?: (data: ToolCallTrace) => void;
  onCitation?: (data: Citation) => void;
  onToken?: (text: string) => void;
  onDone?: (data: {
    session_id: string;
    message_id: string;
    trace_id: string;
    mode: string;
    model: string;
    total_latency_ms: number;
    prompt_tokens: number;
    completion_tokens: number;
  }) => void;
  onError?: (message: string) => void;
}

export async function streamChatMessage(
  sessionId: string | null,
  message: string,
  handlers: StreamHandlers,
): Promise<string | null> {
  const res = await fetch(`${API_BASE}/api/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ session_id: sessionId, message }),
  });
  if (!res.ok || !res.body) {
    handlers.onError?.(`Stream request failed (${res.status})`);
    return sessionId;
  }

  let resolvedSessionId = res.headers.get("X-Session-Id") || sessionId;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() || "";

    for (const block of blocks) {
      let eventName = "message";
      let dataLine = "";
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) eventName = line.slice(6).trim();
        if (line.startsWith("data:")) dataLine += line.slice(5).trim();
      }
      if (!dataLine) continue;
      try {
        const parsed = JSON.parse(dataLine);
        if (eventName === "tool_call") handlers.onToolCall?.(parsed);
        else if (eventName === "tool_result") handlers.onToolResult?.(parsed);
        else if (eventName === "citation") handlers.onCitation?.(parsed);
        else if (eventName === "token") handlers.onToken?.(parsed.text || "");
        else if (eventName === "done") {
          if (parsed.session_id) resolvedSessionId = parsed.session_id;
          handlers.onDone?.(parsed);
        }
        else if (eventName === "error") handlers.onError?.(parsed.message || "Agent error");
      } catch {
        // Ignore malformed SSE chunks
      }
    }
  }

  return resolvedSessionId;
}
