"use client";

import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  DollarSign,
  Layers,
  Play,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { OverviewStats } from "@/lib/types";

interface OverviewViewProps {
  overview: OverviewStats | null;
  loading: boolean;
  onStartBenchmark: () => void;
  onInspectRun: (runId: string) => void;
}

export function OverviewView({
  overview,
  loading,
  onStartBenchmark,
  onInspectRun,
}: OverviewViewProps) {
  if (loading && !overview) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 animate-pulse rounded bg-zinc-800" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-lg border border-zinc-800 bg-[#111114]" />
          ))}
        </div>
      </div>
    );
  }

  if (!overview || overview.total_benchmarks === 0) {
    return (
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 pb-5">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
              Overview
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Aggregate model performance, latency, estimated cost, and evaluation outcomes.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartBenchmark}
            className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-500"
          >
            <Play className="h-4 w-4" />
            New Benchmark
          </button>
        </header>

        <div className="rounded-lg border border-zinc-800 bg-[#111114] p-10 text-center">
          <Layers className="mx-auto h-8 w-8 text-zinc-500" />
          <h2 className="mt-3 text-base font-medium text-zinc-200">
            No benchmark runs recorded yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-zinc-400">
            ModelBench AI does not display synthetic or fabricated metrics. Run your first
            multi-model comparison to populate real latency, cost, and quality analytics.
          </p>
          <button
            type="button"
            onClick={onStartBenchmark}
            className="mt-5 inline-flex items-center gap-2 rounded-md border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-100 hover:bg-zinc-800"
          >
            Open Benchmark Workspace
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  const latencyChartData = overview.model_stats
    .filter((m) => m.sample_size > 0 && m.avg_latency_ms !== null)
    .map((m) => ({
      name: m.model_name,
      latency_ms: m.avg_latency_ms,
      quality: m.avg_quality_score ?? 0,
    }));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 pb-5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
            Overview
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Empirical performance metrics computed strictly from recorded benchmark runs.
          </p>
        </div>
        <button
          type="button"
          onClick={onStartBenchmark}
          className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-500"
        >
          <Play className="h-4 w-4" />
          Run Benchmark
        </button>
      </header>

      {/* KPI Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-zinc-800 bg-[#111114] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Recorded Benchmarks</span>
            <Layers className="h-4 w-4 text-zinc-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-zinc-100">
            {overview.total_benchmarks}
          </div>
          <div className="mt-1 text-xs text-zinc-500">
            {overview.total_model_executions} total model executions
          </div>
        </div>

        <div className="rounded-lg border border-zinc-800 bg-[#111114] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Succeeded / Failed</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500/80" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-zinc-100">
            {overview.succeeded_executions}
            <span className="text-zinc-600"> / </span>
            <span className={overview.failed_executions > 0 ? "text-rose-400" : "text-zinc-400"}>
              {overview.failed_executions}
            </span>
          </div>
          <div className="mt-1 text-xs text-zinc-500">
            {overview.evaluated_executions} quality evaluations completed
          </div>
        </div>

        <div className="rounded-lg border border-zinc-800 bg-[#111114] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Mean Measured Latency</span>
            <Clock className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-zinc-100">
            {overview.avg_latency_ms !== null ? `${overview.avg_latency_ms.toFixed(0)} ms` : "N/A"}
          </div>
          <div className="mt-1 text-xs text-zinc-500">
            Monotonic timer across succeeded runs
          </div>
        </div>

        <div className="rounded-lg border border-zinc-800 bg-[#111114] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Estimated Unit Cost</span>
            <DollarSign className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-zinc-100">
            ${overview.total_estimated_cost_usd.toFixed(4)}
          </div>
          <div className="mt-1 text-xs text-zinc-500">
            Estimated equivalent ($0.00 billed on free tier)
          </div>
        </div>
      </section>

      {/* Charts */}
      {latencyChartData.length > 0 && (
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-lg border border-zinc-800 bg-[#111114] p-5">
            <h2 className="text-sm font-medium text-zinc-200">
              Average Generation Latency by Model (ms)
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Lower is faster. Measured end-to-end via server monotonic clock.
            </p>
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={latencyChartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                  <XAxis dataKey="name" stroke="#a1a1aa" fontSize={12} tickLine={false} />
                  <YAxis stroke="#a1a1aa" fontSize={12} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#18181b",
                      border: "1px solid #3f3f46",
                      borderRadius: "6px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="latency_ms" name="Avg Latency (ms)" fill="#6366f1" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-lg border border-zinc-800 bg-[#111114] p-5">
            <h2 className="text-sm font-medium text-zinc-200">
              Average Quality Score by Model (1-10)
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Subjective AI-assisted (Gemini multimodal) or manual assessment.
            </p>
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={latencyChartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                  <XAxis dataKey="name" stroke="#a1a1aa" fontSize={12} tickLine={false} />
                  <YAxis domain={[0, 10]} stroke="#a1a1aa" fontSize={12} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#18181b",
                      border: "1px solid #3f3f46",
                      borderRadius: "6px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="quality" name="Avg Quality (/10)" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      )}

      {/* Model Breakdown with Sample Size Disclosure */}
      <section className="rounded-lg border border-zinc-800 bg-[#111114]">
        <div className="border-b border-zinc-800 px-5 py-3.5">
          <h2 className="text-sm font-medium text-zinc-200">
            Model Performance Summary and Sample Size Disclosure
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-800 text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-5 py-3 font-medium">Model</th>
                <th className="px-5 py-3 font-medium">Samples (n)</th>
                <th className="px-5 py-3 font-medium">Success Rate</th>
                <th className="px-5 py-3 font-medium">Avg Latency</th>
                <th className="px-5 py-3 font-medium">Avg Quality</th>
                <th className="px-5 py-3 font-medium">Est. Cost / Image</th>
                <th className="px-5 py-3 font-medium">Reliability Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70 text-zinc-300">
              {overview.model_stats.map((m) => (
                <tr key={m.model_id} className="hover:bg-zinc-900/50">
                  <td className="px-5 py-3 font-medium text-zinc-100">{m.model_name}</td>
                  <td className="px-5 py-3 font-mono tabular-nums">{m.sample_size}</td>
                  <td className="px-5 py-3 font-mono tabular-nums">
                    {m.success_rate_pct !== null ? `${m.success_rate_pct.toFixed(1)}%` : "N/A"}
                  </td>
                  <td className="px-5 py-3 font-mono tabular-nums">
                    {m.avg_latency_ms !== null ? `${m.avg_latency_ms.toFixed(0)} ms` : "N/A"}
                  </td>
                  <td className="px-5 py-3 font-mono tabular-nums">
                    {m.avg_quality_score !== null ? `${m.avg_quality_score.toFixed(2)} / 10` : "N/A"}
                  </td>
                  <td className="px-5 py-3 font-mono tabular-nums">
                    {m.avg_estimated_cost_usd !== null ? `$${m.avg_estimated_cost_usd.toFixed(4)}` : "N/A"}
                  </td>
                  <td className="px-5 py-3 text-xs text-zinc-400">{m.reliability_note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent Runs */}
      <section className="rounded-lg border border-zinc-800 bg-[#111114]">
        <div className="border-b border-zinc-800 px-5 py-3.5">
          <h2 className="text-sm font-medium text-zinc-200">Recent Benchmark Runs</h2>
        </div>
        <div className="divide-y divide-zinc-800/70">
          {overview.recent_runs.map((run) => (
            <div
              key={run.id}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-zinc-900/50"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium text-zinc-200">{run.prompt}</p>
                  {run.is_demo_seed && (
                    <span className="shrink-0 rounded border border-zinc-700 bg-zinc-800/80 px-1.5 py-0.5 text-[10px] font-medium uppercase text-zinc-300">
                      Saved Real Demo
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-zinc-500">
                  <span>{new Date(run.created_at).toLocaleString()}</span>
                  <span>Mode: {run.priority_mode.replace(/_/g, " ")}</span>
                  <span className="font-mono">
                    {run.succeeded_count}/{run.model_count} succeeded
                  </span>
                  {run.total_latency_ms !== null && (
                    <span className="font-mono">{run.total_latency_ms.toFixed(0)} ms wall</span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onInspectRun(run.id)}
                className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                Inspect
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      <div className="flex items-start gap-2.5 rounded-md border border-zinc-800/90 bg-[#111114] p-3.5 text-xs text-zinc-400">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
        <p>{overview.methodology_note}</p>
      </div>
    </div>
  );
}
