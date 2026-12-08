"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import type { TestItem } from "@/lib/types";

function daysUntil(isoDate: string, todayIso: string): number | null {
  if (!todayIso) return null;
  const [ty, tm, td] = todayIso.split("-").map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const [y, m, d] = isoDate.split("-").map(Number);
  const targetUtc = Date.UTC(y, m - 1, d);
  return Math.round((targetUtc - todayUtc) / (1000 * 60 * 60 * 24));
}

export default function TestsPage() {
  const [items, setItems] = useState<TestItem[]>([]);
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
    await load();
  }

  async function handleDelete(id: string) {
    await api.deleteTest(id);
    await load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#18181B]">Upcoming tests</h1>
        <p className="mt-0.5 text-sm text-[#52525B]">
          Exam dates and revision topics used by the conflict-aware study planner
        </p>
      </div>

      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 gap-3 rounded-lg border border-[#E5E3DC] bg-white p-4 sm:grid-cols-[200px_150px_1fr_110px]"
      >
        <input
          type="text"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Course / subject"
          required
          className="h-9 rounded-md border border-[#E5E3DC] bg-[#FAF9F6] px-3 text-xs text-[#18181B]"
        />
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          required
          className="h-9 rounded-md border border-[#E5E3DC] bg-[#FAF9F6] px-2.5 font-mono text-xs text-[#18181B]"
        />
        <input
          type="text"
          value={topics}
          onChange={(e) => setTopics(e.target.value)}
          placeholder="Topics (e.g. Attention, BM25, Regularisation)"
          className="h-9 rounded-md border border-[#E5E3DC] bg-[#FAF9F6] px-3 text-xs text-[#18181B]"
        />
        <button
          type="submit"
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-[#1D4ED8] px-3 text-xs font-medium text-white hover:bg-[#1E40AF]"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
          Add test
        </button>
      </form>

      <div className="space-y-3">
        {items.length === 0 ? (
          <p className="text-sm text-[#71717A]">No upcoming tests scheduled.</p>
        ) : (
          items.map((t) => {
            const delta = daysUntil(t.date, today);
            const badge =
              delta === null
                ? t.date
                : delta < 0
                  ? "Past"
                  : delta === 0
                    ? "Today"
                    : delta === 1
                      ? "Tomorrow"
                      : `In ${delta} days`;
            return (
              <div
                key={t.id}
                className="flex items-start justify-between gap-4 rounded-lg border border-[#E5E3DC] bg-white p-4"
              >
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-sm font-semibold text-[#18181B]">{t.subject}</h2>
                    <span className="rounded bg-[#EFF6FF] px-2 py-0.5 font-mono text-[11px] font-medium text-[#1D4ED8]">
                      {badge}
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-xs text-[#71717A]">{t.date}</div>
                  {t.topics && (
                    <p className="mt-2 text-xs text-[#52525B]">Topics: {t.topics}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleDelete(t.id)}
                  aria-label={`Delete ${t.subject} test`}
                  className="text-[#71717A] hover:text-[#B91C1C]"
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
