"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import type { AssignmentItem } from "@/lib/types";

export default function AssignmentsPage() {
  const [items, setItems] = useState<AssignmentItem[]>([]);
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#18181B]">Assignments</h1>
        <p className="mt-0.5 text-sm text-[#52525B]">
          Track coursework deadlines, progress status, and syllabus imports
        </p>
      </div>

      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 gap-3 rounded-lg border border-[#E5E3DC] bg-white p-4 sm:grid-cols-5"
      >
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Assignment title"
          required
          className="h-9 rounded-md border border-[#E5E3DC] bg-[#FAF9F6] px-3 text-xs text-[#18181B]"
        />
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
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          required
          className="h-9 rounded-md border border-[#E5E3DC] bg-[#FAF9F6] px-2.5 font-mono text-xs text-[#18181B]"
        />
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Notes (optional)"
          className="h-9 rounded-md border border-[#E5E3DC] bg-[#FAF9F6] px-3 text-xs text-[#18181B]"
        />
        <button
          type="submit"
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-[#1D4ED8] px-3 text-xs font-medium text-white hover:bg-[#1E40AF]"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
          Add assignment
        </button>
      </form>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {items.length === 0 ? (
          <p className="text-sm text-[#71717A]">No assignments recorded.</p>
        ) : (
          items.map((a) => {
            const overdue = Boolean(today) && a.status !== "completed" && a.due_date < today;
            return (
              <div
                key={a.id}
                className="flex flex-col justify-between rounded-lg border border-[#E5E3DC] bg-white p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs text-[#71717A]">{a.subject}</div>
                      <h2 className="mt-0.5 text-sm font-semibold text-[#18181B]">{a.title}</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDelete(a.id)}
                      aria-label={`Delete ${a.title}`}
                      className="text-[#71717A] hover:text-[#B91C1C]"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                    </button>
                  </div>
                  {a.notes && <p className="mt-2 text-xs text-[#52525B]">{a.notes}</p>}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#E5E3DC] pt-3">
                  <span
                    className={`font-mono text-xs ${
                      overdue ? "font-medium text-[#B91C1C]" : "text-[#52525B]"
                    }`}
                  >
                    Due {a.due_date} {overdue ? "(Overdue)" : ""}
                  </span>
                  <select
                    aria-label="Assignment status"
                    value={a.status}
                    onChange={(e) =>
                      void handleStatusChange(
                        a.id,
                        e.target.value as "pending" | "in_progress" | "completed",
                      )
                    }
                    className="h-7 rounded border border-[#E5E3DC] bg-[#FAF9F6] px-2 text-xs text-[#18181B]"
                  >
                    <option value="pending">Pending</option>
                    <option value="in_progress">In progress</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
