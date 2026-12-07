import type {
  AuthStatus,
  BenchmarkRun,
  BenchmarkSummary,
  ModelInfo,
  OverviewStats,
  PriorityMode,
  ProviderHealthResponse,
} from "./types";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/+$/, "");

async function request<T>(path: string, init?: RequestInit, accessToken?: string): Promise<T> {
  const headers: Record<string, string> = {
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (init?.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  if (accessToken && accessToken.trim()) {
    headers["X-Access-Token"] = accessToken.trim();
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });

  if (!res.ok) {
    let detail = `Request failed with HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") {
        detail = body.detail;
      } else if (Array.isArray(body?.detail) && body.detail[0]?.msg) {
        detail = body.detail[0].msg;
      }
    } catch {
      // ignore non-JSON error
    }
    throw new Error(detail);
  }
  return (await res.json()) as T;
}

export const api = {
  baseUrl: API_BASE,
  getAuthStatus: () => request<AuthStatus>("/api/auth/status"),
  verifyAccessToken: (accessToken: string) =>
    request<{ authenticated: boolean }>("/api/auth/verify", { method: "POST" }, accessToken),
  getModels: () => request<ModelInfo[]>("/api/models"),
  getOverview: () => request<OverviewStats>("/api/overview"),
  getProviderHealth: () => request<ProviderHealthResponse>("/api/providers/health"),
  listBenchmarks: () => request<BenchmarkSummary[]>("/api/benchmarks?limit=50"),
  getBenchmark: (id: string) => request<BenchmarkRun>(`/api/benchmarks/${encodeURIComponent(id)}`),
  runBenchmark: (
    payload: {
      prompt: string;
      model_ids: string[];
      priority_mode: PriorityMode;
      run_ai_evaluation: boolean;
    },
    accessToken?: string
  ) =>
    request<BenchmarkRun>(
      "/api/benchmarks",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      accessToken
    ),
  submitManualEval: (
    runId: string,
    payload: {
      execution_id: string;
      prompt_adherence: number;
      visual_quality: number;
      photorealism: number;
      product_presentation: number;
      visual_artifacts: number;
      summary: string;
    },
    accessToken?: string
  ) =>
    request<BenchmarkRun>(
      `/api/benchmarks/${encodeURIComponent(runId)}/manual-eval`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      accessToken
    ),
  csvExportUrl: (runId: string) => `${API_BASE}/api/benchmarks/${encodeURIComponent(runId)}/export.csv`,
};
