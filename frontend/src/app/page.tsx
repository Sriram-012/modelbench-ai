"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { AccessTokenModal } from "@/components/AccessTokenModal";
import { BenchmarkView } from "@/components/BenchmarkView";
import { HistoryView } from "@/components/HistoryView";
import { OverviewView } from "@/components/OverviewView";
import { ProvidersView } from "@/components/ProvidersView";
import { type NavTab, Sidebar } from "@/components/Sidebar";
import { api } from "@/lib/api";
import type {
  AuthStatus,
  BenchmarkRun,
  BenchmarkSummary,
  ModelInfo,
  OverviewStats,
  ProviderHealthResponse,
} from "@/lib/types";

const SESSION_TOKEN_KEY = "modelbench_access_token";

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [overview, setOverview] = useState<OverviewStats | null>(null);
  const [history, setHistory] = useState<BenchmarkSummary[]>([]);
  const [providerHealth, setProviderHealth] = useState<ProviderHealthResponse | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatus>({
    live_generation_protected: false,
    mode: "open_live",
  });
  const [activeRun, setActiveRun] = useState<BenchmarkRun | null>(null);
  const [accessToken, setAccessToken] = useState("");
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [backendError, setBackendError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setBackendError(null);
    try {
      const [mRes, oRes, hRes, pRes, aRes] = await Promise.all([
        api.getModels(),
        api.getOverview(),
        api.listBenchmarks(),
        api.getProviderHealth(),
        api.getAuthStatus(),
      ]);
      setModels(mRes);
      setOverview(oRes);
      setHistory(hRes);
      setProviderHealth(pRes);
      setAuthStatus(aRes);

      if (aRes.live_generation_protected && typeof window !== "undefined") {
        const stored = window.sessionStorage.getItem(SESSION_TOKEN_KEY) || "";
        if (stored.trim()) {
          try {
            await api.verifyAccessToken(stored);
            setAccessToken(stored);
            setIsAuthenticated(true);
          } catch {
            window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
            setAccessToken("");
            setIsAuthenticated(false);
          }
        }
      } else {
        setIsAuthenticated(true);
      }

      if (hRes.length > 0 && !activeRun) {
        const latest = await api.getBenchmark(hRes[0].id);
        setActiveRun(latest);
      }
    } catch (err) {
      setBackendError(
        err instanceof Error
          ? err.message
          : "Unable to reach ModelBench AI backend API."
      );
    } finally {
      setLoading(false);
    }
  }, [activeRun]);

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleInspectRun = async (runId: string) => {
    try {
      const run = await api.getBenchmark(runId);
      setActiveRun(run);
      setActiveTab("benchmark");
    } catch (err) {
      setBackendError(err instanceof Error ? err.message : "Failed to load benchmark run.");
    }
  };

  const handleRunCompleted = async (run: BenchmarkRun) => {
    setActiveRun(run);
    try {
      const [oRes, hRes, pRes] = await Promise.all([
        api.getOverview(),
        api.listBenchmarks(),
        api.getProviderHealth(),
      ]);
      setOverview(oRes);
      setHistory(hRes);
      setProviderHealth(pRes);
    } catch {
      // non-fatal refresh error
    }
  };

  const handleTokenConnected = (token: string) => {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
    }
    setAccessToken(token);
    setIsAuthenticated(true);
  };

  const handleTokenDisconnected = () => {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
    }
    setAccessToken("");
    setIsAuthenticated(false);
  };

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        liveProtected={authStatus.live_generation_protected}
        isAuthenticated={isAuthenticated}
        onOpenAuthModal={() => setAuthModalOpen(true)}
        dailyUsed={providerHealth?.daily_calls_used}
        dailyLimit={providerHealth?.daily_call_limit}
      />

      <main className="flex-1 overflow-x-hidden px-4 py-6 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-6xl space-y-6">
          {backendError && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>
                  Backend API unreachable ({api.baseUrl}): {backendError}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void loadAll()}
                className="inline-flex items-center gap-1 rounded border border-rose-400/40 px-2.5 py-1 text-xs font-medium text-rose-100 hover:bg-rose-500/20"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          )}

          {activeTab === "overview" && (
            <OverviewView
              overview={overview}
              loading={loading}
              onStartBenchmark={() => setActiveTab("benchmark")}
              onInspectRun={handleInspectRun}
            />
          )}

          {activeTab === "benchmark" && (
            <BenchmarkView
              models={models}
              activeRun={activeRun}
              liveProtected={authStatus.live_generation_protected}
              isAuthenticated={isAuthenticated}
              accessToken={accessToken}
              onOpenAuthModal={() => setAuthModalOpen(true)}
              onRunCompleted={handleRunCompleted}
            />
          )}

          {activeTab === "history" && (
            <HistoryView
              runs={history}
              loading={loading}
              onInspectRun={handleInspectRun}
            />
          )}

          {activeTab === "providers" && (
            <ProvidersView
              health={providerHealth}
              models={models}
              loading={loading}
              onRefresh={() => void loadAll()}
            />
          )}
        </div>
      </main>

      <AccessTokenModal
        open={authModalOpen}
        isAuthenticated={isAuthenticated}
        onClose={() => setAuthModalOpen(false)}
        onConnected={handleTokenConnected}
        onDisconnected={handleTokenDisconnected}
      />
    </div>
  );
}
