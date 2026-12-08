"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Play, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import type { EvalReport, TraceStats } from "@/lib/types";

export default function EvalsPage() {
  const [report, setReport] = useState<EvalReport | null>(null);
  const [traces, setTraces] = useState<TraceStats | null>(null);
  const [category, setCategory] = useState<string>("all");
  const [running, setRunning] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([api.getLatestEvals(), api.getTraces()]).then(([ev, tr]) => {
      if (!active) return;
      setReport(ev);
      setTraces(tr);
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleRun() {
    setRunning(true);
    try {
      const updated = await api.runEvals();
      setReport(updated);
    } finally {
      setRunning(false);
    }
  }

  const cases = (report?.cases || []).filter(
    (c) => category === "all" || c.category === category,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#18181B]">
            Evaluations & telemetry
          </h1>
          <p className="mt-0.5 text-sm text-[#52525B]">
            Automated 40-case benchmark suite and live agent execution traces
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleRun()}
          disabled={running}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#1D4ED8] px-3.5 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5" strokeWidth={1.5} />
          {running ? "Running evals..." : "Run offline evals"}
        </button>
      </div>

      {report && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-lg border border-[#E5E3DC] bg-white p-4">
            <div className="text-xs text-[#71717A]">Tool routing</div>
            <div className="mt-1 font-mono text-xl font-medium text-[#18181B]">
              {(report.metrics.tool_routing_accuracy * 100).toFixed(1)}%
            </div>
          </div>
          <div className="rounded-lg border border-[#E5E3DC] bg-white p-4">
            <div className="text-xs text-[#71717A]">RAG Recall@3</div>
            <div className="mt-1 font-mono text-xl font-medium text-[#18181B]">
              {(report.metrics.rag_recall_at_3 * 100).toFixed(1)}%
            </div>
          </div>
          <div className="rounded-lg border border-[#E5E3DC] bg-white p-4">
            <div className="text-xs text-[#71717A]">RAG MRR@5</div>
            <div className="mt-1 font-mono text-xl font-medium text-[#18181B]">
              {report.metrics.rag_mrr_at_5.toFixed(3)}
            </div>
          </div>
          <div className="rounded-lg border border-[#E5E3DC] bg-white p-4">
            <div className="text-xs text-[#71717A]">Syllabus F1</div>
            <div className="mt-1 font-mono text-xl font-medium text-[#18181B]">
              {(report.metrics.syllabus_extraction_f1 * 100).toFixed(1)}%
            </div>
          </div>
          <div className="rounded-lg border border-[#E5E3DC] bg-white p-4">
            <div className="text-xs text-[#71717A]">Pass rate</div>
            <div className="mt-1 font-mono text-xl font-medium text-[#1D4ED8]">
              {report.passed_cases}/{report.total_cases}
            </div>
          </div>
        </div>
      )}

      <section className="rounded-lg border border-[#E5E3DC] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#18181B]">Benchmark case breakdown</h2>
          <div className="inline-flex rounded-md border border-[#E5E3DC] bg-[#FAF9F6] p-0.5 text-xs">
            {[
              { id: "all", label: "All" },
              { id: "tool_routing", label: "Tool routing" },
              { id: "rag_retrieval", label: "RAG retrieval" },
              { id: "syllabus_extraction", label: "Syllabus" },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setCategory(item.id)}
                className={`rounded px-2.5 py-1 transition-colors ${
                  category === item.id
                    ? "bg-white font-medium text-[#1D4ED8]"
                    : "text-[#52525B] hover:text-[#18181B]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E3DC] text-[#71717A]">
                <th className="pb-2 pr-3 font-medium">ID</th>
                <th className="pb-2 pr-3 font-medium">Category</th>
                <th className="pb-2 pr-3 font-medium">Prompt / Query</th>
                <th className="pb-2 pr-3 font-medium">Status</th>
                <th className="pb-2 text-right font-medium">Latency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E3DC]">
              {cases.map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5 pr-3 font-mono text-[#52525B]">{c.id}</td>
                  <td className="py-2.5 pr-3 font-mono text-[11px] text-[#71717A]">{c.category}</td>
                  <td className="py-2.5 pr-3 text-[#18181B]">{c.prompt}</td>
                  <td className="py-2.5 pr-3">
                    {c.passed ? (
                      <span className="inline-flex items-center gap-1 text-[#15803D]">
                        <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                        Pass
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#B91C1C]">
                        <XCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
                        Miss
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 text-right font-mono text-[#52525B]">
                    {c.latency_ms.toFixed(2)} ms
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-lg border border-[#E5E3DC] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#18181B]">Live agent telemetry</h2>
            <p className="text-xs text-[#71717A]">
              Recorded across interactive chat sessions ({traces?.total_runs ?? 0} total runs)
            </p>
          </div>
          {traces && traces.total_runs > 0 && (
            <div className="flex gap-4 font-mono text-xs text-[#52525B]">
              <span>p50 {traces.p50_latency_ms} ms</span>
              <span>p95 {traces.p95_latency_ms} ms</span>
              <span>
                tokens {traces.total_prompt_tokens + traces.total_completion_tokens}
              </span>
            </div>
          )}
        </div>

        {!traces || traces.recent_traces.length === 0 ? (
          <p className="mt-4 text-xs text-[#71717A]">
            Send a message in the Assistant tab to populate live execution traces.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E3DC] text-[#71717A]">
                  <th className="pb-2 pr-3 font-medium">Mode</th>
                  <th className="pb-2 pr-3 font-medium">Model</th>
                  <th className="pb-2 pr-3 font-medium">Tools invoked</th>
                  <th className="pb-2 pr-3 text-right font-medium">Tokens</th>
                  <th className="pb-2 text-right font-medium">Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E3DC]">
                {traces.recent_traces.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2.5 pr-3 font-mono text-[#18181B]">{t.mode}</td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-[#52525B]">{t.model}</td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-[#1D4ED8]">
                      {t.tool_calls.map((c) => c.tool).join(", ") || "none"}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono text-[#52525B]">
                      {t.prompt_tokens + t.completion_tokens}
                    </td>
                    <td className="py-2.5 text-right font-mono text-[#52525B]">
                      {t.total_latency_ms.toFixed(1)} ms
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
