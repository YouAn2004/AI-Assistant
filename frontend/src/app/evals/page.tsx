"use client";

import { useEffect, useState } from "react";
import { Play } from "lucide-react";
import { api } from "@/lib/api";
import type { EvalReport, TraceStats } from "@/lib/types";

const CATEGORY_LABELS: Record<string, string> = {
  tool_routing: "Tool routing",
  rag_retrieval: "RAG retrieval",
  syllabus_extraction: "Syllabus",
};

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

  const metricBars = report
    ? [
        {
          label: "RAG Recall@3",
          detail: "15 academic retrieval queries",
          value: report.metrics.rag_recall_at_3 * 100,
          display: `${(report.metrics.rag_recall_at_3 * 100).toFixed(1)}%`,
          accent: true,
        },
        {
          label: "RAG MRR@5",
          detail: "Mean reciprocal rank across top 5",
          value: report.metrics.rag_mrr_at_5 * 100,
          display: report.metrics.rag_mrr_at_5.toFixed(3),
          accent: false,
        },
        {
          label: "Tool routing accuracy",
          detail: "20 single and multi-step prompts",
          value: report.metrics.tool_routing_accuracy * 100,
          display: `${(report.metrics.tool_routing_accuracy * 100).toFixed(1)}%`,
          accent: false,
        },
        {
          label: "Syllabus extraction F1",
          detail: "5 structured syllabus benchmarks",
          value: report.metrics.syllabus_extraction_f1 * 100,
          display: `${(report.metrics.syllabus_extraction_f1 * 100).toFixed(1)}%`,
          accent: false,
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-medium text-[#18181B]">Evaluations</h1>
          <p className="mt-1 text-sm text-[#52525B]">
            Automated 40-case benchmark suite and live agent execution telemetry
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleRun()}
          disabled={running}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#18181B] px-3.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#27272A] active:scale-[0.98] disabled:opacity-40"
        >
          <Play className="h-3.5 w-3.5" strokeWidth={1.5} />
          {running ? "Running..." : "Run offline evals"}
        </button>
      </div>

      {report && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[2fr_1fr]">
          <section className="rounded-xl border border-[#E6E3DC] bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <div className="flex items-baseline justify-between">
              <h2 className="text-sm font-semibold text-[#18181B]">Benchmark performance</h2>
              <span className="text-xs capitalize text-[#71717A]">{report.mode} suite</span>
            </div>

            <div className="mt-5 space-y-5">
              {metricBars.map((bar) => (
                <div key={bar.label}>
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <span className="text-sm font-medium text-[#18181B]">{bar.label}</span>
                      <span className="ml-2 text-xs text-[#71717A]">{bar.detail}</span>
                    </div>
                    <span
                      className={`text-sm font-semibold tabular-nums ${
                        bar.accent ? "text-[#1D4ED8]" : "text-[#18181B]"
                      }`}
                    >
                      {bar.display}
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#F2F0EA]">
                    <div
                      className={`h-full rounded-full ${
                        bar.accent ? "bg-[#1D4ED8]" : "bg-[#18181B]"
                      }`}
                      style={{ width: `${Math.min(100, Math.max(2, bar.value))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="flex flex-col justify-between rounded-xl border border-[#E6E3DC] bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <div>
              <h2 className="text-sm font-semibold text-[#18181B]">Suite summary</h2>
              <div className="mt-4 flex items-baseline gap-2">
                <span className="text-3xl font-medium tabular-nums text-[#1D4ED8]">
                  {report.passed_cases}/{report.total_cases}
                </span>
                <span className="text-xs text-[#71717A]">
                  cases passed ({(report.overall_pass_rate * 100).toFixed(1)}%)
                </span>
              </div>
            </div>

            <div className="mt-6 space-y-3 border-t border-[#E6E3DC] pt-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#71717A]">Median latency (p50)</span>
                <span className="font-medium tabular-nums text-[#18181B]">
                  {report.metrics.p50_latency_ms.toFixed(2)} ms
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#71717A]">Tail latency (p95)</span>
                <span className="font-medium tabular-nums text-[#18181B]">
                  {report.metrics.p95_latency_ms.toFixed(2)} ms
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#71717A]">Interactive chat runs</span>
                <span className="font-medium tabular-nums text-[#18181B]">
                  {traces?.total_runs ?? 0}
                </span>
              </div>
              {traces && traces.total_runs > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-[#71717A]">Live chat median</span>
                  <span className="font-medium tabular-nums text-[#18181B]">
                    {traces.p50_latency_ms} ms
                  </span>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      <section className="rounded-xl border border-[#E6E3DC] bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[#18181B]">Case breakdown</h2>
          <div className="inline-flex rounded-lg border border-[#E6E3DC] bg-[#F7F6F2] p-0.5 text-xs">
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
                className={`rounded-md px-2.5 py-1 transition-colors duration-150 ${
                  category === item.id
                    ? "bg-white font-medium text-[#1D4ED8] shadow-[0_1px_1px_rgba(0,0,0,0.04)]"
                    : "text-[#52525B] hover:text-[#18181B]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 max-h-[380px] overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-white">
              <tr className="border-b border-[#E6E3DC] text-[#71717A]">
                <th className="pb-2.5 pr-4 font-medium">Case</th>
                <th className="pb-2.5 pr-4 font-medium">Suite</th>
                <th className="pb-2.5 pr-4 font-medium">Prompt or query</th>
                <th className="pb-2.5 pr-4 font-medium">Result</th>
                <th className="pb-2.5 text-right font-medium">Latency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E3DC]">
              {cases.map((c) => (
                <tr key={c.id} className="transition-colors duration-150 hover:bg-[#F7F6F2]/70">
                  <td className="py-2.5 pr-4 font-medium tabular-nums text-[#52525B]">{c.id}</td>
                  <td className="py-2.5 pr-4 text-[#71717A]">
                    {CATEGORY_LABELS[c.category] || c.category}
                  </td>
                  <td className="py-2.5 pr-4 text-[#18181B]">{c.prompt}</td>
                  <td className="py-2.5 pr-4">
                    <span
                      className={`inline-flex items-center gap-1.5 font-medium ${
                        c.passed ? "text-[#15803D]" : "text-[#B91C1C]"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          c.passed ? "bg-[#15803D]" : "bg-[#B91C1C]"
                        }`}
                      />
                      {c.passed ? "Pass" : "Miss"}
                    </span>
                  </td>
                  <td className="py-2.5 text-right tabular-nums text-[#52525B]">
                    {c.latency_ms.toFixed(2)} ms
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-[#E6E3DC] bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#18181B]">Live agent telemetry</h2>
            <p className="mt-0.5 text-xs text-[#71717A]">
              Recorded across interactive chat sessions ({traces?.total_runs ?? 0} total)
            </p>
          </div>
          {traces && traces.total_runs > 0 && (
            <div className="flex gap-4 text-xs tabular-nums text-[#52525B]">
              <span>p50 {traces.p50_latency_ms} ms</span>
              <span>p95 {traces.p95_latency_ms} ms</span>
              <span>
                {traces.total_prompt_tokens + traces.total_completion_tokens} tokens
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
                <tr className="border-b border-[#E6E3DC] text-[#71717A]">
                  <th className="pb-2.5 pr-4 font-medium">Mode</th>
                  <th className="pb-2.5 pr-4 font-medium">Model</th>
                  <th className="pb-2.5 pr-4 font-medium">Tools invoked</th>
                  <th className="pb-2.5 pr-4 text-right font-medium">Tokens</th>
                  <th className="pb-2.5 text-right font-medium">Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E3DC]">
                {traces.recent_traces.map((t) => (
                  <tr key={t.id} className="transition-colors duration-150 hover:bg-[#F7F6F2]/70">
                    <td className="py-2.5 pr-4 capitalize font-medium text-[#18181B]">{t.mode}</td>
                    <td className="py-2.5 pr-4 text-[#52525B]">{t.model}</td>
                    <td className="py-2.5 pr-4 font-medium text-[#1D4ED8]">
                      {t.tool_calls.map((c) => c.tool).join(", ") || "None"}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums text-[#52525B]">
                      {t.prompt_tokens + t.completion_tokens}
                    </td>
                    <td className="py-2.5 text-right tabular-nums text-[#52525B]">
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
