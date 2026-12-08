"use client";

import { useState } from "react";
import { CheckCircle2, ChevronDown, ChevronRight, Terminal, XCircle } from "lucide-react";
import type { ToolCallTrace } from "@/lib/types";

interface TraceInspectorProps {
  toolCalls: ToolCallTrace[];
  latencyMs?: number;
  promptTokens?: number;
  completionTokens?: number;
  mode?: string;
}

export function TraceInspector({
  toolCalls,
  latencyMs,
  promptTokens,
  completionTokens,
  mode,
}: TraceInspectorProps) {
  const [open, setOpen] = useState(false);

  if (toolCalls.length === 0 && !latencyMs) {
    return null;
  }

  const totalTokens = (promptTokens ?? 0) + (completionTokens ?? 0);

  return (
    <div className="mt-3 rounded-lg border border-[#E6E3DC] bg-white text-xs">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-[#52525B] transition-colors duration-150 hover:text-[#18181B]"
      >
        <span className="flex items-center gap-2 font-medium">
          {open ? (
            <ChevronDown className="h-3.5 w-3.5 text-[#71717A]" strokeWidth={1.5} />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-[#71717A]" strokeWidth={1.5} />
          )}
          <Terminal className="h-3.5 w-3.5 text-[#71717A]" strokeWidth={1.5} />
          <span>
            Agent trace · {toolCalls.length}{" "}
            {toolCalls.length === 1 ? "tool call" : "tool calls"}
          </span>
        </span>
        <span className="flex items-center gap-3 tabular-nums text-[#71717A]">
          {mode && <span className="capitalize">{mode}</span>}
          {totalTokens > 0 && <span>{totalTokens} tokens</span>}
          {typeof latencyMs === "number" && <span>{latencyMs.toFixed(0)} ms</span>}
        </span>
      </button>

      {open && (
        <div className="space-y-2 border-t border-[#E6E3DC] bg-[#F7F6F2]/60 p-3">
          {toolCalls.map((call, idx) => (
            <div
              key={`${call.tool}-${idx}`}
              className="rounded-md border border-[#E6E3DC] bg-white p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-medium text-[#18181B]">
                  {call.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D]" strokeWidth={1.5} />
                  ) : (
                    <XCircle className="h-3.5 w-3.5 text-[#B91C1C]" strokeWidth={1.5} />
                  )}
                  <span>{call.tool}</span>
                </span>
                <span className="tabular-nums text-xs text-[#71717A]">
                  {call.duration_ms.toFixed(1)} ms
                </span>
              </div>
              {Object.keys(call.args || {}).length > 0 && (
                <pre className="mt-2 overflow-x-auto rounded-md bg-[#F2F0EA] p-2.5 font-mono text-[11px] leading-relaxed text-[#52525B]">
                  {JSON.stringify(call.args, null, 2)}
                </pre>
              )}
              <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[#52525B] line-clamp-4">
                {call.result}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
