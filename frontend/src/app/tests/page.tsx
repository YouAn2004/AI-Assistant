"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { api } from "@/lib/api";
import { daysUntil, formatCountdown, formatDate, getDayMonth } from "@/lib/format";
import type { TestItem } from "@/lib/types";

export default function TestsPage() {
  const [items, setItems] = useState<TestItem[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [subject, setSubject] = useState("");
  const [date, setDate] = useState("");
  const [topics, setTopics] = useState("");
  const [today, setToday] = useState("");

  const load = useCallback(async () => {
    setItems(await api.listTests());
  }, []);

  useEffect(() => {
    let active = true;
    api.listTests().then((data) => {
      if (active) {
        setItems(data);
        setToday(new Date().toISOString().slice(0, 10));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    if (!subject.trim() || !date) return;
    await api.createTest({ subject: subject.trim(), date, topics: topics.trim() });
    setSubject("");
    setDate("");
    setTopics("");
    setShowForm(false);
    await load();
  }

  async function handleDelete(id: string) {
    await api.deleteTest(id);
    await load();
  }

  const upcomingCount = today
    ? items.filter((t) => (daysUntil(t.date, today) ?? 0) >= 0).length
    : items.length;
  const nextDelta =
    today && items.length > 0
      ? daysUntil(
          items.find((t) => (daysUntil(t.date, today) ?? -1) >= 0)?.date || items[0].date,
          today,
        )
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-medium text-[#18181B]">Tests</h1>
          <p className="mt-1 text-sm tabular-nums text-[#52525B]">
            {upcomingCount} upcoming
            {nextDelta !== null && nextDelta >= 0 ? ` · Next ${formatCountdown(nextDelta).toLowerCase()}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#18181B] px-3.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#27272A] active:scale-[0.98]"
        >
          {showForm ? (
            <>
              <X className="h-4 w-4" strokeWidth={1.5} />
              Cancel
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" strokeWidth={1.5} />
              Add test
            </>
          )}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleAdd}
          className="grid grid-cols-1 gap-3 rounded-xl border border-[#E6E3DC] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:grid-cols-[200px_160px_1fr_auto]"
        >
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Course or subject"
            required
            className="h-10 rounded-lg border border-[#E6E3DC] bg-[#F7F6F2] px-3 text-sm text-[#18181B] placeholder:text-[#71717A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
          />
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
            className="h-10 rounded-lg border border-[#E6E3DC] bg-[#F7F6F2] px-3 text-sm tabular-nums text-[#18181B] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
          />
          <input
            type="text"
            value={topics}
            onChange={(e) => setTopics(e.target.value)}
            placeholder="Topics separated by commas (optional)"
            className="h-10 rounded-lg border border-[#E6E3DC] bg-[#F7F6F2] px-3 text-sm text-[#18181B] placeholder:text-[#71717A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            className="h-10 rounded-lg bg-[#1D4ED8] px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#1E40AF] active:scale-[0.98]"
          >
            Save
          </button>
        </form>
      )}

      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="rounded-xl border border-[#E6E3DC] bg-white p-8 text-sm text-[#71717A]">
            No tests scheduled yet.
          </div>
        ) : (
          items.map((t) => {
            const delta = daysUntil(t.date, today);
            const countdown = formatCountdown(delta);
            const { day, month } = getDayMonth(t.date);
            const topicList = t.topics
              ? t.topics
                  .split(",")
                  .map((item) => item.trim())
                  .filter(Boolean)
              : [];
            const isSoon = delta !== null && delta >= 0 && delta <= 7;

            return (
              <div
                key={t.id}
                className="group flex items-start justify-between gap-4 rounded-xl border border-[#E6E3DC] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors duration-150 hover:border-[#D4D0C7]"
              >
                <div className="flex items-start gap-4 min-w-0">
                  <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg border border-[#E6E3DC] bg-[#F7F6F2]">
                    <span className="text-base font-semibold leading-none tabular-nums text-[#18181B]">
                      {day}
                    </span>
                    <span className="mt-1 text-[11px] font-medium leading-none text-[#71717A]">
                      {month}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <h2 className="text-[15px] font-medium text-[#18181B]">{t.subject}</h2>
                    <p className="mt-0.5 text-xs tabular-nums text-[#71717A]">
                      {formatDate(t.date)}
                    </p>
                    {topicList.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {topicList.map((topic, idx) => (
                          <span
                            key={`${t.id}-topic-${idx}`}
                            className="rounded-md bg-[#F2F0EA] px-2 py-0.5 text-xs text-[#52525B]"
                          >
                            {topic}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  {countdown && (
                    <span
                      className={`rounded-md px-2.5 py-1 text-xs font-medium tabular-nums ${
                        isSoon
                          ? "bg-[#EEF3FF] text-[#1D4ED8]"
                          : "bg-[#F2F0EA] text-[#52525B]"
                      }`}
                    >
                      {countdown}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDelete(t.id)}
                    aria-label={`Delete ${t.subject} test`}
                    className="rounded-lg p-1.5 text-[#71717A] opacity-60 transition-colors duration-150 hover:bg-[#F2F0EA] hover:text-[#B91C1C] group-hover:opacity-100"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
