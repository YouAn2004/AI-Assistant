"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { Select } from "@/components/Select";
import { formatShortDate } from "@/lib/format";
import type { TaskItem } from "@/lib/types";

const PRIORITY_DOT: Record<TaskItem["priority"], string> = {
  high: "bg-[#B91C1C]",
  medium: "bg-[#B45309]",
  low: "bg-[#A1A1AA]",
};

export default function TasksPage() {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [filter, setFilter] = useState<"all" | "active" | "completed">("all");
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [dueDate, setDueDate] = useState("");

  const load = useCallback(async () => {
    setTasks(await api.listTasks());
  }, []);

  useEffect(() => {
    let active = true;
    api.listTasks().then((data) => {
      if (active) setTasks(data);
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    await api.createTask({
      title: title.trim(),
      priority,
      due_date: dueDate || null,
    });
    setTitle("");
    setDueDate("");
    await load();
  }

  async function handleToggle(task: TaskItem) {
    await api.updateTask(task.id, { completed: !task.completed });
    await load();
  }

  async function handleDelete(id: string) {
    await api.deleteTask(id);
    await load();
  }

  const activeCount = tasks.filter((t) => !t.completed).length;
  const filtered = tasks.filter((t) => {
    if (filter === "active") return !t.completed;
    if (filter === "completed") return t.completed;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-medium text-[#18181B]">Tasks</h1>
          <p className="mt-1 text-sm tabular-nums text-[#52525B]">
            {activeCount} active · {tasks.length - activeCount} completed
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-[#E6E3DC] bg-white p-1 text-xs">
          {(["all", "active", "completed"] as const).map((tab) => (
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
      </div>

      <div className="rounded-xl border border-[#E6E3DC] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <form
          onSubmit={handleAdd}
          className="grid grid-cols-1 gap-2.5 rounded-t-xl border-b border-[#E6E3DC] bg-[#F7F6F2]/60 p-4 sm:grid-cols-[1fr_144px_150px_auto]"
        >
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Add a study task..."
            required
            className="h-9 rounded-lg border border-[#E6E3DC] bg-white px-3 text-sm text-[#18181B] placeholder:text-[#71717A] focus:border-[#1D4ED8] focus:outline-none"
          />
          <Select
            ariaLabel="Task priority"
            value={priority}
            onChange={(val) => setPriority(val as "low" | "medium" | "high")}
            className="w-full"
            options={[
              { value: "high", label: "High priority" },
              { value: "medium", label: "Medium priority" },
              { value: "low", label: "Low priority" },
            ]}
          />
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="h-9 rounded-lg border border-[#E6E3DC] bg-white px-2.5 text-xs tabular-nums text-[#18181B]"
          />
          <button
            type="submit"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#18181B] px-3.5 text-xs font-medium text-white transition-colors duration-150 hover:bg-[#27272A] active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
            Add
          </button>
        </form>

        <div className="divide-y divide-[#E6E3DC]">
          {filtered.length === 0 ? (
            <p className="p-8 text-sm text-[#71717A]">No tasks in this view.</p>
          ) : (
            filtered.map((task) => (
              <div
                key={task.id}
                className="group flex min-h-[52px] items-center justify-between gap-4 px-5 py-3 transition-colors duration-150 hover:bg-[#F7F6F2]/60"
              >
                <label className="flex flex-1 cursor-pointer items-center gap-3 min-w-0">
                  <input
                    type="checkbox"
                    checked={task.completed}
                    onChange={() => void handleToggle(task)}
                    className="h-4 w-4 rounded border-[#D4D0C7] accent-[#1D4ED8]"
                  />
                  <span
                    className={`truncate text-sm ${
                      task.completed ? "text-[#71717A] line-through" : "text-[#18181B]"
                    }`}
                  >
                    {task.title}
                  </span>
                </label>

                <div className="flex shrink-0 items-center gap-4">
                  {task.due_date && (
                    <span className="text-xs tabular-nums text-[#71717A]">
                      {formatShortDate(task.due_date)}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 text-xs capitalize text-[#52525B]">
                    <span className={`h-1.5 w-1.5 rounded-full ${PRIORITY_DOT[task.priority]}`} />
                    {task.priority}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDelete(task.id)}
                    aria-label={`Delete ${task.title}`}
                    className="rounded-md p-1 text-[#71717A] opacity-50 transition-opacity duration-150 hover:text-[#B91C1C] group-hover:opacity-100"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
