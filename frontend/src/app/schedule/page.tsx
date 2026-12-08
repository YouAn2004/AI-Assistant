"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { AlertTriangle, Calendar, Download, Plus, Trash2, X } from "lucide-react";
import { api } from "@/lib/api";
import { formatShortDate } from "@/lib/format";
import type { ScheduleItem, StudyPlanResponse } from "@/lib/types";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const ALL_DAYS = [...WEEKDAYS, "Saturday", "Sunday"];

export default function SchedulePage() {
  const [items, setItems] = useState<ScheduleItem[]>([]);
  const [showWeekend, setShowWeekend] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [day, setDay] = useState("Monday");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:30");
  const [subject, setSubject] = useState("");
  const [room, setRoom] = useState("");
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);
  const [studyPlan, setStudyPlan] = useState<StudyPlanResponse | null>(null);
  const [loadingPlan, setLoadingPlan] = useState(false);

  const load = useCallback(async () => {
    setItems(await api.listSchedule());
  }, []);

  useEffect(() => {
    let active = true;
    api.listSchedule().then((data) => {
      if (active) setItems(data);
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    if (!subject.trim()) return;
    setConflictNotice(null);
    const res = await api.createSchedule({
      day,
      start_time: startTime,
      end_time: endTime,
      subject: subject.trim(),
      room: room.trim(),
    });
    if (res.conflicts.length > 0) {
      setConflictNotice(
        `Time conflict with ${res.conflicts
          .map((c) => `${c.subject} (${c.start_time}–${c.end_time})`)
          .join(", ")}`,
      );
    }
    setSubject("");
    setRoom("");
    setShowForm(false);
    await load();
  }

  async function handleDelete(id: string) {
    await api.deleteSchedule(id);
    await load();
  }

  async function handleGeneratePlan() {
    setLoadingPlan(true);
    try {
      setStudyPlan(await api.generateStudyPlan(7, 2));
    } finally {
      setLoadingPlan(false);
    }
  }

  const visibleDays = showWeekend ? ALL_DAYS : WEEKDAYS;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-medium text-[#18181B]">Schedule</h1>
          <p className="mt-1 text-sm tabular-nums text-[#52525B]">
            {items.length} weekly {items.length === 1 ? "class" : "classes"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowWeekend((prev) => !prev)}
            className="h-9 rounded-lg border border-[#E6E3DC] bg-white px-3 text-xs font-medium text-[#52525B] transition-colors duration-150 hover:bg-[#F2F0EA] hover:text-[#18181B]"
          >
            {showWeekend ? "Weekdays" : "Include weekend"}
          </button>
          <button
            type="button"
            onClick={() => void handleGeneratePlan()}
            disabled={loadingPlan}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E6E3DC] bg-white px-3 text-xs font-medium text-[#18181B] transition-colors duration-150 hover:bg-[#F2F0EA]"
          >
            <Calendar className="h-3.5 w-3.5 text-[#1D4ED8]" strokeWidth={1.5} />
            {loadingPlan ? "Generating..." : "Study plan"}
          </button>
          <a
            href={api.icsExportUrl}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E6E3DC] bg-white px-3 text-xs font-medium text-[#18181B] transition-colors duration-150 hover:bg-[#F2F0EA]"
          >
            <Download className="h-3.5 w-3.5 text-[#52525B]" strokeWidth={1.5} />
            Export .ics
          </a>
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
                Add class
              </>
            )}
          </button>
        </div>
      </div>

      {conflictNotice && (
        <div className="flex items-center gap-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-xs text-[#B45309]">
          <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          <span>{conflictNotice}</span>
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleAdd}
          className="grid grid-cols-1 gap-3 rounded-xl border border-[#E6E3DC] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:grid-cols-6"
        >
          <select
            value={day}
            onChange={(e) => setDay(e.target.value)}
            className="h-10 rounded-lg border border-[#E6E3DC] bg-[#F7F6F2] px-3 text-sm text-[#18181B]"
          >
            {ALL_DAYS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <input
            type="time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="h-10 rounded-lg border border-[#E6E3DC] bg-[#F7F6F2] px-3 text-sm tabular-nums text-[#18181B]"
          />
          <input
            type="time"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            className="h-10 rounded-lg border border-[#E6E3DC] bg-[#F7F6F2] px-3 text-sm tabular-nums text-[#18181B]"
          />
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject"
            required
            className="h-10 rounded-lg border border-[#E6E3DC] bg-[#F7F6F2] px-3 text-sm text-[#18181B]"
          />
          <input
            type="text"
            value={room}
            onChange={(e) => setRoom(e.target.value)}
            placeholder="Room"
            className="h-10 rounded-lg border border-[#E6E3DC] bg-[#F7F6F2] px-3 text-sm text-[#18181B]"
          />
          <button
            type="submit"
            className="h-10 rounded-lg bg-[#1D4ED8] px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#1E40AF]"
          >
            Save
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
        {visibleDays.map((d) => {
          const dayItems = items.filter((i) => i.day === d);
          return (
            <div
              key={d}
              className="rounded-xl border border-[#E6E3DC] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
            >
              <div className="mb-3 flex items-center justify-between border-b border-[#E6E3DC] pb-2.5">
                <h2 className="text-sm font-medium text-[#18181B]">{d}</h2>
                <span className="text-xs tabular-nums text-[#71717A]">{dayItems.length}</span>
              </div>
              <div className="space-y-2.5">
                {dayItems.length === 0 ? (
                  <p className="py-2 text-xs text-[#71717A]">Free day</p>
                ) : (
                  dayItems.map((cls) => (
                    <div
                      key={cls.id}
                      className="group rounded-lg border border-[#E6E3DC] border-l-2 border-l-[#1D4ED8] bg-[#F7F6F2]/70 p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-medium leading-snug text-[#18181B]">
                          {cls.subject}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDelete(cls.id)}
                          aria-label={`Remove ${cls.subject}`}
                          className="text-[#71717A] opacity-0 transition-opacity duration-150 hover:text-[#B91C1C] group-hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                      </div>
                      <div className="mt-1.5 text-xs tabular-nums text-[#52525B]">
                        {cls.start_time} – {cls.end_time}
                      </div>
                      {cls.room && (
                        <div className="mt-0.5 text-xs text-[#71717A]">{cls.room}</div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {studyPlan && (
        <section className="rounded-xl border border-[#E6E3DC] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#18181B]">
                Conflict-free study plan · {studyPlan.total_blocks} blocks
              </h2>
              <p className="mt-0.5 text-xs text-[#71717A]">
                Scheduled into open slots prioritised by upcoming tests and assignments
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStudyPlan(null)}
              className="text-xs text-[#71717A] hover:text-[#18181B]"
            >
              Dismiss
            </button>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {studyPlan.blocks.slice(0, 10).map((b, idx) => (
              <div
                key={`${b.date}-${b.start_time}-${idx}`}
                className="rounded-lg border border-[#E6E3DC] bg-[#F7F6F2]/70 p-3.5"
              >
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="font-medium text-[#1D4ED8]">
                    {b.day} · {b.start_time}–{b.end_time}
                  </span>
                  <span className="text-[#71717A]">{formatShortDate(b.date)}</span>
                </div>
                <div className="mt-1 text-sm font-medium text-[#18181B]">{b.focus}</div>
                <div className="mt-0.5 text-xs text-[#71717A]">{b.rationale}</div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
