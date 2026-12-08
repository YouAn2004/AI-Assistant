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

const WORKSPACE_NAV = [
  { href: "/", label: "Assistant", icon: MessageSquare },
  { href: "/schedule", label: "Schedule", icon: Calendar },
  { href: "/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/assignments", label: "Assignments", icon: FileText },
  { href: "/tests", label: "Tests", icon: GraduationCap },
];

const INTELLIGENCE_NAV = [
  { href: "/knowledge", label: "Knowledge & syllabus", icon: BookOpen },
  { href: "/evals", label: "Evaluations", icon: Activity },
];

function BrandMark() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="24" height="24" rx="6" fill="#18181B" />
      <path
        d="M7.5 15.5L12 8.5L16.5 15.5M9.2 13H14.8"
        stroke="#FFFFFF"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getSummary()
      .then((data) => {
        if (active) setSummary(data);
      })
      .catch(() => {
        if (active) setSummary(null);
      });
    return () => {
      active = false;
    };
  }, [pathname]);

  function renderNavGroup(
    label: string,
    items: typeof WORKSPACE_NAV,
    topMargin: string,
  ) {
    return (
      <div className={topMargin}>
        <div className="mb-2 px-2.5 text-xs font-medium text-[#71717A]">{label}</div>
        <nav className="space-y-1">
          {items.map(({ href, label: itemLabel, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setMobileOpen(false)}
                className={`flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors duration-150 ${
                  active
                    ? "bg-[#EEF3FF] font-medium text-[#1D4ED8]"
                    : "font-normal text-[#52525B] hover:bg-[#F2F0EA] hover:text-[#18181B]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                <span className="truncate">{itemLabel}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    );
  }

  const navContent = (
    <div className="flex h-full flex-col p-4">
      <div className="flex items-center justify-between px-2 py-1">
        <Link
          href="/"
          className="flex items-center gap-2.5"
          onClick={() => setMobileOpen(false)}
        >
          <BrandMark />
          <span className="text-base font-semibold text-[#18181B]">Synapse</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-[#52525B] hover:bg-[#F2F0EA] md:hidden"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" strokeWidth={1.5} />
        </button>
      </div>

      {renderNavGroup("Workspace", WORKSPACE_NAV, "mt-6")}
      {renderNavGroup("Intelligence", INTELLIGENCE_NAV, "mt-6")}

      <div className="mt-6 border-t border-[#E6E3DC] pt-4 px-2.5">
        <div className="flex items-center gap-2 text-xs font-medium text-[#52525B]">
          <span
            className={`h-2 w-2 rounded-full ${
              summary?.mode === "live" ? "bg-[#15803D]" : "bg-[#B45309]"
            }`}
          />
          <span>
            {summary?.mode === "live"
              ? `Live · ${summary.model}`
              : "Demo mode"}
          </span>
        </div>
        <p className="mt-1 text-xs text-[#71717A]">
          {summary?.mode === "live"
            ? "Connected to Gemini API"
            : "Local router & BM25 active"}
        </p>
      </div>
    </div>
  );

  return (
    <>
      <header className="flex items-center justify-between border-b border-[#E6E3DC] bg-white px-4 py-3 md:hidden">
        <Link href="/" className="flex items-center gap-2">
          <BrandMark />
          <span className="text-base font-semibold text-[#18181B]">Synapse</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="rounded-lg border border-[#E6E3DC] p-1.5 text-[#52525B]"
          aria-label="Open navigation"
        >
          <Menu className="h-4 w-4" strokeWidth={1.5} />
        </button>
      </header>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="w-64 border-r border-[#E6E3DC] bg-white">{navContent}</div>
          <button
            type="button"
            aria-label="Close backdrop"
            className="flex-1 bg-black/20"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <aside className="hidden w-64 shrink-0 border-r border-[#E6E3DC] bg-white md:block">
        <div className="sticky top-0 h-screen overflow-y-auto">{navContent}</div>
      </aside>
    </>
  );
}
