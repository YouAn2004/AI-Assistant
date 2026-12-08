"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  BookOpen,
  Calendar,
  FileText,
  GraduationCap,
  Plus,
  Trash2,
} from "lucide-react";
import { api, streamChatMessage } from "@/lib/api";
import { daysUntil, formatCountdown, formatDate } from "@/lib/format";
import type {
  ChatMessage,
  ChatSession,
  Citation,
  DashboardSummary,
  ToolCallTrace,
} from "@/lib/types";
import { MessageContent } from "./MessageContent";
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

  function handleNewChat() {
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
        setLiveDraft((prev) => (prev ? { ...prev, activeTool: data.tool } : prev));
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

  const nextTestCountdown =
    summary?.next_test && summary.today
      ? formatCountdown(daysUntil(summary.next_test.date, summary.today))
      : "";

  const nextAssignmentCountdown =
    summary?.next_assignment && summary.today
      ? formatCountdown(daysUntil(summary.next_assignment.due_date, summary.today))
      : "";

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_308px]">
      <section className="flex min-h-[78vh] flex-col rounded-xl border border-[#E6E3DC] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E3DC] px-6 py-4">
          <div className="min-w-0">
            <h1 className="text-lg font-semibold text-[#18181B]">Assistant</h1>
            <p className="text-xs text-[#71717A]">
              Tool-calling study assistant with hybrid note retrieval
            </p>
          </div>

          <div className="flex items-center gap-2">
            {sessions.length > 0 && (
              <select
                aria-label="Conversation history"
                value={activeSessionId || ""}
                onChange={(e) => {
                  if (e.target.value) void loadSession(e.target.value);
                  else handleNewChat();
                }}
                className="h-9 w-[200px] truncate rounded-lg border border-[#E6E3DC] bg-[#F7F6F2] px-3 text-xs text-[#18181B] transition-colors duration-150 hover:border-[#D4D0C7]"
              >
                <option value="">New conversation</option>
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title.length > 36 ? `${s.title.slice(0, 36)}...` : s.title}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E6E3DC] bg-white px-3 text-xs font-medium text-[#18181B] transition-colors duration-150 hover:bg-[#F2F0EA] active:scale-[0.98]"
            >
              <Plus className="h-3.5 w-3.5 text-[#52525B]" strokeWidth={1.5} />
              New chat
            </button>
            {activeSessionId && (
              <button
                type="button"
                onClick={() => void handleDeleteSession(activeSessionId)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E6E3DC] text-[#71717A] transition-colors duration-150 hover:bg-[#F2F0EA] hover:text-[#B91C1C]"
                aria-label="Delete conversation"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.5} />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-6">
          {error && (
            <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B91C1C]">
              {error}
            </div>
          )}

          {messages.length === 0 && !liveDraft && (
            <div className="max-w-xl py-8">
              <h2 className="text-base font-medium text-[#18181B]">
                Ask about your timetable, deadlines, or lecture notes
              </h2>
              <p className="mt-1.5 text-sm text-[#52525B]">
                Every reply records its tool calls, source citations, and latency inside the trace panel.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void sendPrompt(q)}
                    className="rounded-lg border border-[#E6E3DC] bg-[#F7F6F2] px-3 py-2 text-left text-xs text-[#52525B] transition-colors duration-150 hover:border-[#1D4ED8] hover:bg-white hover:text-[#18181B]"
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
              {msg.role === "user" ? (
                <div className="max-w-[78%] rounded-xl rounded-br-sm bg-[#18181B] px-4 py-2.5 text-sm leading-relaxed text-white">
                  {msg.content}
                </div>
              ) : (
                <div className="w-full max-w-[88%] rounded-xl border border-[#E6E3DC] bg-[#F7F6F2]/70 p-4">
                  <MessageContent content={msg.content} />

                  {msg.citations && msg.citations.length > 0 && (
                    <div className="mt-3.5 flex flex-wrap gap-2 border-t border-[#E6E3DC] pt-3">
                      {msg.citations.map((cit, i) => (
                        <button
                          key={`${cit.document_id}-${cit.page_number}-${i}`}
                          type="button"
                          onClick={() => setSelectedCitation(cit)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[#E6E3DC] bg-white px-2.5 py-1 text-xs font-medium tabular-nums text-[#1D4ED8] transition-colors duration-150 hover:border-[#1D4ED8]"
                        >
                          <BookOpen className="h-3.5 w-3.5" strokeWidth={1.5} />
                          <span>
                            {cit.document_title} · p.{cit.page_number}
                          </span>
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
              )}
            </div>
          ))}

          {liveDraft && (
            <div className="flex flex-col items-start">
              <div className="w-full max-w-[88%] rounded-xl border border-[#E6E3DC] bg-[#F7F6F2]/70 p-4">
                {liveDraft.activeTool && (
                  <div className="mb-2 text-xs font-medium text-[#1D4ED8]">
                    Running {liveDraft.activeTool}...
                  </div>
                )}
                {liveDraft.content ? (
                  <MessageContent content={liveDraft.content} />
                ) : (
                  <p className="text-sm text-[#71717A]">Thinking...</p>
                )}
                {liveDraft.citations.length > 0 && (
                  <div className="mt-3.5 flex flex-wrap gap-2 border-t border-[#E6E3DC] pt-3">
                    {liveDraft.citations.map((cit, i) => (
                      <span
                        key={`${cit.document_id}-${i}`}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#E6E3DC] bg-white px-2.5 py-1 text-xs font-medium tabular-nums text-[#1D4ED8]"
                      >
                        <BookOpen className="h-3.5 w-3.5" strokeWidth={1.5} />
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

        <form onSubmit={handleSubmit} className="border-t border-[#E6E3DC] p-4">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={streaming}
              placeholder="Ask about deadlines, add a task, or query your notes"
              className="h-10 flex-1 rounded-lg border border-[#E6E3DC] bg-[#F7F6F2] px-3.5 text-sm text-[#18181B] placeholder:text-[#71717A] transition-colors duration-150 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={streaming || !input.trim()}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#18181B] px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#27272A] active:scale-[0.98] disabled:opacity-40"
            >
              <ArrowUp className="h-4 w-4" strokeWidth={1.5} />
              Send
            </button>
          </div>
        </form>
      </section>

      <aside className="space-y-4">
        <div className="rounded-xl border border-[#E6E3DC] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-[#18181B]">This week</h2>
            <span className="text-xs tabular-nums text-[#71717A]">
              {summary?.today ? formatDate(summary.today) : ""}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 border-y border-[#E6E3DC] py-4">
            <div>
              <div className="text-xs text-[#71717A]">Active tasks</div>
              <div className="mt-1 text-2xl font-medium tabular-nums text-[#18181B]">
                {summary?.counts.active_tasks ?? 0}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#71717A]">Open assignments</div>
              <div className="mt-1 text-2xl font-medium tabular-nums text-[#18181B]">
                {summary?.counts.open_assignments ?? 0}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#71717A]">Upcoming tests</div>
              <div className="mt-1 text-2xl font-medium tabular-nums text-[#18181B]">
                {summary?.counts.upcoming_tests ?? 0}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#71717A]">Indexed notes</div>
              <div className="mt-1 text-2xl font-medium tabular-nums text-[#18181B]">
                {summary?.counts.documents ?? 0}
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-4 text-xs">
            <div className="flex items-start gap-2.5">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#71717A]" strokeWidth={1.5} />
              <div className="min-w-0">
                <div className="font-medium text-[#18181B]">
                  Today · {summary?.weekday || "Schedule"}
                </div>
                {summary && summary.todays_classes.length > 0 ? (
                  <ul className="mt-1 space-y-1 text-[#52525B]">
                    {summary.todays_classes.map((c) => (
                      <li key={c.id} className="tabular-nums">
                        <span className="font-medium text-[#18181B]">{c.start_time}</span>{" "}
                        {c.subject}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-0.5 text-[#71717A]">No classes scheduled</p>
                )}
              </div>
            </div>

            {summary?.next_assignment && (
              <div className="flex items-start gap-2.5">
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#71717A]" strokeWidth={1.5} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[#18181B]">Next assignment</span>
                    {nextAssignmentCountdown && (
                      <span className="tabular-nums text-[#1D4ED8]">{nextAssignmentCountdown}</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[#52525B]">{summary.next_assignment.title}</p>
                  <p className="mt-0.5 tabular-nums text-[#71717A]">
                    Due {formatDate(summary.next_assignment.due_date)}
                  </p>
                </div>
              </div>
            )}

            {summary?.next_test && (
              <div className="flex items-start gap-2.5">
                <GraduationCap
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#71717A]"
                  strokeWidth={1.5}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[#18181B]">Next test</span>
                    {nextTestCountdown && (
                      <span className="tabular-nums text-[#1D4ED8]">{nextTestCountdown}</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[#52525B]">{summary.next_test.subject}</p>
                  <p className="mt-0.5 tabular-nums text-[#71717A]">
                    {formatDate(summary.next_test.date)}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {selectedCitation && (
          <div className="rounded-xl border border-[#1D4ED8]/25 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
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
            <p className="mt-1 text-xs font-medium tabular-nums text-[#1D4ED8]">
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
