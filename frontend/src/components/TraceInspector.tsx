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

  return (
    <div className="mt-2.5 rounded-md border border-[#E5E3DC] bg-[#FAF9F6] text-xs">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between px-3 py-2 text-left text-[#52525B] hover:text-[#18181B]"
      >
        <span className="flex items-center gap-2 font-medium">
          {open ? (
            <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.5} />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} />
          )}
          <Terminal className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>
            Agent trace ({toolCalls.length} {toolCalls.length === 1 ? "tool call" : "tool calls"})
          </span>
        </span>
        <span className="flex items-center gap-3 font-mono text-[11px] text-[#71717A]">
          {mode && <span>{mode}</span>}
          {typeof promptTokens === "number" && (promptTokens > 0 || (completionTokens ?? 0) > 0) && (
            <span>{promptTokens + (completionTokens ?? 0)} tok</span>
          )}
          {typeof latencyMs === "number" && <span>{latencyMs.toFixed(0)} ms</span>}
        </span>
      </button>

      {open && (
        <div className="space-y-2 border-t border-[#E5E3DC] p-3">
          {toolCalls.map((call, idx) => (
            <div key={`${call.tool}-${idx}`} className="rounded border border-[#E5E3DC] bg-white p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-mono text-[11px] font-medium text-[#18181B]">
                  {call.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D]" strokeWidth={1.5} />
                  ) : (
                    <XCircle className="h-3.5 w-3.5 text-[#B91C1C]" strokeWidth={1.5} />
                  )}
                  {call.tool}
                </span>
                <span className="font-mono text-[11px] text-[#71717A]">
                  {call.duration_ms.toFixed(1)} ms
                </span>
              </div>
              {Object.keys(call.args || {}).length > 0 && (
                <pre className="mt-1.5 overflow-x-auto rounded bg-[#F3F2EE] p-2 font-mono text-[11px] text-[#52525B]">
                  {JSON.stringify(call.args, null, 2)}
                </pre>
              )}
              <p className="mt-1.5 whitespace-pre-wrap text-[11px] text-[#52525B] line-clamp-4">
                {call.result}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
