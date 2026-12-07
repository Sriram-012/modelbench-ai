"use client";

import { ArrowRight, Clock, Download } from "lucide-react";
import { api } from "@/lib/api";
import type { BenchmarkSummary } from "@/lib/types";

interface HistoryViewProps {
  runs: BenchmarkSummary[];
  loading: boolean;
  onInspectRun: (runId: string) => void;
}

export function HistoryView({ runs, loading, onInspectRun }: HistoryViewProps) {
  return (
    <div className="space-y-6">
      <header className="border-b border-zinc-800/80 pb-5">
        <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
          Benchmark History
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Inspect past multi-model benchmark runs and export structured CSV evaluation reports.
        </p>
      </header>

      {loading && runs.length === 0 ? (
        <div className="h-48 animate-pulse rounded-lg border border-zinc-800 bg-[#111114]" />
      ) : runs.length === 0 ? (
        <div className="rounded-lg border border-zinc-800 bg-[#111114] p-10 text-center text-sm text-zinc-400">
          <Clock className="mx-auto mb-2 h-6 w-6 text-zinc-500" />
          No benchmark runs recorded yet.
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-zinc-800 bg-[#111114]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-800 text-xs uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Timestamp</th>
                  <th className="px-5 py-3 font-medium">Prompt</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Recommended</th>
                  <th className="px-5 py-3 font-medium">Wall Latency</th>
                  <th className="px-5 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70 text-zinc-300">
                {runs.map((run) => (
                  <tr key={run.id} className="hover:bg-zinc-900/50">
                    <td className="whitespace-nowrap px-5 py-3.5 text-xs text-zinc-400">
                      {new Date(run.created_at).toLocaleString()}
                    </td>
                    <td className="max-w-md px-5 py-3.5">
                      <div className="truncate font-medium text-zinc-200">{run.prompt}</div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-zinc-500">
                        <span>{run.priority_mode.replace(/_/g, " ")}</span>
                        {run.is_demo_seed && (
                          <span className="rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.2 text-[10px] uppercase text-zinc-300">
                            Saved Demo
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          run.status === "completed"
                            ? "bg-emerald-500/10 text-emerald-400"
                            : run.status === "partial"
                            ? "bg-amber-500/10 text-amber-400"
                            : "bg-rose-500/10 text-rose-400"
                        }`}
                      >
                        {run.succeeded_count}/{run.model_count} {run.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-indigo-300">
                      {run.recommended_model_id || "None"}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs tabular-nums text-zinc-300">
                      {run.total_latency_ms !== null ? `${run.total_latency_ms.toFixed(0)} ms` : "N/A"}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <a
                          href={api.csvExportUrl(run.id)}
                          download
                          className="inline-flex items-center gap-1 rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
                        >
                          <Download className="h-3.5 w-3.5" />
                          CSV
                        </a>
                        <button
                          type="button"
                          onClick={() => onInspectRun(run.id)}
                          className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-800/80 px-2.5 py-1 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
                        >
                          Inspect
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
