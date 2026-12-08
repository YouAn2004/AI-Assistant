"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import type { TaskItem } from "@/lib/types";

const PRIORITY_STYLES: Record<TaskItem["priority"], string> = {
  high: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
  medium: "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]",
  low: "bg-[#F3F2EE] text-[#52525B] border-[#E5E3DC]",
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

  const filtered = tasks.filter((t) => {
    if (filter === "active") return !t.completed;
    if (filter === "completed") return t.completed;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#18181B]">Tasks</h1>
          <p className="mt-0.5 text-sm text-[#52525B]">
            Prioritised study actions synced with the assistant
          </p>
        </div>
        <div className="inline-flex rounded-md border border-[#E5E3DC] bg-white p-0.5 text-xs">
          {(["all", "active", "completed"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded px-3 py-1.5 capitalize transition-colors ${
                filter === tab
                  ? "bg-[#EFF6FF] font-medium text-[#1D4ED8]"
                  : "text-[#52525B] hover:text-[#18181B]"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 gap-3 rounded-lg border border-[#E5E3DC] bg-white p-4 sm:grid-cols-[1fr_130px_150px_110px]"
      >
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Add a study task"
          required
          className="h-9 rounded-md border border-[#E5E3DC] bg-[#FAF9F6] px-3 text-sm text-[#18181B]"
        />
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value as "low" | "medium" | "high")}
          className="h-9 rounded-md border border-[#E5E3DC] bg-[#FAF9F6] px-2.5 text-xs text-[#18181B]"
        >
          <option value="high">High priority</option>
          <option value="medium">Medium priority</option>
          <option value="low">Low priority</option>
        </select>
        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="h-9 rounded-md border border-[#E5E3DC] bg-[#FAF9F6] px-2.5 font-mono text-xs text-[#18181B]"
        />
        <button
          type="submit"
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-[#1D4ED8] px-3 text-xs font-medium text-white hover:bg-[#1E40AF]"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
          Add task
        </button>
      </form>

      <div className="divide-y divide-[#E5E3DC] rounded-lg border border-[#E5E3DC] bg-white">
        {filtered.length === 0 ? (
          <p className="p-6 text-sm text-[#71717A]">No tasks in this view.</p>
        ) : (
          filtered.map((task) => (
            <div key={task.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <label className="flex flex-1 cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={task.completed}
                  onChange={() => void handleToggle(task)}
                  className="h-4 w-4 rounded border-[#E5E3DC] accent-[#1D4ED8]"
                />
                <span
                  className={`text-sm ${
                    task.completed ? "text-[#71717A] line-through" : "text-[#18181B]"
                  }`}
                >
                  {task.title}
                </span>
              </label>
              <div className="flex items-center gap-2.5">
                {task.due_date && (
                  <span className="font-mono text-xs text-[#71717A]">{task.due_date}</span>
                )}
                <span
                  className={`rounded border px-2 py-0.5 text-[11px] capitalize ${
                    PRIORITY_STYLES[task.priority]
                  }`}
                >
                  {task.priority}
                </span>
                <button
                  type="button"
                  onClick={() => void handleDelete(task.id)}
                  aria-label={`Delete ${task.title}`}
                  className="text-[#71717A] hover:text-[#B91C1C]"
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
