"use client";

import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Info,
  KeyRound,
  Loader2,
  Play,
  Sliders,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "@/lib/api";
import type {
  BenchmarkRun,
  ModelExecution,
  ModelInfo,
  PriorityMode,
} from "@/lib/types";

interface BenchmarkViewProps {
  models: ModelInfo[];
  activeRun: BenchmarkRun | null;
  liveProtected: boolean;
  accessToken: string;
  onAccessTokenChange: (token: string) => void;
  onRunCompleted: (run: BenchmarkRun) => void;
}

const PRESET_PROMPTS = [
  {
    label: "Studio Product (Watch)",
    prompt:
      "Commercial studio product photography of a matte titanium minimalist wristwatch resting on dark basalt stone, soft directional key light, subtle metallic reflections, crisp dial typography, 85mm macro lens",
  },
  {
    label: "Consumer Tech (Headphones)",
    prompt:
      "Editorial product shot of matte black over-ear wireless headphones on brushed aluminum stand, dark studio backdrop, rim lighting highlighting acoustic mesh and leather earcups, photorealistic",
  },
  {
    label: "Packaging (Espresso)",
    prompt:
      "Minimalist ceramic espresso cup next to a matte charcoal coffee bag on a warm walnut counter, natural morning window lighting, shallow depth of field, clean commercial composition",
  },
];

const PRIORITY_OPTIONS: { id: PriorityMode; label: string; weights: string }[] = [
  { id: "balanced_performance", label: "Balanced Performance", weights: "50% Q / 25% L / 25% C" },
  { id: "best_quality", label: "Best Quality", weights: "75% Q / 15% L / 10% C" },
  { id: "fastest_generation", label: "Fastest Generation", weights: "70% L / 20% Q / 10% C" },
  { id: "lowest_cost", label: "Lowest Cost", weights: "70% C / 20% Q / 10% L" },
];

const CRITERIA_LABELS: { key: keyof NonNullable<ModelExecution["evaluation"]>; label: string }[] = [
  { key: "prompt_adherence", label: "Prompt Adherence" },
  { key: "visual_quality", label: "Visual Quality" },
  { key: "photorealism", label: "Photorealism" },
  { key: "product_presentation", label: "Product Presentation" },
  { key: "visual_artifacts", label: "Artifact Cleanliness" },
];

export function BenchmarkView({
  models,
  activeRun,
  liveProtected,
  accessToken,
  onAccessTokenChange,
  onRunCompleted,
}: BenchmarkViewProps) {
  const [prompt, setPrompt] = useState(PRESET_PROMPTS[0].prompt);
  const [selectedModels, setSelectedModels] = useState<string[]>(() =>
    models.map((m) => m.id)
  );
  const [priorityMode, setPriorityMode] = useState<PriorityMode>("balanced_performance");
  const [viewMode, setViewMode] = useState<PriorityMode>("balanced_performance");
  const [runAiEval, setRunAiEval] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showTokenInput, setShowTokenInput] = useState(false);

  // Manual evaluation fallback state per execution ID
  const [manualOpenFor, setManualOpenFor] = useState<string | null>(null);
  const [manualScores, setManualScores] = useState({
    prompt_adherence: 8.0,
    visual_quality: 8.0,
    photorealism: 8.0,
    product_presentation: 8.0,
    visual_artifacts: 8.0,
    summary: "Manual visual inspection completed.",
  });
  const [submittingManual, setSubmittingManual] = useState(false);

  const effectiveSelected =
    selectedModels.length >= 2 ? selectedModels : models.map((m) => m.id);

  const toggleModel = (id: string) => {
    setSelectedModels((prev) => {
      const current = prev.length ? prev : models.map((m) => m.id);
      if (current.includes(id)) {
        if (current.length <= 2) return current;
        return current.filter((x) => x !== id);
      }
      return [...current, id];
    });
  };

  const handleRun = async () => {
    setError(null);
    setRunning(true);
    try {
      const result = await api.runBenchmark(
        {
          prompt,
          model_ids: effectiveSelected,
          priority_mode: priorityMode,
          run_ai_evaluation: runAiEval,
        },
        accessToken
      );
      setViewMode(priorityMode);
      onRunCompleted(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Benchmark execution failed.");
    } finally {
      setRunning(false);
    }
  };

  const handleManualSubmit = async (executionId: string) => {
    if (!activeRun) return;
    setSubmittingManual(true);
    setError(null);
    try {
      const updated = await api.submitManualEval(
        activeRun.id,
        { execution_id: executionId, ...manualScores },
        accessToken
      );
      onRunCompleted(updated);
      setManualOpenFor(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save manual evaluation.");
    } finally {
      setSubmittingManual(false);
    }
  };

  const activeRec =
    activeRun?.recommendations[viewMode] ||
    (activeRun ? activeRun.recommendations[activeRun.priority_mode] : undefined);

  const criteriaChartData = activeRun
    ? CRITERIA_LABELS.map((c) => {
        const row: Record<string, string | number> = { criterion: c.label };
        activeRun.executions.forEach((ex) => {
          const val = ex.evaluation?.[c.key];
          if (typeof val === "number") {
            row[ex.model_name] = val;
          }
        });
        return row;
      })
    : [];

  const hasEvaluatedScores = Boolean(
    activeRun?.executions.some((e) => e.evaluation?.status === "completed")
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 pb-5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
            Benchmark Workspace
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Execute identical prompts in parallel across free-tier image models and evaluate with Gemini multimodal vision.
          </p>
        </div>
        {liveProtected && (
          <button
            type="button"
            onClick={() => setShowTokenInput(!showTokenInput)}
            className="inline-flex items-center gap-2 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <KeyRound className="h-3.5 w-3.5 text-amber-400" />
            {accessToken ? "Access Token Set" : "Unlock Live Execution"}
          </button>
        )}
      </header>

      {liveProtected && !accessToken && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs text-amber-200">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <span className="font-medium text-amber-100">Public Read-Only Demo Mode:</span>{" "}
              You can inspect genuine saved benchmark results, switch recommendation priorities, and export CSV reports below. Live generation requires an access token to protect free-tier API quotas.
            </div>
          </div>
        </div>
      )}

      {showTokenInput && (
        <div className="rounded-lg border border-zinc-800 bg-[#111114] p-4">
          <label className="block text-xs font-medium text-zinc-300">
            Live Generation Access Token (stored in memory only, never persisted to public bundle)
          </label>
          <div className="mt-2 flex gap-2">
            <input
              type="password"
              value={accessToken}
              onChange={(e) => onAccessTokenChange(e.target.value)}
              placeholder="Enter X-Access-Token"
              className="flex-1 rounded-md border border-zinc-700 bg-[#09090b] px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowTokenInput(false)}
              className="rounded-md bg-zinc-800 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Configuration Panel */}
      <section className="rounded-lg border border-zinc-800 bg-[#111114] p-5 space-y-5">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="benchmark-prompt" className="text-xs font-medium uppercase tracking-wider text-zinc-400">
              Benchmark Prompt
            </label>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_PROMPTS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setPrompt(preset.prompt)}
                  className="rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-300 hover:border-zinc-700 hover:text-zinc-100"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
          <textarea
            id="benchmark-prompt"
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe the scene, product, lighting, and photographic style to benchmark across models..."
            className="mt-2 w-full rounded-md border border-zinc-800 bg-[#09090b] p-3 text-sm text-zinc-100 placeholder-zinc-500 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        {/* Model Selection */}
        <div>
          <div className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            Models to Compare (Select at least 2)
          </div>
          <div className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-2">
            {models.map((m) => {
              const selected = effectiveSelected.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => toggleModel(m.id)}
                  className={`flex flex-col rounded-md border p-3.5 text-left transition-colors ${
                    selected
                      ? "border-indigo-500/70 bg-indigo-500/5"
                      : "border-zinc-800 bg-[#09090b] hover:border-zinc-700"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-zinc-100">{m.display_name}</span>
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded border ${
                        selected
                          ? "border-indigo-500 bg-indigo-600 text-white"
                          : "border-zinc-700"
                      }`}
                    >
                      {selected && <Check className="h-3 w-3" />}
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-zinc-400">
                    {m.provider_model_id}
                  </div>
                  <div className="mt-2 text-[11px] leading-relaxed text-zinc-500">
                    {m.parameter_disclosure}
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-zinc-800/80 pt-2 text-[11px] text-zinc-400">
                    <span>Tier: {m.tier}</span>
                    <span className="font-mono">Est. ${m.estimated_cost_usd.toFixed(4)}/img</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Priority & Execution Row */}
        <div className="grid grid-cols-1 gap-4 border-t border-zinc-800/80 pt-4 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <div className="text-xs font-medium uppercase tracking-wider text-zinc-400">
              Recommendation Priority Mode
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PRIORITY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPriorityMode(opt.id)}
                  className={`rounded-md border px-2.5 py-2 text-left transition-colors ${
                    priorityMode === opt.id
                      ? "border-indigo-500 bg-indigo-500/10 text-zinc-100"
                      : "border-zinc-800 bg-[#09090b] text-zinc-400 hover:border-zinc-700"
                  }`}
                >
                  <div className="text-xs font-medium">{opt.label}</div>
                  <div className="mt-0.5 font-mono text-[10px] text-zinc-500">{opt.weights}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 lg:col-span-5 lg:justify-end">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={runAiEval}
                onChange={(e) => setRunAiEval(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-zinc-700 bg-zinc-900 text-indigo-600 focus:ring-indigo-500"
              />
              Run Gemini Multimodal Eval
            </label>

            <button
              type="button"
              onClick={handleRun}
              disabled={running || prompt.trim().length < 3 || effectiveSelected.length < 2}
              className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {running ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Benchmarking...
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  Run Parallel Benchmark
                </>
              )}
            </button>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-md border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {/* Active Run Results */}
      {activeRun ? (
        <div className="space-y-6">
          {/* Recommendation Banner + Mode Switcher */}
          <section className="rounded-lg border border-indigo-500/30 bg-[#111114] p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Award className="h-4 w-4 text-indigo-400" />
                  <span className="text-xs font-medium uppercase tracking-wider text-indigo-400">
                    Recommended Model
                  </span>
                  {activeRun.is_demo_seed && (
                    <span className="rounded border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[10px] font-medium uppercase text-zinc-300">
                      Genuine Saved Benchmark
                    </span>
                  )}
                  {activeRec?.is_tie && (
                    <span className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium uppercase text-amber-300">
                      Tie Resolved Deterministically
                    </span>
                  )}
                </div>
                <h2 className="text-lg font-semibold text-zinc-100">
                  {activeRec?.recommended_model_name ?? "No Model Recommended"}
                </h2>
                <p className="max-w-3xl text-sm text-zinc-300">
                  {activeRec?.explanation}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={api.csvExportUrl(activeRun.id)}
                  download
                  className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </a>
              </div>
            </div>

            {/* Priority Mode Inspector */}
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-800 pt-3.5">
              <span className="text-xs text-zinc-500">Evaluate recommendation under:</span>
              {PRIORITY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setViewMode(opt.id)}
                  className={`rounded px-2.5 py-1 text-xs transition-colors ${
                    viewMode === opt.id
                      ? "bg-indigo-600 font-medium text-white"
                      : "bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Weighted Ranking Table */}
            {activeRec && activeRec.rankings.length > 0 && (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-800 text-zinc-500">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Rank</th>
                      <th className="py-2 pr-4 font-medium">Model</th>
                      <th className="py-2 pr-4 font-medium">Weighted Score</th>
                      <th className="py-2 pr-4 font-medium">Quality (Raw / Norm)</th>
                      <th className="py-2 pr-4 font-medium">Latency (Raw / Norm)</th>
                      <th className="py-2 pr-4 font-medium">Est. Cost (Raw / Norm)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60 font-mono text-zinc-300">
                    {activeRec.rankings.map((r, i) => (
                      <tr key={r.model_id}>
                        <td className="py-2 pr-4">#{i + 1}</td>
                        <td className="py-2 pr-4 font-sans font-medium text-zinc-100">{r.model_name}</td>
                        <td className="py-2 pr-4 font-semibold text-indigo-300">{r.weighted_score.toFixed(3)}</td>
                        <td className="py-2 pr-4">
                          {r.raw_quality !== null ? `${r.raw_quality.toFixed(2)}/10` : "N/A"}{" "}
                          <span className="text-zinc-500">
                            ({r.normalized_quality !== null ? r.normalized_quality.toFixed(2) : "-"})
                          </span>
                        </td>
                        <td className="py-2 pr-4">
                          {r.raw_latency_ms.toFixed(0)} ms{" "}
                          <span className="text-zinc-500">({r.normalized_latency.toFixed(2)})</span>
                        </td>
                        <td className="py-2 pr-4">
                          ${r.raw_estimated_cost_usd.toFixed(4)}{" "}
                          <span className="text-zinc-500">({r.normalized_cost.toFixed(2)})</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Side-by-Side Image Comparison */}
          <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {activeRun.executions.map((ex) => {
              const isRecommended = activeRec?.recommended_model_id === ex.model_id;
              const ev = ex.evaluation;
              return (
                <div
                  key={ex.id}
                  className={`flex flex-col overflow-hidden rounded-lg border bg-[#111114] ${
                    isRecommended ? "border-indigo-500/60" : "border-zinc-800"
                  }`}
                >
                  {/* Card Header */}
                  <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-zinc-100">{ex.model_name}</h3>
                        {isRecommended && (
                          <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-medium text-indigo-300">
                            Top Ranked
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-zinc-500">
                        {ex.provider_model_id}
                      </div>
                    </div>
                    {ex.status === "succeeded" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Succeeded
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2.5 py-0.5 text-xs font-medium text-rose-400">
                        <XCircle className="h-3.5 w-3.5" />
                        Failed
                      </span>
                    )}
                  </div>

                  {/* Image Area */}
                  <div className="relative flex aspect-square items-center justify-center bg-[#09090b]">
                    {ex.image_data_uri ? (
                      <img
                        src={ex.image_data_uri}
                        alt={`Generated output by ${ex.model_name}`}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <div className="p-6 text-center text-xs text-rose-300">
                        <XCircle className="mx-auto mb-2 h-6 w-6 text-rose-400" />
                        <div>{ex.error_message || "Generation failed."}</div>
                      </div>
                    )}
                  </div>

                  {/* Metric Row */}
                  <div className="grid grid-cols-3 divide-x divide-zinc-800 border-y border-zinc-800 bg-[#0d0d10] text-center">
                    <div className="p-2.5">
                      <div className="text-[10px] uppercase text-zinc-500">Latency</div>
                      <div className="mt-0.5 font-mono text-xs font-medium text-zinc-200">
                        {ex.latency_ms !== null ? `${ex.latency_ms.toFixed(0)} ms` : "N/A"}
                      </div>
                    </div>
                    <div className="p-2.5">
                      <div className="text-[10px] uppercase text-zinc-500">Est. Cost</div>
                      <div className="mt-0.5 font-mono text-xs font-medium text-zinc-200">
                        ${ex.estimated_cost_usd.toFixed(4)}
                      </div>
                    </div>
                    <div className="p-2.5">
                      <div className="text-[10px] uppercase text-zinc-500">Output / Tries</div>
                      <div className="mt-0.5 font-mono text-xs font-medium text-zinc-200">
                        {ex.image_width && ex.image_height
                          ? `${ex.image_width}x${ex.image_height}`
                          : "N/A"}{" "}
                        ({ex.attempts}x)
                      </div>
                    </div>
                  </div>

                  {/* Evaluation Section */}
                  <div className="flex-1 space-y-3 p-4">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-medium text-zinc-300">
                        Quality Evaluation
                        {ev?.evaluator_type === "manual_human"
                          ? " (Manual Human)"
                          : " (Gemini Multimodal — Subjective AI-Assisted)"}
                      </div>
                      {ev?.overall_score !== null && ev?.overall_score !== undefined && (
                        <span className="font-mono text-sm font-semibold text-emerald-400">
                          {ev.overall_score.toFixed(2)} / 10
                        </span>
                      )}
                    </div>

                    {ev && ev.status === "completed" ? (
                      <>
                        <div className="space-y-2">
                          {CRITERIA_LABELS.map((c) => {
                            const score = ev[c.key] as number | null;
                            if (typeof score !== "number") return null;
                            return (
                              <div key={c.key} className="space-y-1">
                                <div className="flex justify-between text-[11px] text-zinc-400">
                                  <span>{c.label}</span>
                                  <span className="font-mono text-zinc-200">{score.toFixed(1)}</span>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                                  <div
                                    className="h-full bg-indigo-500"
                                    style={{ width: `${Math.min(100, score * 10)}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        {ev.summary && (
                          <p className="text-xs leading-relaxed text-zinc-300">{ev.summary}</p>
                        )}
                        <div className="text-[11px] text-zinc-500">{ev.disclaimer}</div>
                      </>
                    ) : ex.status === "succeeded" ? (
                      <div className="space-y-2.5 rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-xs">
                        <div className="text-amber-200">
                          {ev?.error_message || "Automated evaluation unavailable. Manual scoring is supported."}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setManualOpenFor(manualOpenFor === ex.id ? null : ex.id)
                          }
                          className="inline-flex items-center gap-1.5 rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                        >
                          <Sliders className="h-3.5 w-3.5" />
                          Enter Manual Evaluation
                        </button>
                      </div>
                    ) : (
                      <div className="text-xs text-zinc-500">
                        Evaluation skipped because generation failed.
                      </div>
                    )}

                    {/* Manual Evaluation Fallback Form */}
                    {manualOpenFor === ex.id && (
                      <div className="space-y-3 rounded-md border border-zinc-700 bg-[#09090b] p-3">
                        <div className="text-xs font-medium text-zinc-200">
                          Manual Evaluation Controls (1.0 - 10.0)
                        </div>
                        {(
                          [
                            ["prompt_adherence", "Prompt Adherence"],
                            ["visual_quality", "Visual Quality"],
                            ["photorealism", "Photorealism"],
                            ["product_presentation", "Product Presentation"],
                            ["visual_artifacts", "Artifact Cleanliness"],
                          ] as const
                        ).map(([field, label]) => (
                          <div key={field} className="flex items-center justify-between gap-3 text-xs">
                            <span className="text-zinc-400">{label}</span>
                            <div className="flex items-center gap-2">
                              <input
                                type="range"
                                min={1}
                                max={10}
                                step={0.5}
                                value={manualScores[field]}
                                onChange={(e) =>
                                  setManualScores((s) => ({
                                    ...s,
                                    [field]: parseFloat(e.target.value),
                                  }))
                                }
                                className="w-24 accent-indigo-500"
                              />
                              <span className="w-8 text-right font-mono text-zinc-200">
                                {manualScores[field].toFixed(1)}
                              </span>
                            </div>
                          </div>
                        ))}
                        <input
                          type="text"
                          value={manualScores.summary}
                          onChange={(e) =>
                            setManualScores((s) => ({ ...s, summary: e.target.value }))
                          }
                          className="w-full rounded border border-zinc-800 bg-[#111114] px-2.5 py-1.5 text-xs text-zinc-200"
                          placeholder="Concise manual notes..."
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setManualOpenFor(null)}
                            className="rounded px-2.5 py-1 text-xs text-zinc-400 hover:text-zinc-200"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={submittingManual}
                            onClick={() => handleManualSubmit(ex.id)}
                            className="rounded bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                          >
                            {submittingManual ? "Saving..." : "Save Manual Scores"}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Parameter Disclosure */}
                    <div className="border-t border-zinc-800/80 pt-2.5 text-[11px] text-zinc-500">
                      <span className="font-medium text-zinc-400">Parameters:</span>{" "}
                      {ex.parameter_disclosure}
                    </div>
                  </div>
                </div>
              );
            })}
          </section>

          {/* Criterion Comparison Chart */}
          {hasEvaluatedScores && (
            <section className="rounded-lg border border-zinc-800 bg-[#111114] p-5">
              <h3 className="text-sm font-medium text-zinc-200">
                Quality Evaluation Criterion Comparison
              </h3>
              <p className="mt-0.5 text-xs text-zinc-500">
                Side-by-side breakdown across all five evaluation criteria (1.0 - 10.0 scale).
              </p>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={criteriaChartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                    <XAxis dataKey="criterion" stroke="#a1a1aa" fontSize={11} tickLine={false} />
                    <YAxis domain={[0, 10]} stroke="#a1a1aa" fontSize={11} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#18181b",
                        border: "1px solid #3f3f46",
                        borderRadius: "6px",
                        fontSize: "12px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    {activeRun.executions.map((ex, idx) => (
                      <Bar
                        key={ex.id}
                        dataKey={ex.model_name}
                        fill={idx === 0 ? "#6366f1" : idx === 1 ? "#10b981" : "#f59e0b"}
                        radius={[4, 4, 0, 0]}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-zinc-800 bg-[#111114]/60 p-10 text-center text-sm text-zinc-400">
          <Clock className="mx-auto mb-2 h-6 w-6 text-zinc-500" />
          Configure a prompt above and run a parallel benchmark, or select a saved run from History.
        </div>
      )}
    </div>
  );
}
