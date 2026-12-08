"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Activity,
  BookOpen,
  Calendar,
  CheckSquare,
  FileText,
  GraduationCap,
  Menu,
  MessageSquare,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import type { DashboardSummary } from "@/lib/types";

const NAV_ITEMS = [
  { href: "/", label: "Assistant", icon: MessageSquare },
  { href: "/schedule", label: "Schedule", icon: Calendar },
  { href: "/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/assignments", label: "Assignments", icon: FileText },
  { href: "/tests", label: "Tests", icon: GraduationCap },
  { href: "/knowledge", label: "Knowledge & syllabus", icon: BookOpen },
  { href: "/evals", label: "Evaluations", icon: Activity },
];

export function Sidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);

  useEffect(() => {
    api
      .getSummary()
      .then(setSummary)
      .catch(() => setSummary(null));
  }, [pathname]);

  const navContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <div className="flex items-center justify-between px-2 pb-5 pt-1">
          <Link href="/" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#1D4ED8] text-xs font-medium text-white">
              Sy
            </span>
            <div>
              <div className="text-sm font-semibold tracking-tight text-[#18181B]">Synapse</div>
              <div className="text-xs text-[#71717A]">Academic assistant</div>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-md p-1 text-[#52525B] hover:bg-[#F3F2EE] md:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <nav className="space-y-1">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setMobileOpen(false)}
                className={`flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors ${
                  active
                    ? "bg-[#EFF6FF] font-medium text-[#1D4ED8]"
                    : "text-[#52525B] hover:bg-[#F3F2EE] hover:text-[#18181B]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                <span className="truncate">{label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="mt-6 rounded-lg border border-[#E5E3DC] bg-[#FAF9F6] p-3">
        <div className="flex items-center gap-2 text-xs font-medium text-[#18181B]">
          <span
            className={`h-2 w-2 rounded-full ${
              summary?.mode === "live" ? "bg-[#15803D]" : "bg-[#B45309]"
            }`}
          />
          <span>{summary?.mode === "live" ? "Live Gemini mode" : "Demo mode"}</span>
        </div>
        <p className="mt-1 font-mono text-[11px] text-[#71717A] truncate">
          {summary?.model || "Connecting to API"}
        </p>
      </div>
    </div>
  );

  return (
    <>
      <header className="flex items-center justify-between border-b border-[#E5E3DC] bg-white px-4 py-3 md:hidden">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded bg-[#1D4ED8] text-xs font-medium text-white">
            Sy
          </span>
          <span className="text-sm font-semibold text-[#18181B]">Synapse</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="rounded-md border border-[#E5E3DC] p-1.5 text-[#52525B]"
          aria-label="Open navigation"
        >
          <Menu className="h-4 w-4" strokeWidth={1.5} />
        </button>
      </header>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="w-64 border-r border-[#E5E3DC] bg-white">{navContent}</div>
          <button
            type="button"
            aria-label="Close backdrop"
            className="flex-1 bg-black/20"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <aside className="hidden w-60 shrink-0 border-r border-[#E5E3DC] bg-white md:block">
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>
    </>
  );
}
