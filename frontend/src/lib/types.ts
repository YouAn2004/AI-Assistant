export interface ScheduleItem {
  id: string;
  day: string;
  start_time: string;
  end_time: string;
  subject: string;
  room: string;
  created_at: string;
}

export interface ScheduleCreateResponse {
  item: ScheduleItem;
  conflicts: ScheduleItem[];
}

export interface TaskItem {
  id: string;
  title: string;
  completed: boolean;
  priority: "low" | "medium" | "high";
  due_date: string | null;
  created_at: string;
}

export interface AssignmentItem {
  id: string;
  title: string;
  subject: string;
  due_date: string;
  status: "pending" | "in_progress" | "completed";
  notes: string;
  created_at: string;
}

export interface TestItem {
  id: string;
  subject: string;
  date: string;
  topics: string;
  created_at: string;
}

export interface DashboardSummary {
  today: string;
  weekday: string;
  mode: "live" | "demo";
  model: string;
  counts: {
    classes: number;
    active_tasks: number;
    open_assignments: number;
    upcoming_tests: number;
    documents: number;
  };
  todays_classes: ScheduleItem[];
  next_assignment: AssignmentItem | null;
  next_test: TestItem | null;
}

export interface StudyBlock {
  date: string;
  day: string;
  start_time: string;
  end_time: string;
  focus: string;
  subject: string;
  kind: "test" | "assignment" | "task";
  rationale: string;
}

export interface StudyPlanResponse {
  generated_for_date: string;
  total_blocks: number;
  blocks: StudyBlock[];
}

export interface DocumentItem {
  id: string;
  filename: string;
  title: string;
  course: string | null;
  page_count: number;
  chunk_count: number;
  created_at: string;
}

export interface SearchResult {
  document_id: string;
  document_title: string;
  page_number: number;
  chunk_index: number;
  snippet: string;
  score: number;
  bm25_score: number;
  dense_score: number;
}

export interface SyllabusScheduleDraft {
  day: string;
  start_time: string;
  end_time?: string | null;
  subject: string;
  room: string;
}

export interface SyllabusAssignmentDraft {
  title: string;
  subject: string;
  due_date: string;
  notes: string;
}

export interface SyllabusTestDraft {
  subject: string;
  date: string;
  topics: string;
}

export interface SyllabusDraft {
  course_name: string;
  schedule_items: SyllabusScheduleDraft[];
  assignments: SyllabusAssignmentDraft[];
  tests: SyllabusTestDraft[];
}

export interface SyllabusCommitResult {
  schedule_created: number;
  assignments_created: number;
  tests_created: number;
}

export interface Citation {
  document_id: string;
  document_title: string;
  page_number: number;
  snippet: string;
  score: number;
}

export interface ToolCallTrace {
  tool: string;
  args: Record<string, unknown>;
  result: string;
  duration_ms: number;
  ok: boolean;
}

export interface AgentTrace {
  id: string;
  session_id: string;
  message_id: string | null;
  model: string;
  mode: string;
  tool_calls: ToolCallTrace[];
  prompt_tokens: number;
  completion_tokens: number;
  total_latency_ms: number;
  created_at: string;
}

export interface ChatSession {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  session_id: string;
  role: "user" | "assistant";
  content: string;
  citations: Citation[];
  trace: AgentTrace | null;
  created_at: string;
}

export interface ChatSessionDetail extends ChatSession {
  messages: ChatMessage[];
}

export interface TraceStats {
  total_runs: number;
  avg_latency_ms: number;
  p50_latency_ms: number;
  p95_latency_ms: number;
  total_prompt_tokens: number;
  total_completion_tokens: number;
  tool_usage: Record<string, number>;
  recent_traces: AgentTrace[];
}

export interface EvalCase {
  id: string;
  category: string;
  prompt: string;
  expected: unknown;
  predicted: unknown;
  passed: boolean;
  latency_ms: number;
  mrr?: number;
}

export interface EvalReport {
  generated_at: string;
  mode: string;
  total_cases: number;
  passed_cases: number;
  overall_pass_rate: number;
  metrics: {
    tool_routing_accuracy: number;
    rag_recall_at_3: number;
    rag_mrr_at_5: number;
    syllabus_extraction_f1: number;
    p50_latency_ms: number;
    p95_latency_ms: number;
  };
  cases: EvalCase[];
}
