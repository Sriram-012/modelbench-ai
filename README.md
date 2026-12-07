# ModelBench AI

Intelligent AI Model Benchmarking and Evaluation Platform.

ModelBench AI is a full-stack AI engineering platform that executes identical text-to-image prompts in parallel across multiple generative AI models, measures actual end-to-end generation latency, tracks estimated unit costs, evaluates visual quality using Gemini multimodal vision, and recommends the most suitable model via a deterministic weighted scoring engine.

---

## Live Deployment

- **Frontend (Vercel Hobby)**: https://modelbench-ai.vercel.app
- **Backend API (Render Free Tier, Oregon)**: https://modelbench-ai.onrender.com
- **API Health Check**: https://modelbench-ai.onrender.com/health
- **GitHub Repository**: https://github.com/Sriram-012/modelbench-ai

---

## Real-World Problem

AI engineers and product teams must select generative models across competing trade-offs in output quality, inference latency, reliability, and cost. Vendor benchmarks rarely reflect domain-specific prompts, and single-model playgrounds make apples-to-apples comparisons slow and inconsistent.

ModelBench AI solves this by running comparable tasks in parallel across real AI models, recording objective timing and request telemetry, scoring outputs across structured visual criteria, and ranking models deterministically according to business priorities.

---

## Key Features

- **Parallel Multi-Model Benchmarking**: Executes identical prompts concurrently across selected free-tier Cloudflare Workers AI image models.
- **Side-by-Side Image Comparison**: Displays generated images alongside measured latency, resolution, retry counts, estimated unit costs, and explicit parameter disclosures.
- **Gemini Multimodal Evaluation**: Evaluates each generated image via Google Gemini (`gemini-3.5-flash-lite`) with Pydantic-validated 1.0 to 10.0 scores across five criteria:
  - Prompt Adherence
  - Visual Quality
  - Photorealism
  - Product Presentation
  - Visual Artifacts (higher = cleaner output)
- **Manual Evaluation Fallback**: Provides clearly labeled manual human evaluation controls if AI evaluation fails, is disabled, or hits quota limits. Scores are never fabricated.
- **Deterministic Weighted Recommendation Engine**: Ranks eligible models across four priority modes (`Best Quality`, `Fastest Generation`, `Lowest Cost`, `Balanced Performance`). Excludes failed models, handles equal values without division-by-zero, redistributes weights when quality scores are unavailable, and resolves ties deterministically.
- **Benchmark History and CSV Export**: Persists benchmark runs in SQLite and exports structured CSV reports per run.
- **Provider Health Monitoring**: Live connectivity checks, daily provider call quota tracking, and server-side cost guardrails.
- **Public Read-Only Demo + Protected Live Execution**: Public visitors can explore genuine saved benchmarks without API credentials; authorized users unlock live generation via a validated `X-Access-Token` modal stored in `sessionStorage`.

---

## Application Screenshots

### Overview Dashboard
![ModelBench AI Overview Dashboard](docs/screenshots/overview-dashboard.png)

### Benchmark Workspace and Side-by-Side Comparison
![ModelBench AI Benchmark Comparison](docs/screenshots/benchmark-comparison.png)

### Provider Health and Verified Model Registry
![ModelBench AI Provider Health](docs/screenshots/provider-health.png)

---

## System Architecture and Workflow

```mermaid
flowchart LR
    UI["Next.js Dashboard\n(Vercel Hobby)"] -->|HTTPS REST + X-Access-Token| API["FastAPI Backend\n(Render Free Tier / Docker)"]
    API --> SEC["Security & Quota Layer\n(Token Verify, Rate Limit, Daily Cap)"]
    API --> DB[("SQLite\n(modelbench.db)")]
    API -->|Parallel Async HTTPX| CF1["Cloudflare Workers AI\nflux-1-schnell"]
    API -->|Parallel Async HTTPX| CF2["Cloudflare Workers AI\nflux-2-klein-4b"]
    API -->|Multimodal Vision Eval| GEM["Google Gemini API\ngemini-3.5-flash-lite"]
    API --> SCORE["Weighted Scoring Engine\n(4 Priority Modes)"]
```

1. The user selects at least two models, enters a prompt, and chooses a business priority mode.
2. The backend validates input, enforces `X-Access-Token` (when enabled), per-IP rate limits, and daily provider call quotas.
3. Selected Cloudflare Workers AI models execute in parallel via `asyncio.gather`, with actual latency measured via `time.perf_counter()` and every attempt (including retries) logged to SQLite.
4. Succeeded images are evaluated in parallel by Gemini multimodal vision (`gemini-3.5-flash-lite`) returning strict JSON validated by Pydantic.
5. The scoring engine normalizes quality, latency, and estimated cost to produce deterministic rankings across all four priority modes.

---

## Technology Stack

- **Backend**: Python 3.12+, FastAPI, Pydantic v2, HTTPX, SQLAlchemy, SQLite, Pillow, Pytest
- **Frontend**: Next.js 15 (App Router), TypeScript, Tailwind CSS, Recharts, Lucide React
- **AI Providers**: Cloudflare Workers AI (free-tier image generation), Google Gemini API (`gemini-3.5-flash-lite` multimodal evaluation; paid image generation disabled)
- **Deployment**: Docker, Render Free Tier (Oregon region), Vercel Hobby

---

## Supported AI Models

| Model | Provider Identifier | Parameters and Request Format | Estimated Unit Cost (Free Tier) |
| :--- | :--- | :--- | :--- |
| **FLUX.1 Schnell** | `@cf/black-forest-labs/flux-1-schnell` | JSON payload, `steps=4`, provider default `1024x1024` output | `$0.0005` equivalent (`$0.00` billed within free tier) |
| **FLUX.2 Klein 4B** | `@cf/black-forest-labs/flux-2-klein-4b` | `multipart/form-data`, `width=1024`, `height=1024`, internal step schedule | `$0.0011` equivalent (`$0.00` billed within free tier) |
| **Gemini Multimodal Evaluator** | `gemini-3.5-flash-lite` | Structured JSON vision evaluation across 5 criteria (evaluation only) | Free-tier API quota |

Paid image generation providers (such as fal.ai or paid Gemini image generation) are disabled.

---

## Latest Verified Production Benchmark Results

Executed end-to-end on the deployed production stack (`https://modelbench-ai.vercel.app` -> `https://modelbench-ai.onrender.com` in Oregon):

| Model | Provider Identifier | Status | Measured Latency | Resolution | Estimated Cost | Gemini Quality Score |
| :--- | :--- | :--- | ---: | :---: | ---: | ---: |
| **FLUX.1 Schnell** | `@cf/black-forest-labs/flux-1-schnell` | Succeeded (1st attempt) | 1,582 ms | 1024x1024 | $0.0005 | **9.10 / 10** |
| **FLUX.2 Klein 4B** | `@cf/black-forest-labs/flux-2-klein-4b` | Succeeded (1st attempt) | 6,002 ms | 1024x1024 | $0.0011 | **9.72 / 10** |

- Both models generated `1024x1024` images cleanly on the first attempt with zero retries.
- Gemini multimodal vision evaluation (`gemini-3.5-flash-lite`) completed successfully for both outputs.
- **Important Disclosure**: These are preliminary results from a single benchmark run (`n=1`) and illustrate the quality-vs-latency/cost trade-off on one prompt (FLUX.2 Klein 4B scored higher on visual quality while FLUX.1 Schnell was 3.79x faster and lower estimated cost). They should not be interpreted as universal model rankings. Gemini scores are subjective AI-assisted assessments.

---

## Public Read-Only Demo and Private Live Execution

- **Public Read-Only Demo (No Credentials Required)**:
  - Open https://modelbench-ai.vercel.app.
  - Browse the Overview dashboard, inspect genuine saved side-by-side benchmark outputs, switch recommendation priority modes (`Best Quality`, `Fastest Generation`, `Lowest Cost`, `Balanced Performance`), inspect Provider Health, and export CSV reports.
- **Unlocking Private Live Execution**:
  - Click **Execution Access (Demo Mode)** in the left sidebar (or **Unlock Live Execution** in the Benchmark Workspace).
  - Enter the backend `X-Access-Token` in the masked input modal and click **Connect**.
  - The token is verified against `POST /api/auth/verify` before switching to **Live Mode**, stored only in browser `sessionStorage`, and sent via the `X-Access-Token` header on protected requests.
  - Click **Execution Access (Live Mode)** -> **Disconnect** at any time to clear `sessionStorage` and return to Demo Mode.

---

## Local Installation and Execution

### Prerequisites
- Python 3.12+
- Node.js 20+ and npm
- Cloudflare Workers AI credentials (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`)
- Google Gemini API key (`GEMINI_API_KEY`)

### 1. Backend Setup

```bash
cd backend
python -m venv .venv

# Windows PowerShell
.\.venv\Scripts\Activate.ps1
# macOS / Linux
# source .venv/bin/activate

pip install -r requirements-dev.txt
cp ../.env.example .env
# Populate credentials in backend/.env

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

### 3. Running Automated Tests

```bash
# Backend unit and API integration tests
cd backend
pytest -v

# Frontend TypeScript check and production build
cd frontend
npm run typecheck
npm run build
```

---

## Environment Variables

See `.env.example` for the full template. Never commit real credentials or place private tokens in `NEXT_PUBLIC_*` variables.

| Variable | Scope | Required | Description |
| :--- | :---: | :---: | :--- |
| `APP_ENV` | Backend | No | Runtime environment (`development` or `production`) |
| `DATABASE_URL` | Backend | Yes | SQLite connection string (`sqlite:///./modelbench.db` locally; `sqlite:////tmp/modelbench.db` on Render) |
| `CLOUDFLARE_ACCOUNT_ID` | Backend | Yes | Cloudflare account identifier |
| `CLOUDFLARE_API_TOKEN` | Backend | Yes | Cloudflare Workers AI API token |
| `GEMINI_API_KEY` | Backend | Yes | Google Gemini API key for multimodal evaluation |
| `GEMINI_EVAL_MODEL` | Backend | No | Evaluation model identifier (default: `gemini-3.5-flash-lite`) |
| `APP_ACCESS_TOKEN` | Backend | Prod | Secret token protecting `POST /api/benchmarks`, `POST /api/benchmarks/{id}/manual-eval`, and `POST /api/auth/verify` |
| `CORS_ORIGINS` | Backend | Yes | Comma-separated list of allowed frontend origins |
| `RATE_LIMIT_PER_MINUTE` | Backend | No | Per-IP sliding-window request limit for live benchmarks (default: `6`) |
| `DAILY_PROVIDER_CALL_LIMIT` | Backend | No | Daily cap across all provider calls (default: `40`) |
| `PROVIDER_TIMEOUT_SECONDS` | Backend | No | Per-request provider timeout in seconds (default: `45`) |
| `MAX_RETRIES` | Backend | No | Bounded retry count on recoverable errors (default: `1`) |
| `NEXT_PUBLIC_API_URL` | Frontend | Prod | Public backend base URL (e.g., `https://modelbench-ai.onrender.com`) |

---

## API Endpoints

| Method | Path | Protection | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/health` | Public | Service health check |
| `GET` | `/api/auth/status` | Public | Reports whether live execution requires `X-Access-Token` |
| `POST` | `/api/auth/verify` | Token | Verifies `X-Access-Token` without incurring provider calls |
| `GET` | `/api/models` | Public | Lists verified free-tier models with parameter and cost disclosures |
| `GET` | `/api/providers/health` | Public | Live Cloudflare and Gemini health status and daily call usage |
| `GET` | `/api/overview` | Public | Aggregate metrics, per-model sample sizes, and recent runs |
| `GET` | `/api/benchmarks` | Public | Lists saved benchmark runs |
| `POST` | `/api/benchmarks` | Token | Executes a parallel multi-model benchmark and evaluation |
| `GET` | `/api/benchmarks/{run_id}` | Public | Full benchmark run details, images, scores, and all 4 recommendations |
| `POST` | `/api/benchmarks/{run_id}/manual-eval` | Token | Saves manual human evaluation scores and recomputes recommendations |
| `GET` | `/api/benchmarks/{run_id}/export.csv` | Public | Downloads a structured CSV report for the benchmark run |

---

## Known Limitations and Free-Tier Restrictions

- **Ephemeral Render Storage**: On Render's free tier, `sqlite:////tmp/modelbench.db` resets on container restart or redeploy. ModelBench AI automatically loads a genuine saved benchmark (`backend/app/demo_seed.json`) when the database initializes empty so the public demo remains functional after restarts.
- **Cold Starts**: Render free-tier web services spin down after inactivity; the initial request after idle may take 30 to 50 seconds.
- **Regional Provider Availability**: The Render backend is deployed in the US Oregon region to ensure consistent Google Gemini API geographic availability.
- **Free-Tier Quotas**: Cloudflare Workers AI free tier provides 10,000 neurons/day, and Gemini free tier enforces per-minute and daily limits. Server-side rate limiting (`RATE_LIMIT_PER_MINUTE`) and daily call limits (`DAILY_PROVIDER_CALL_LIMIT`) are enforced to prevent quota exhaustion.
- **Small Sample Sizes**: Single-prompt benchmarks (`n=1`) are preliminary and not statistically representative of general model reliability or quality across all prompt categories.
