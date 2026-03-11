# 📊 Sales Insight Automator

> Upload a CSV/XLSX sales file → AI generates an executive brief → arrives in your inbox.

Built for **Rabbitt AI** as a production-ready prototype demonstrating a secure, containerised AI pipeline.

---

## Live Demo

| Service  | URL |
|----------|-----|
| Frontend | `https://your-app.vercel.app` |
| API Docs (Swagger) | `https://your-api.onrender.com/docs` |
| ReDoc | `https://your-api.onrender.com/redoc` |

> Replace the placeholders above with your actual URLs after deployment.

---

## Architecture

```
┌─────────────────┐        ┌──────────────────────────────┐
│  Next.js SPA    │──POST──▶  FastAPI Backend               │
│  (Vercel)       │        │                              │
│                 │        │  ┌─────────┐  ┌───────────┐ │
│  • File Upload  │        │  │ Gemini  │  │   SMTP    │ │
│  • Email Input  │        │  │   AI    │  │  (Email)  │ │
│  • Live States  │        │  └─────────┘  └───────────┘ │
└─────────────────┘        └──────────────────────────────┘
```

**Flow:** User uploads file + email → API validates → Pandas parses CSV/XLSX → Gemini generates summary → SMTP delivers HTML email.

---

## Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14, React 18 |
| Backend | FastAPI, Uvicorn |
| AI | Google Gemini 1.5 Flash |
| Email | SMTP (Gmail / any provider) |
| Containerisation | Docker, docker-compose |
| CI/CD | GitHub Actions |

---

## Quick Start (docker-compose)

### 1. Clone the repo

```bash
git clone https://github.com/your-org/sales-insight-automator.git
cd sales-insight-automator
```

### 2. Configure environment variables

```bash
# Root .env (shared secret)
cp .env.example .env

# Backend secrets
cp backend/.env.example backend/.env

# Frontend (for local dev outside Docker)
cp frontend/.env.example frontend/.env.local
```

Edit **`backend/.env`** with your real credentials:

```env
GEMINI_API_KEY=AIza...
APP_API_KEY=super-secret-key-32chars+
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=you@gmail.com
SMTP_PASS=your-16-char-app-password   # Gmail → Account → Security → App Passwords
SMTP_FROM=you@gmail.com
ALLOWED_ORIGINS=http://localhost:3000
```

Make sure **`.env`** (root) matches `APP_API_KEY`:

```env
APP_API_KEY=super-secret-key-32chars+
```

### 3. Build & run

```bash
docker-compose up --build
```

| Service | Local URL |
|---------|-----------|
| Frontend | http://localhost:3000 |
| Backend API | http://localhost:8000 |
| Swagger UI | http://localhost:8000/docs |

### 4. Test the flow

1. Open http://localhost:3000
2. Drop `data/sales_q1_2026.csv` onto the upload zone
3. Enter your email address
4. Click **Generate & Send Report**
5. Check your inbox 🎉

---

## API Reference

Full interactive docs at `/docs` (Swagger UI) or `/redoc`.

### `POST /analyze`

Upload a sales file and receive an AI summary by email.

**Headers**

| Header | Required | Description |
|--------|----------|-------------|
| `X-API-Key` | ✅ | Must match `APP_API_KEY` in backend `.env` |
| `Content-Type` | auto | Set automatically by multipart form upload |

**Form fields**

| Field | Type | Description |
|-------|------|-------------|
| `file` | File | `.csv` or `.xlsx`, max 10 MB |
| `email` | string | Recipient email address |

**Success response `200`**

```json
{
  "status": "success",
  "message": "Report generated and sent to you@example.com.",
  "rows_processed": 6
}
```

**Error responses**

| Code | Meaning |
|------|---------|
| `401` | Missing or invalid `X-API-Key` |
| `400` | Bad file format or unparseable content |
| `413` | File exceeds 10 MB limit |
| `415` | Unsupported file type |
| `422` | Invalid email address |
| `429` | Rate limit exceeded (10 req/min per IP) |
| `502` | Upstream failure (AI or SMTP) |

---

## Security Design

### 1. API Key Authentication
Every mutating endpoint requires an `X-API-Key` header. The key is a shared secret stored in environment variables (never in source code). The frontend receives it as a build-time env var.

### 2. Rate Limiting
[slowapi](https://github.com/laurentS/slowapi) enforces **10 requests / minute per IP** on `/analyze`, preventing abuse and runaway AI costs.

### 3. Input Validation
- **File type**: only `.csv` / `.xlsx` by extension and MIME sniffing.
- **File size**: hard 10 MB cap before parsing begins.
- **Email**: regex-validated before any downstream call.

### 4. CORS
Origins are explicitly whitelisted via `ALLOWED_ORIGINS` env var. Wildcard `*` is only acceptable in development.

### 5. Non-root Container User
Both Docker images run processes as an unprivileged `appuser`, following the principle of least privilege.

### 6. Secrets in Env Vars
No secrets are hard-coded. `.env` files are listed in `.gitignore`. `.env.example` files contain only placeholder values.

### 7. No File Persistence
Uploaded files are processed in-memory (Python `io.BytesIO`) and never written to disk, eliminating data-residency risk.

---

## Deployment

### Backend → Render

1. Create a new **Web Service** from your GitHub repo.
2. Set **Root Directory** to `backend`.
3. Build command: `pip install -r requirements.txt`
4. Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
5. Add all environment variables from `backend/.env.example` in the Render dashboard.

### Frontend → Vercel

1. Import the repo in Vercel.
2. Set **Root Directory** to `frontend`.
3. Add env vars:
   - `NEXT_PUBLIC_API_URL` → your Render backend URL
   - `NEXT_PUBLIC_API_KEY` → same value as `APP_API_KEY`
4. Deploy — Vercel handles Next.js builds automatically.

---

## CI/CD Pipeline

`.github/workflows/ci.yml` runs on every PR and push to `main`:

```
Backend Lint (Ruff) ──┐
                       ├──▶ Docker Build (both images)
Frontend Lint + Build ─┘
```

- **Ruff** lints Python for style and errors.
- **ESLint** + `next build` validates the frontend.
- **Docker Buildx** builds both images (with layer caching) to catch Dockerfile regressions.

---

## Project Structure

```
sales-insight-automator/
├── backend/
│   ├── main.py              # FastAPI app (API, AI, email)
│   ├── requirements.txt
│   ├── Dockerfile
│   └── .env.example
├── frontend/
│   ├── pages/
│   │   ├── _app.js
│   │   └── index.js         # Single-page application
│   ├── styles/globals.css
│   ├── next.config.js
│   ├── package.json
│   ├── Dockerfile
│   └── .env.example
├── data/
│   └── sales_q1_2026.csv    # Sample data for testing
├── .github/
│   └── workflows/
│       └── ci.yml
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## Gmail Setup (App Password)

Standard Gmail passwords won't work with SMTP. Use an App Password:

1. Enable 2-Factor Authentication on your Google account.
2. Go to **Google Account → Security → 2-Step Verification → App Passwords**.
3. Create a password for "Mail" / "Other".
4. Copy the 16-character password into `SMTP_PASS`.

---

## Contributing

1. Fork the repo and create a feature branch.
2. Submit a PR targeting `main` — the CI pipeline will run automatically.
3. PRs require passing lint + build checks before merge.

---

*Built with ❤️ for Rabbitt AI · 2026*
