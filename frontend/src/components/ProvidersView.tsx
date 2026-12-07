"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Database,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type { ModelInfo, ProviderHealthResponse } from "@/lib/types";

interface ProvidersViewProps {
  health: ProviderHealthResponse | null;
  models: ModelInfo[];
  loading: boolean;
  onRefresh: () => void;
}

export function ProvidersView({
  health,
  models,
  loading,
  onRefresh,
}: ProvidersViewProps) {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 pb-5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
            Provider Health &amp; Registry
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Live connectivity status, daily provider call quotas, and free-tier model parameter disclosures.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Status
        </button>
      </header>

      {/* Provider Cards */}
      {health && (
        <>
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {health.providers.map((p) => (
              <div
                key={p.provider}
                className="rounded-lg border border-zinc-800 bg-[#111114] p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-100">{p.provider}</h2>
                    <div className="text-xs text-zinc-500">{p.role}</div>
                  </div>
                  {p.status === "healthy" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Healthy
                    </span>
                  ) : p.status === "degraded" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-400">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Degraded
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 px-2.5 py-0.5 text-xs font-medium text-rose-400">
                      <XCircle className="h-3.5 w-3.5" />
                      Unconfigured
                    </span>
                  )}
                </div>

                <p className="text-xs leading-relaxed text-zinc-400">{p.detail}</p>

                <div className="flex items-center justify-between border-t border-zinc-800/80 pt-3 text-xs text-zinc-400">
                  <span>
                    Calls Today:{" "}
                    <span className="font-mono text-zinc-200">{p.calls_today}</span>
                  </span>
                  <span>
                    Failures Today:{" "}
                    <span className="font-mono text-zinc-200">{p.failures_today}</span>
                  </span>
                </div>
              </div>
            ))}
          </section>

          <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-zinc-800 bg-[#111114] p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                Cost &amp; Quota Guardrails
              </div>
              <p className="mt-2 text-xs text-zinc-400">
                Daily provider call usage:{" "}
                <span className="font-mono text-zinc-200">
                  {health.daily_calls_used} / {health.daily_call_limit}
                </span>
                . Paid image generation providers (fal.ai, paid Gemini Imagen) are permanently disabled.
              </p>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-[#111114] p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
                <Database className="h-4 w-4 text-indigo-400" />
                Persistence Note
              </div>
              <p className="mt-2 text-xs text-zinc-400">{health.storage_note}</p>
            </div>
          </section>
        </>
      )}

      {/* Registered Models */}
      <section className="rounded-lg border border-zinc-800 bg-[#111114]">
        <div className="border-b border-zinc-800 px-5 py-3.5">
          <h2 className="text-sm font-medium text-zinc-200">
            Verified Free-Tier Model Registry
          </h2>
        </div>
        <div className="divide-y divide-zinc-800/70">
          {models.map((m) => (
            <div key={m.id} className="space-y-1.5 px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-sm font-medium text-zinc-100">{m.display_name}</span>
                  <span className="ml-2 font-mono text-xs text-zinc-500">
                    {m.provider_model_id}
                  </span>
                </div>
                <span className="font-mono text-xs text-zinc-300">
                  Est. ${m.estimated_cost_usd.toFixed(4)} / image
                </span>
              </div>
              <p className="text-xs text-zinc-400">{m.parameter_disclosure}</p>
              <p className="text-[11px] text-zinc-500">{m.cost_basis}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
