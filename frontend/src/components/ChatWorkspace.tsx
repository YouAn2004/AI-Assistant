"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Calendar,
  FileText,
  GraduationCap,
  Plus,
  Send,
  Trash2,
} from "lucide-react";
import { api, streamChatMessage } from "@/lib/api";
import type {
  ChatMessage,
  ChatSession,
  Citation,
  DashboardSummary,
  ToolCallTrace,
} from "@/lib/types";
import { TraceInspector } from "./TraceInspector";

const QUICK_PROMPTS = [
  "Give me an overview of my deadlines this week",
  "Generate a study plan for my upcoming exams",
  "Why does scaled dot-product attention divide by sqrt(d_k)?",
  "How does Reciprocal Rank Fusion combine BM25 and dense retrieval?",
  "Add a task: Review AdamW weight decay notes",
];

interface LiveDraft {
  content: string;
  toolCalls: ToolCallTrace[];
  citations: Citation[];
  activeTool: string | null;
}

export function ChatWorkspace() {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [liveDraft, setLiveDraft] = useState<LiveDraft | null>(null);
  const [selectedCitation, setSelectedCitation] = useState<Citation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const refreshMeta = useCallback(async () => {
    try {
      const [sessList, sum] = await Promise.all([api.listSessions(), api.getSummary()]);
      setSessions(sessList);
      setSummary(sum);
    } catch {
      setError("Could not connect to the FastAPI backend on port 8000.");
    }
  }, []);

  const loadSession = useCallback(async (id: string) => {
    try {
      const detail = await api.getSession(id);
      setActiveSessionId(id);
      setMessages(detail.messages);
      setSelectedCitation(null);
      setError(null);
    } catch {
      setError("Failed to load conversation.");
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([api.listSessions(), api.getSummary()])
      .then(([sessList, sum]) => {
        if (!active) return;
        setSessions(sessList);
        setSummary(sum);
      })
      .catch(() => {
        if (active) setError("Could not connect to the FastAPI backend on port 8000.");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, liveDraft]);

  async function handleNewChat() {
    setActiveSessionId(null);
    setMessages([]);
    setSelectedCitation(null);
    setError(null);
  }

  async function handleDeleteSession(id: string) {
    await api.deleteSession(id);
    if (activeSessionId === id) {
      setActiveSessionId(null);
      setMessages([]);
    }
    await refreshMeta();
  }

  async function sendPrompt(promptText: string) {
    const trimmed = promptText.trim();
    if (!trimmed || streaming) return;

    setInput("");
    setError(null);
    setStreaming(true);

    const optimisticUser: ChatMessage = {
      id: `tmp-${crypto.randomUUID()}`,
      session_id: activeSessionId || "pending",
      role: "user",
      content: trimmed,
      citations: [],
      trace: null,
      created_at: "",
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setLiveDraft({ content: "", toolCalls: [], citations: [], activeTool: null });

    const resolvedId = await streamChatMessage(activeSessionId, trimmed, {
      onToolCall: (data) => {
        setLiveDraft((prev) =>
          prev ? { ...prev, activeTool: data.tool } : prev,
        );
      },
      onToolResult: (trace) => {
        setLiveDraft((prev) =>
          prev
            ? { ...prev, activeTool: null, toolCalls: [...prev.toolCalls, trace] }
            : prev,
        );
      },
      onCitation: (cit) => {
        setLiveDraft((prev) =>
          prev ? { ...prev, citations: [...prev.citations, cit] } : prev,
        );
      },
      onToken: (text) => {
        setLiveDraft((prev) =>
          prev ? { ...prev, content: prev.content + text } : prev,
        );
      },
      onError: (msg) => {
        setError(msg);
      },
    });

    setStreaming(false);
    setLiveDraft(null);
    if (resolvedId) {
      await loadSession(resolvedId);
    }
    await refreshMeta();
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendPrompt(input);
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_296px]">
      <section className="flex min-h-[76vh] flex-col rounded-lg border border-[#E5E3DC] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E3DC] px-5 py-3.5">
          <div>
            <h1 className="text-base font-semibold text-[#18181B]">Academic assistant</h1>
            <p className="text-xs text-[#71717A]">
              Multi-turn tool calling with hybrid note retrieval and execution traces
            </p>
          </div>
          <div className="flex items-center gap-2">
            {sessions.length > 0 && (
              <select
                aria-label="Conversation history"
                value={activeSessionId || ""}
                onChange={(e) => {
                  if (e.target.value) void loadSession(e.target.value);
                  else void handleNewChat();
                }}
                className="h-8 max-w-[200px] rounded-md border border-[#E5E3DC] bg-[#FAF9F6] px-2.5 text-xs text-[#18181B]"
              >
                <option value="">New conversation</option>
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#E5E3DC] bg-white px-2.5 text-xs font-medium text-[#18181B] hover:bg-[#F3F2EE]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
              New chat
            </button>
            {activeSessionId && (
              <button
                type="button"
                onClick={() => void handleDeleteSession(activeSessionId)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#E5E3DC] text-[#71717A] hover:bg-[#F3F2EE] hover:text-[#B91C1C]"
                aria-label="Delete session"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {error && (
            <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#B91C1C]">
              {error}
            </div>
          )}

          {messages.length === 0 && !liveDraft && (
            <div className="py-6">
              <p className="text-sm font-medium text-[#18181B]">
                Ask about your schedule, deadlines, study plan, or indexed lecture notes
              </p>
              <p className="mt-1 text-xs text-[#71717A]">
                Every response records its tool calls, retrieval citations, and latency in the trace panel.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void sendPrompt(q)}
                    className="rounded-md border border-[#E5E3DC] bg-[#FAF9F6] px-3 py-1.5 text-left text-xs text-[#52525B] transition-colors hover:border-[#1D4ED8] hover:text-[#18181B]"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-lg px-4 py-3 text-sm leading-relaxed ${
                  msg.role === "user"
                    ? "bg-[#1D4ED8] text-white"
                    : "border border-[#E5E3DC] bg-[#FAF9F6] text-[#18181B]"
                }`}
              >
                <div className="whitespace-pre-wrap">{msg.content}</div>

                {msg.citations && msg.citations.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#E5E3DC] pt-2.5">
                    {msg.citations.map((cit, i) => (
                      <button
                        key={`${cit.document_id}-${cit.page_number}-${i}`}
                        type="button"
                        onClick={() => setSelectedCitation(cit)}
                        className="inline-flex items-center gap-1 rounded border border-[#E5E3DC] bg-white px-2 py-0.5 font-mono text-[11px] text-[#1D4ED8] hover:border-[#1D4ED8]"
                      >
                        <BookOpen className="h-3 w-3" strokeWidth={1.5} />
                        {cit.document_title} · p.{cit.page_number}
                      </button>
                    ))}
                  </div>
                )}

                {msg.trace && (
                  <TraceInspector
                    toolCalls={msg.trace.tool_calls}
                    latencyMs={msg.trace.total_latency_ms}
                    promptTokens={msg.trace.prompt_tokens}
                    completionTokens={msg.trace.completion_tokens}
                    mode={msg.trace.mode}
                  />
                )}
              </div>
            </div>
          ))}

          {liveDraft && (
            <div className="flex flex-col items-start">
              <div className="w-full max-w-[85%] rounded-lg border border-[#E5E3DC] bg-[#FAF9F6] px-4 py-3 text-sm leading-relaxed text-[#18181B]">
                {liveDraft.activeTool && (
                  <div className="mb-2 font-mono text-xs text-[#1D4ED8]">
                    Running tool: {liveDraft.activeTool}
                  </div>
                )}
                <div className="whitespace-pre-wrap">
                  {liveDraft.content || "Processing request..."}
                </div>
                {liveDraft.citations.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#E5E3DC] pt-2.5">
                    {liveDraft.citations.map((cit, i) => (
                      <span
                        key={`${cit.document_id}-${i}`}
                        className="inline-flex items-center gap-1 rounded border border-[#E5E3DC] bg-white px-2 py-0.5 font-mono text-[11px] text-[#1D4ED8]"
                      >
                        <BookOpen className="h-3 w-3" strokeWidth={1.5} />
                        {cit.document_title} · p.{cit.page_number}
                      </span>
                    ))}
                  </div>
                )}
                <TraceInspector toolCalls={liveDraft.toolCalls} />
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        <form onSubmit={handleSubmit} className="border-t border-[#E5E3DC] p-3.5">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={streaming}
              placeholder="Ask about deadlines, add a task, or query your course notes"
              className="h-10 flex-1 rounded-md border border-[#E5E3DC] bg-[#FAF9F6] px-3.5 text-sm text-[#18181B] placeholder:text-[#71717A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={streaming || !input.trim()}
              className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#1D4ED8] px-4 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-50"
            >
              <Send className="h-4 w-4" strokeWidth={1.5} />
              Send
            </button>
          </div>
        </form>
      </section>

      <aside className="space-y-4">
        <div className="rounded-lg border border-[#E5E3DC] bg-white p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#18181B]">This week</h2>
            <span className="font-mono text-xs text-[#71717A]">{summary?.today || ""}</span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <div className="rounded-md bg-[#FAF9F6] p-2.5">
              <div className="text-xs text-[#71717A]">Active tasks</div>
              <div className="mt-0.5 font-mono text-lg font-medium text-[#18181B]">
                {summary?.counts.active_tasks ?? 0}
              </div>
            </div>
            <div className="rounded-md bg-[#FAF9F6] p-2.5">
              <div className="text-xs text-[#71717A]">Open assignments</div>
              <div className="mt-0.5 font-mono text-lg font-medium text-[#18181B]">
                {summary?.counts.open_assignments ?? 0}
              </div>
            </div>
            <div className="rounded-md bg-[#FAF9F6] p-2.5">
              <div className="text-xs text-[#71717A]">Upcoming tests</div>
              <div className="mt-0.5 font-mono text-lg font-medium text-[#18181B]">
                {summary?.counts.upcoming_tests ?? 0}
              </div>
            </div>
            <div className="rounded-md bg-[#FAF9F6] p-2.5">
              <div className="text-xs text-[#71717A]">Indexed notes</div>
              <div className="mt-0.5 font-mono text-lg font-medium text-[#18181B]">
                {summary?.counts.documents ?? 0}
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-3 border-t border-[#E5E3DC] pt-3.5 text-xs">
            <div className="flex items-start gap-2">
              <Calendar className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#71717A]" strokeWidth={1.5} />
              <div>
                <div className="font-medium text-[#18181B]">
                  Today ({summary?.weekday || "Schedule"})
                </div>
                {summary && summary.todays_classes.length > 0 ? (
                  <ul className="mt-1 space-y-1 text-[#52525B]">
                    {summary.todays_classes.map((c) => (
                      <li key={c.id}>
                        <span className="font-mono">{c.start_time}</span> {c.subject}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-0.5 text-[#71717A]">No classes scheduled today</p>
                )}
              </div>
            </div>

            {summary?.next_assignment && (
              <div className="flex items-start gap-2">
                <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#71717A]" strokeWidth={1.5} />
                <div>
                  <div className="font-medium text-[#18181B]">Next assignment</div>
                  <p className="mt-0.5 text-[#52525B]">{summary.next_assignment.title}</p>
                  <p className="font-mono text-[11px] text-[#71717A]">
                    Due {summary.next_assignment.due_date}
                  </p>
                </div>
              </div>
            )}

            {summary?.next_test && (
              <div className="flex items-start gap-2">
                <GraduationCap className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#71717A]" strokeWidth={1.5} />
                <div>
                  <div className="font-medium text-[#18181B]">Next test</div>
                  <p className="mt-0.5 text-[#52525B]">{summary.next_test.subject}</p>
                  <p className="font-mono text-[11px] text-[#71717A]">{summary.next_test.date}</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {selectedCitation && (
          <div className="rounded-lg border border-[#1D4ED8]/30 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#18181B]">Source excerpt</h3>
              <button
                type="button"
                onClick={() => setSelectedCitation(null)}
                className="text-xs text-[#71717A] hover:text-[#18181B]"
              >
                Close
              </button>
            </div>
            <p className="mt-1 font-mono text-[11px] text-[#1D4ED8]">
              {selectedCitation.document_title} · p.{selectedCitation.page_number}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-[#52525B]">
              {selectedCitation.snippet}
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}
