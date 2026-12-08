"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { api } from "@/lib/api";
import { Select } from "@/components/Select";
import { daysUntil, formatCountdown, formatDate } from "@/lib/format";
import type { AssignmentItem } from "@/lib/types";

export default function AssignmentsPage() {
  const [items, setItems] = useState<AssignmentItem[]>([]);
  const [filter, setFilter] = useState<"all" | "open" | "completed">("all");
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [notes, setNotes] = useState("");
  const [today, setToday] = useState("");

  const load = useCallback(async () => {
    setItems(await api.listAssignments());
  }, []);

  useEffect(() => {
    let active = true;
    api.listAssignments().then((data) => {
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
    if (!title.trim() || !subject.trim() || !dueDate) return;
    await api.createAssignment({
      title: title.trim(),
      subject: subject.trim(),
      due_date: dueDate,
      notes: notes.trim(),
    });
    setTitle("");
    setSubject("");
    setDueDate("");
    setNotes("");
    setShowForm(false);
    await load();
  }

  async function handleStatusChange(
    id: string,
    status: "pending" | "in_progress" | "completed",
  ) {
    await api.updateAssignment(id, { status });
    await load();
  }

  async function handleDelete(id: string) {
    await api.deleteAssignment(id);
    await load();
  }

  const openCount = items.filter((a) => a.status !== "completed").length;
  const filtered = items.filter((a) => {
    if (filter === "open") return a.status !== "completed";
    if (filter === "completed") return a.status === "completed";
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-medium text-[#18181B]">Assignments</h1>
          <p className="mt-1 text-sm tabular-nums text-[#52525B]">
            {openCount} open · {items.length - openCount} completed
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-[#E6E3DC] bg-white p-1 text-xs">
            {(["all", "open", "completed"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`rounded-md px-3 py-1.5 capitalize transition-colors duration-150 ${
                  filter === tab
                    ? "bg-[#EEF3FF] font-medium text-[#1D4ED8]"
                    : "text-[#52525B] hover:text-[#18181B]"
                }`}
              >
                {tab}
              </button>
            ))}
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
                Add assignment
              </>
            )}
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleAdd}
          className="grid grid-cols-1 gap-3 rounded-xl border border-[#E6E3DC] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:grid-cols-5"
        >
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Assignment title"
            required
            className="h-10 rounded-lg border border-[#E6E3DC] bg-[#F7F6F2] px-3 text-sm text-[#18181B]"
          />
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Course or subject"
            required
            className="h-10 rounded-lg border border-[#E6E3DC] bg-[#F7F6F2] px-3 text-sm text-[#18181B]"
          />
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            required
            className="h-10 rounded-lg border border-[#E6E3DC] bg-[#F7F6F2] px-3 text-sm tabular-nums text-[#18181B]"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes (optional)"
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

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-[#E6E3DC] bg-white p-8 text-sm text-[#71717A] md:col-span-2">
            No assignments in this view.
          </div>
        ) : (
          filtered.map((a) => {
            const delta = daysUntil(a.due_date, today);
            const overdue = Boolean(today) && a.status !== "completed" && a.due_date < today;
            const countdown = formatCountdown(delta);

            return (
              <div
                key={a.id}
                className="group flex flex-col justify-between rounded-xl border border-[#E6E3DC] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors duration-150 hover:border-[#D4D0C7]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#71717A]">{a.subject}</div>
                      <h2 className="mt-1 text-[15px] font-medium text-[#18181B]">{a.title}</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDelete(a.id)}
                      aria-label={`Delete ${a.title}`}
                      className="rounded-lg p-1.5 text-[#71717A] opacity-50 transition-opacity duration-150 hover:bg-[#F2F0EA] hover:text-[#B91C1C] group-hover:opacity-100"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                    </button>
                  </div>
                  {a.notes && (
                    <p className="mt-2.5 text-xs leading-relaxed text-[#52525B]">{a.notes}</p>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#E6E3DC] pt-3.5">
                  <div className="flex items-center gap-2 text-xs tabular-nums">
                    <span className={overdue ? "font-medium text-[#B91C1C]" : "text-[#52525B]"}>
                      Due {formatDate(a.due_date)}
                    </span>
                    {countdown && a.status !== "completed" && (
                      <span
                        className={`rounded-md px-2 py-0.5 font-medium ${
                          overdue
                            ? "bg-[#FEF2F2] text-[#B91C1C]"
                            : "bg-[#F2F0EA] text-[#52525B]"
                        }`}
                      >
                        {overdue ? "Overdue" : countdown}
                      </span>
                    )}
                  </div>
                  <Select
                    ariaLabel="Assignment status"
                    value={a.status}
                    size="sm"
                    align="right"
                    className="w-[126px]"
                    onChange={(val) =>
                      void handleStatusChange(
                        a.id,
                        val as "pending" | "in_progress" | "completed",
                      )
                    }
                    options={[
                      { value: "pending", label: "Pending" },
                      { value: "in_progress", label: "In progress" },
                      { value: "completed", label: "Completed" },
                    ]}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
