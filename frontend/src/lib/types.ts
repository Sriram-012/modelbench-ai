export type PriorityMode =
  | "best_quality"
  | "fastest_generation"
  | "lowest_cost"
  | "balanced_performance";

export interface ModelInfo {
  id: string;
  display_name: string;
  provider: string;
  provider_model_id: string;
  default_params: Record<string, string | number>;
  parameter_disclosure: string;
  estimated_cost_usd: number;
  cost_basis: string;
  tier: string;
}

export interface EvaluationData {
  id: string;
  status: string;
  evaluator_type: string;
  evaluator_model: string | null;
  disclaimer: string;
  prompt_adherence: number | null;
  visual_quality: number | null;
  photorealism: number | null;
  product_presentation: number | null;
  visual_artifacts: number | null;
  overall_score: number | null;
  summary: string | null;
  strengths: string[];
  weaknesses: string[];
  error_message: string | null;
  eval_latency_ms: number | null;
  created_at: string;
}

export interface ModelExecution {
  id: string;
  model_id: string;
  model_name: string;
  provider: string;
  provider_model_id: string;
  status: string;
  latency_ms: number | null;
  estimated_cost_usd: number;
  cost_basis: string;
  parameters: Record<string, string | number>;
  parameter_disclosure: string;
  attempts: number;
  error_message: string | null;
  image_data_uri: string | null;
  image_mime: string | null;
  image_width: number | null;
  image_height: number | null;
  created_at: string;
  evaluation: EvaluationData | null;
}

export interface ModelScoreBreakdown {
  model_id: string;
  model_name: string;
  weighted_score: number;
  normalized_quality: number | null;
  normalized_latency: number;
  normalized_cost: number;
  raw_quality: number | null;
  raw_latency_ms: number;
  raw_estimated_cost_usd: number;
}

export interface ModeRecommendation {
  mode: PriorityMode;
  mode_label: string;
  recommended_model_id: string | null;
  recommended_model_name: string | null;
  is_tie: boolean;
  tied_model_ids: string[];
  weights_used: Record<string, number>;
  explanation: string;
  excluded_failed_models: string[];
  rankings: ModelScoreBreakdown[];
}

export interface BenchmarkRun {
  id: string;
  prompt: string;
  priority_mode: PriorityMode;
  status: string;
  is_demo_seed: boolean;
  created_at: string;
  total_latency_ms: number | null;
  recommended_model_id: string | null;
  recommendations: Record<string, ModeRecommendation>;
  executions: ModelExecution[];
}

export interface BenchmarkSummary {
  id: string;
  prompt: string;
  priority_mode: PriorityMode;
  status: string;
  is_demo_seed: boolean;
  created_at: string;
  total_latency_ms: number | null;
  recommended_model_id: string | null;
  model_count: number;
  succeeded_count: number;
  failed_count: number;
}

export interface ProviderHealthItem {
  provider: string;
  role: string;
  configured: boolean;
  status: string;
  detail: string;
  calls_today: number;
  failures_today: number;
  last_checked_at: string;
}

export interface ProviderHealthResponse {
  providers: ProviderHealthItem[];
  daily_call_limit: number;
  daily_calls_used: number;
  paid_providers_disabled: boolean;
  storage_note: string;
}

export interface ModelAggregateStats {
  model_id: string;
  model_name: string;
  sample_size: number;
  succeeded_count: number;
  failed_count: number;
  success_rate_pct: number | null;
  reliability_note: string;
  avg_latency_ms: number | null;
  avg_quality_score: number | null;
  avg_estimated_cost_usd: number | null;
}

export interface OverviewStats {
  total_benchmarks: number;
  total_model_executions: number;
  succeeded_executions: number;
  failed_executions: number;
  evaluated_executions: number;
  avg_latency_ms: number | null;
  total_estimated_cost_usd: number;
  model_stats: ModelAggregateStats[];
  recent_runs: BenchmarkSummary[];
  methodology_note: string;
}

export interface AuthStatus {
  live_generation_protected: boolean;
  mode: string;
}
