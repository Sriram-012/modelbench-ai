# ModelBench AI

Intelligent AI Model Benchmarking and Evaluation Platform.

ModelBench AI is a full-stack benchmarking platform that executes comparable text-to-image generation prompts in parallel across multiple real AI models, measures actual generation latency, tracks estimated free-tier unit costs, evaluates visual quality using Gemini multimodal vision, and recommends the most suitable model via a deterministic weighted scoring engine.

---

## Real-World Problem

AI engineers and product teams face a practical model selection problem: generative image models vary substantially in output quality, latency, reliability, and cost. Relying on vendor marketing claims or single-model playgrounds makes it difficult to choose the right model for specific business priorities such as fastest turnaround, lowest cost, or highest commercial visual quality.

## Solution

ModelBench AI provides a repeatable, transparent benchmarking workflow:

1. Runs identical prompts in parallel across verified free-tier Cloudflare Workers AI image generation models.
2. Measures actual end-to-end generation latency using server-side monotonic timers (`time.perf_counter()`).
3. Tracks real provider requests, retries, failures, and estimated free-tier unit costs (distinguished clearly from actual billing).
4. Evaluates each generated image across five structured visual criteria using Gemini multimodal vision (`gemini-3.5-flash-lite`), with a manual evaluation fallback if AI evaluation is unavailable.
5. Computes deterministic, normalized weighted recommendations across four business priority modes: Best Quality, Fastest Generation, Lowest Cost, and Balanced Performance.

---

## Core Features

- **Parallel Multi-Model Execution**: Executes identical prompts concurrently across selected Cloudflare Workers AI models (`@cf/black-forest-labs/flux-1-schnell` and `@cf/black-forest-labs/flux-2-klein-4b`).
- **Side-by-Side Visual Comparison**: Inspect generated images, measured latency, resolution, retry counts, estimated cost, and model parameter disclosures side by side.
- **Gemini Multimodal Evaluation**: Structured Pydantic-validated scoring across five criteria (1.0 to 10.0):
  - Prompt Adherence
  - Visual Quality
  - Photorealism
  - Product Presentation
  - Visual Artifacts (higher = cleaner output)
- **Manual Evaluation Fallback**: Clearly labeled manual human evaluation controls whenever Gemini evaluation is unavailable, disabled, or quota-exhausted. Never fabricates scores.
- **Deterministic Weighted Recommendation Engine**: Normalized scoring across four modes (`best_quality`, `fastest_generation`, `lowest_cost`, `balanced_performance`) that excludes failed models, handles equal values without division-by-zero, redistributes weights when quality scores are unavailable, and resolves ties deterministically.
- **Benchmark History and CSV Export**: Persists benchmark runs in SQLite and exports full structured CSV reports per run.
- **Provider Health Monitoring**: Live connectivity checks, daily provider call quota tracking, and explicit cost guardrails.
- **Public Read-Only Demo Protection**: Supports `APP_ACCESS_TOKEN` on live generation endpoints so public visitors can inspect genuine saved benchmark results without exposing private API credentials or exhausting free-tier quotas.

---

## Architecture

```mermaid
flowchart LR
    UI["Next.js Dashboard\n(Vercel Hobby)"] -->|HTTPS REST| API["FastAPI Backend\n(Render Free Tier / Docker)"]
    API --> SEC["Security Layer\n(Token Auth, Rate Limit, Daily Quota)"]
    API --> DB[("SQLite\n(modelbench.db)")]
    API -->|Parallel Async HTTPX| CF1["Cloudflare Workers AI\nflux-1-schnell"]
    API -->|Parallel Async HTTPX| CF2["Cloudflare Workers AI\nflux-2-klein-4b"]
    API -->|Multimodal Vision Eval| GEM["Google Gemini API\ngemini-3.5-flash-lite"]
    API --> SCORE["Weighted Scoring Engine\n(4 Priority Modes)"]
```

---

## Technology Stack

- **Backend**: Python 3.12+, FastAPI, Pydantic v2, HTTPX, SQLAlchemy, SQLite, Pillow, Pytest
- **Frontend**: Next.js 15 (App Router), TypeScript, Tailwind CSS, Recharts, Lucide React
- **AI Providers**: Cloudflare Workers AI (free tier image generation), Google Gemini API (`gemini-3.5-flash-lite` multimodal evaluation; paid image generation disabled)
- **Deployment**: Docker, Render Free Tier (backend), Vercel Hobby (frontend)

---

## Benchmark Methodology and Disclosures

- **Latency Measurement**: Actual wall-clock latency per provider attempt and overall execution is measured using Python's monotonic clock (`time.perf_counter()`).
- **Estimated Cost vs. Actual Billing**: Cloudflare Workers AI free tier provides 10,000 neurons/day at `$0.00` billed cost. ModelBench AI tracks estimated post-free-tier unit equivalents (`$0.0005` for FLUX.1 Schnell, `$0.0011` for FLUX.2 Klein 4B) solely to enable meaningful cost-vs-quality trade-off comparisons.
- **Parameter Differences**:
  - `@cf/black-forest-labs/flux-1-schnell`: Executed via JSON payload with `steps=4` and provider default output dimensions (`1024x1024`).
  - `@cf/black-forest-labs/flux-2-klein-4b`: Executed via `multipart/form-data` with `width=1024`, `height=1024`, and internal provider step schedule.
- **Subjective AI Evaluation**: Gemini multimodal scores are explicitly labeled as subjective AI-assisted assessments and should be used alongside human visual inspection.
- **Sample Size Discipline**: Small sample sizes (`n < 5`) are labeled preliminary; a single successful request is never represented as established statistical reliability.

---

## Actual Verified Live Benchmark Results

Executed live against Cloudflare Workers AI and evaluated with `gemini-3.5-flash-lite` (saved as genuine demo seed in `backend/app/demo_seed.json`):

**Prompt**:
> Commercial studio product photography of a matte titanium minimalist wristwatch resting on dark basalt stone, soft directional key light, subtle metallic reflections, crisp dial typography, 85mm macro lens

| Model | Provider Identifier | Status | Measured Latency | Resolution | Est. Cost (Free Tier) | Prompt Adherence | Visual Quality | Photorealism | Product Presentation | Artifact Cleanliness | Overall Score |
| :--- | :--- | :--- | ---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **FLUX.1 Schnell** | `@cf/black-forest-labs/flux-1-schnell` | Succeeded (1x) | 4,126.3 ms | 1024x1024 | $0.0005 | 9.5 | 9.0 | 8.8 | 9.2 | 8.5 | **9.00 / 10** |
| **FLUX.2 Klein 4B** | `@cf/black-forest-labs/flux-2-klein-4b` | Succeeded (1x) | 9,724.0 ms | 1024x1024 | $0.0011 | 8.5 | 8.0 | 8.0 | 8.5 | 7.0 | **8.00 / 10** |

**Recommendation Outcome (n=1)**:
- Best Quality, Fastest Generation, Lowest Cost, and Balanced Performance all selected **FLUX.1 Schnell** (normalized weighted score `1.000`), as it achieved higher evaluated quality, lower latency (2.36x faster), and lower estimated unit cost on this prompt.

---

## Local Installation

### Prerequisites
- Python 3.12+
- Node.js 20+ and npm
- Cloudflare Workers AI credentials (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`)
- Google Gemini API key (`GEMINI_API_KEY`)

### 1. Backend Setup

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements-dev.txt
cp ../.env.example .env
# Edit backend/.env with your credentials
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend Setup

```bash
cd frontend
npm install
# Optional: create frontend/.env.local with NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev
```

Open `http://localhost:3000`.

### 3. Running Tests

```bash
# Backend tests (11 unit and API integration tests)
cd backend
pytest -v

# Frontend typecheck and production build
cd frontend
npm run typecheck
npm run build
```

---

## Environment Configuration

See `.env.example` for all supported variables:

| Variable | Required | Description |
| :--- | :---: | :--- |
| `DATABASE_URL` | Yes | SQLite URL (`sqlite:///./modelbench.db` locally; `sqlite:////tmp/modelbench.db` on Render) |
| `CLOUDFLARE_ACCOUNT_ID` | Yes | Cloudflare account ID (backend only) |
| `CLOUDFLARE_API_TOKEN` | Yes | Cloudflare Workers AI token (backend only) |
| `GEMINI_API_KEY` | Yes | Google Gemini API key for multimodal evaluation (backend only) |
| `GEMINI_EVAL_MODEL` | No | Default: `gemini-3.5-flash-lite` |
| `APP_ACCESS_TOKEN` | Prod | Protects `POST /api/benchmarks` and manual eval endpoints in public deployments |
| `CORS_ORIGINS` | Yes | Comma-separated allowed frontend origins |
| `RATE_LIMIT_PER_MINUTE` | No | Per-IP rate limit for live benchmarks (default `6`) |
| `DAILY_PROVIDER_CALL_LIMIT` | No | Daily total provider call cap (default `40`) |
| `NEXT_PUBLIC_API_URL` | Frontend | Deployed Render backend base URL (no secrets) |

---

## API Endpoints

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Service health check |
| `GET` | `/api/auth/status` | Reports whether live generation requires `X-Access-Token` |
| `GET` | `/api/models` | Lists verified free-tier models with parameter and cost disclosures |
| `GET` | `/api/providers/health` | Live Cloudflare and Gemini health status and daily call usage |
| `GET` | `/api/overview` | Aggregate metrics, per-model stats with sample sizes, and recent runs |
| `GET` | `/api/benchmarks` | Lists saved benchmark runs |
| `POST` | `/api/benchmarks` | Executes a parallel multi-model benchmark (token-protected when configured) |
| `GET` | `/api/benchmarks/{run_id}` | Full benchmark run detail including images, scores, and all 4 recommendations |
| `POST` | `/api/benchmarks/{run_id}/manual-eval` | Submits manual human evaluation scores and recomputes recommendations |
| `GET` | `/api/benchmarks/{run_id}/export.csv` | Downloads a structured CSV report for the benchmark run |

---

## Deployment

### Backend (Render Free Tier)
1. Connect the GitHub repository `Sriram-012/modelbench-ai` in Render using `render.yaml` (Blueprint) or a Web Service with Docker runtime (`dockerfilePath: ./backend/Dockerfile`, `dockerContext: ./backend`).
2. Configure secret environment variables in Render: `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `GEMINI_API_KEY`, `APP_ACCESS_TOKEN`, and `CORS_ORIGINS` (set to your deployed Vercel frontend URL).
3. Verify `GET /health` returns HTTP 200.

### Frontend (Vercel Hobby)
1. Import `Sriram-012/modelbench-ai` in Vercel with Root Directory set to `frontend`.
2. Add environment variable `NEXT_PUBLIC_API_URL` pointing to your Render backend URL.
3. Deploy and verify the public demo loads genuine saved benchmark results.

---

## Known Limitations

- **Ephemeral Free-Tier Storage**: On Render's free tier, `sqlite:////tmp/modelbench.db` resets whenever the container restarts or redeploys. To preserve a recruiter-ready demonstration, ModelBench AI automatically seeds a genuine saved benchmark run (`backend/app/demo_seed.json`) when the database initializes empty.
- **Cold Starts**: Render free-tier web services spin down after inactivity; the first request after idle may take 30 to 50 seconds.
- **Free-Tier Quotas**: Cloudflare Workers AI free tier is capped at 10,000 neurons/day and Gemini free tier enforces per-minute/daily request quotas. Server-side rate limits and daily call caps are enforced to prevent accidental exhaustion.
- **Single-Run Sample Sizes**: Benchmarks on individual prompts reflect single-run performance (`n=1`) and should not be generalized without multi-prompt evaluation batches.
