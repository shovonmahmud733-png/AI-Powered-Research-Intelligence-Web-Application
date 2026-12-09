# AI-Powered Research Intelligence Platform

> **AI should augment the researcher, not replace the researcher.**

A full-stack, evidence-driven **Academic Research SaaS Operating System** designed for university students, researchers, academics, and research teams—featuring strict multi-tenant user isolation, server-enforced Role-Based Access Control (`USER` & `ADMIN`), persistent relational storage, grounded page-aware PDF RAG, and 20+ structured scientific research modules.

---

## Live Demo URL

- **Production Website (Vercel):** https://ai-powered-research-intelligence-we.vercel.app
- **Landing Page:** https://ai-powered-research-intelligence-we.vercel.app/landing
- **Workspace Login / Register:** `/login` · `/register` · `/admin`

---

## Project Overview

Unlike generic PDF chat wrappers, the **AI-Powered Research Intelligence Platform** is engineered around **epistemic traceability, scientific rigor, cross-paper synthesis, and researcher control**:

1. **No Evidence, No Claim**: Never fabricates citations, DOIs, page numbers, or findings. When evidence is absent from indexed manuscripts, the engine explicitly reports insufficient evidence.
2. **Strict Document & User Isolation**: Single-paper and project-scoped retrieval prevents cross-document contamination and enforces per-user ownership at the server boundary.
3. **Epistemological Humility**: Research gaps and machine suggestions are explicitly labeled as exploratory candidates requiring researcher verification.
4. **Multi-LLM & Zero-Key Resilience**: Supports OpenAI, Anthropic, Google Gemini, Groq, and Ollama via server-side environment variables, while shipping with a deterministic **Local Academic Reasoning Engine** (`offline-academic-reasoner-v1`) that executes vector RAG out of the box.

---

## Key Features

Capabilities follow a 5-stage scientific research workflow:

- **Discover**: Live Crossref REST API academic search, DOI metadata lookups, transparent relevance breakdown, personalized research feed, and scholarly trends.
- **Understand**: Page-aware PDF parsing (`pdf-parse`) with section detection, hybrid lexical + semantic chunk retrieval, "Ask the Paper", and 13-dimension structured paper analysis.
- **Investigate**: Hierarchical Evidence Engine (`Claim → Evidence → Paper → Section → Page`), Claim Verifier (`Supported`, `Partially Supported`, `Contradicted`, `Insufficient Evidence`), Contradiction Detector, Research Gap Synthesizer, and interactive Research Knowledge Graph.
- **Build**: Inline-editable Literature Matrix with CSV export, neutral Multi-Paper Comparison, ML Experiment Tracker, and Paper-to-Code reference starter generator (grounded in actual paper analysis and chunks).
- **Write**: Research Notes, Citation Intelligence (APA 7, IEEE, MLA, Chicago, Harvard, BibTeX, RIS), Missing Citation Detector, PRISMA Systematic Review screening, and Human-First Socratic study tools.

---

## User Panel Features

Accessible from the researcher workspace (`/`) and dedicated auth routes (`/login`, `/register`):

- **Real User Dashboard Metrics**: Database-backed totals for projects, uploaded papers, saved papers, collections, notes, evidence records, and AI conversations.
- **Academic Profile & Account Settings**: Manage full name, institution/affiliation, field of study, bio, avatar URL, research interests, workspace preferences, granular notification preferences, and secure password changes.
- **Personal Research Workspace**: Full CRUD for private research projects, PDF manuscript ingestion, personal **Paper Collections**, **Saved/Bookmarked Papers** with notes, and account deletion.
- **Activity & AI History**: Persisted timeline of uploads, searches, AI conversations, profile updates, and bookmarks, plus one-click resume for previous AI sessions.
- **In-App Notifications**: Real header notification bell with unread counter, onboarding/upload/security alerts, and mark-all-read support.

---

## Admin Panel Features

Dedicated RBAC-protected console accessible at `/admin` and directly inside the workspace navigation for `ADMIN` accounts (`requireAdmin` enforced on every endpoint):

- **Admin Overview**: Live relational database metrics (total/active/inactive/suspended users, admin count, projects, papers, AI request counts, recent registrations, recent platform activities, audit summary, and database connectivity).
- **User Management**: Paginated user directory with search, role/status filters, permitted profile editing, activate/deactivate, suspend/restore (immediately invalidates active JWT sessions), role assignment (`USER` ↔ `ADMIN`, protecting against self-demotion and last-admin removal), per-user activity inspection, and confirmed account deletion with cascade cleanup.
- **Research Content & Moderation**: Platform-level project/paper metadata monitoring and user-submitted content report triage (`reviewed`, `resolved`, `dismissed`) with explicit privacy protection (admins cannot silently browse private PDF chunks or private chat transcripts).
- **AI & System Monitoring**: Honest provider configuration indicators, real AI request latency/success/failure logs, PDF processing failure logs, API/AI/auth error logs, and transparent `not_configured` indicators for unprovisioned external services.
- **Platform Settings**: Control public user registration, maintenance mode (blocks non-admin logins with HTTP `503`), max PDF upload size (MB), global workspace announcement banner, and default AI provider preference.
- **Immutable Audit Logs**: Paginated, filterable trail recording actor, action, target, timestamp, and metadata for every administrative mutation.

---

## AI Capabilities

- **Page-Aware PDF Ingestion**: Extracts text per page, identifies canonical academic sections, chunks content with metadata (`paperId`, `projectId`, `userId`, `pageNumber`, `section`), and logs failures to `system_error_logs`.
- **Scoped Hybrid Vector RAG**: Strictly filters candidate chunks by active user, project, and (in single-paper mode) selected paper ID before scoring and grounding answers with verbatim quotes and page/section citations.
- **Multi-Provider Abstraction**: Auto-detects configured external providers (`OpenAI`, `Anthropic`, `Gemini`, `Groq`, `Ollama`) via server-side environment variables and cleanly distinguishes deterministic local reasoning (`offline-academic-reasoner-v1`) from external LLM execution.
- **Dynamic Paper-Grounded Tools**: `paper-to-code` and Socratic `human-tools` generate outputs directly from each paper's extracted analysis and chunks, honestly reporting when manuscript text or analysis is unavailable.
- **Real Telemetry**: Every AI execution logs provider, model, latency, and status to `ai_request_logs`.

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Framework & UI** | Next.js `16.3.7` (App Router), React `19.2.8`, TypeScript `5`, Tailwind CSS `v4`, Lucide Icons, `react-markdown` |
| **Authentication & Security** | `jsonwebtoken` (JWT in `HttpOnly` cookies + Bearer), `bcryptjs`, server-side RBAC (`USER` / `ADMIN`), sliding-window rate limiting |
| **Database & Persistence** | Embedded SQLite (`node-sqlite3-wasm`, WAL mode, 23 tables, migrations, indexes), PostgreSQL production DDL (`db/migrations/001_postgresql_schema.sql`, `pg` driver) |
| **PDF & AI Pipeline** | `pdf-parse`, `openai` SDK, custom multi-provider router + deterministic local academic RAG engine |
| **Testing & Quality** | Vitest `4.1.11` (18 test suites, 227 automated tests), ESLint `9`, TypeScript strict checking |
| **Hosting & CI** | Vercel (auto-deploy from `main`), GitHub Actions CI |

---

## System Architecture

```text
[ Next.js 16 App Router Frontend ]
  ├── /landing           Public academic SaaS landing page
  ├── /login, /register  Dedicated authentication pages
  ├── /                  Main Researcher Workspace (20+ research modules + User Panel)
  └── /admin             RBAC-protected Admin Console (6 governance & monitoring tabs)
           │
           ▼
[ Next.js API Route Layer (45+ Server Routes) ]
  ├── Auth & RBAC Middleware (JWT verify, account status check, requireAuth / requireAdmin)
  ├── Rate Limiter & Upload Validator (PDF validation, dynamic size limits)
  ├── Research & RAG Services (PDF parser, isolated vector retrieval, multi-LLM router)
  └── Telemetry & Audit Writers (activity_logs, ai_request_logs, system_error_logs, audit_logs)
           │
           ▼
[ Relational Persistence Layer ]
  ├── Active Runtime: SQLite WAL (node-sqlite3-wasm) with versioned schema_migrations
  └── Production Schema Ready: PostgreSQL DDL (db/migrations/001_postgresql_schema.sql)
```

---

## Project Structure

```text
research-platform/
├── .agents/                  # Persistent Antigravity rules/hooks configuration
├── .github/workflows/        # Automated CI test & build verification workflow
├── db/migrations/            # PostgreSQL production schema DDL (001_postgresql_schema.sql)
├── scripts/                  # GitHub sync, secret-check, and Vercel deployment verification scripts
├── src/
│   ├── app/
│   │   ├── landing/          # Public SaaS landing page
│   │   ├── login/            # Dedicated login page
│   │   ├── register/         # Dedicated registration page
│   │   ├── admin/            # Dedicated Admin Console route
│   │   ├── api/
│   │   │   ├── admin/        # RBAC-protected admin APIs (overview, users, content, monitoring, settings, audit-logs)
│   │   │   ├── auth/         # login, register, me, forgot-password, reset-password
│   │   │   ├── user/         # activity, collections, saved-papers, notifications
│   │   │   ├── platform/     # public platform status & announcement banner
│   │   │   └── ...           # projects, papers, documents, chat, evidence, matrix, gaps, graph, citations, etc.
│   │   └── page.tsx          # Main workspace shell
│   ├── components/
│   │   ├── admin/            # AdminPanel.tsx (6-tab governance console)
│   │   ├── auth/             # AuthModal.tsx
│   │   ├── layout/           # Collapsible Sidebar & Header with notifications bell
│   │   └── modules/          # UserPanel + 20+ research workflow modules
│   └── lib/
│       ├── ai/               # Multi-provider LLM router, provider status, RAG grounding
│       ├── auth/             # JWT session, password hashing, RBAC guards, user sanitization
│       ├── db/               # sqliteEngine.ts, index.ts (DAL), types.ts, seedData.ts
│       └── security/         # Sliding-window rate limiter
├── tests/                    # 18 Vitest suites (227 unit, integration, RAG isolation, E2E & RBAC tests)
├── AGENTS.md                 # Persistent agent engineering & sync instructions
├── .env.example              # Safe environment variable template
└── next.config.mjs           # External package & Vercel WASM tracing config
```

---

## Installation Guide

### Prerequisites

- **Node.js** `v20.x` or higher
- **npm** `v10.x` or higher

### Local Setup

```bash
# 1. Clone the repository
git clone https://github.com/shovonmahmud733-png/AI-Powered-Research-Intelligence-Web-Application.git
cd AI-Powered-Research-Intelligence-Web-Application

# 2. Install dependencies
npm install

# 3. Configure environment variables (optional for local dev; required for production)
cp .env.example .env.local

# 4. Run the full automated test suite (18 suites, 227 tests)
npm test

# 5. Start the development server
npm run dev
```

Open `http://localhost:3000` (or `http://localhost:3000/landing`).

---

## Environment Variables

Copy [.env.example](.env.example) to `.env.local` and configure values as needed. **Never commit `.env` or real secrets.**

| Variable | Required | Purpose |
| --- | --- | --- |
| `JWT_SECRET` | **Production** | 32+ char secret for signing JWT sessions & password reset tokens |
| `ADMIN_SEED_EMAIL` | Optional | Initial seeded `ADMIN` email (defaults to local dev admin) |
| `ADMIN_SEED_PASSWORD` | Optional | Initial seeded `ADMIN` password (change before production deployment) |
| `SQLITE_DB_PATH` | Optional | Custom filesystem path for embedded SQLite database |
| `DATABASE_URL` | Optional | PostgreSQL connection string for managed PostgreSQL deployments |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | Optional | Enable OpenAI external LLM generation |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | Optional | Enable Anthropic Claude external LLM generation |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | Optional | Enable Google Gemini external LLM generation |
| `GROQ_API_KEY` / `GROQ_MODEL` | Optional | Enable Groq external LLM generation |
| `OLLAMA_BASE_URL` / `OLLAMA_MODEL` | Optional | Enable local Ollama models |

---

## Database Configuration

- **Default Embedded Engine (Active)**: `src/lib/db/sqliteEngine.ts` runs pure-WASM SQLite (`node-sqlite3-wasm`) with WAL journaling, `busy_timeout`, 23 normalized tables, secondary indexes, transactional cascade deletes, and automatic versioned migrations (`schema_migrations`). On read-only serverless filesystems (such as Vercel), it automatically falls back to `os.tmpdir()/research_platform.sqlite`.
- **PostgreSQL Production Schema**: `db/migrations/001_postgresql_schema.sql` provides the complete normalized PostgreSQL schema with foreign keys and indexes for deploying against managed PostgreSQL (Neon, Supabase, RDS, Render).

---

## API Documentation

Detailed API notes are also maintained in [API.md](API.md). Core endpoint groups:

- **Authentication**: `POST /api/auth/register`, `POST /api/auth/login`, `GET/PUT/DELETE /api/auth/me`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`
- **User Panel**: `GET /api/user/activity`, `GET/POST/PUT/DELETE /api/user/collections`, `GET/POST/DELETE /api/user/saved-papers`, `GET/PATCH /api/user/notifications`
- **Admin Console (`ADMIN` only)**: `GET /api/admin/overview`, `GET /api/admin/users`, `GET/PATCH/DELETE /api/admin/users/[id]`, `GET/PATCH /api/admin/content`, `GET /api/admin/monitoring`, `GET/PATCH /api/admin/settings`, `GET /api/admin/audit-logs`
- **Platform & Moderation**: `GET /api/platform/status`, `POST /api/reports`
- **Research Modules**: `/api/projects`, `/api/papers`, `/api/documents/upload`, `/api/search`, `/api/chat/sessions`, `/api/chat/messages`, `/api/evidence`, `/api/evidence/verify`, `/api/matrix`, `/api/comparison`, `/api/contradictions`, `/api/gaps`, `/api/knowledge-graph`, `/api/experiments`, `/api/notes`, `/api/citations`, `/api/citations/detect`, `/api/systematic-review`, `/api/paper-to-code`, `/api/human-tools`

---

## Screenshots and Demo GIFs

Live interactive preview is available at https://ai-powered-research-intelligence-we.vercel.app. *(Static screenshots/GIFs can be added under `public/screenshots/` and linked here as visual walkthroughs are captured.)*

---

## Deployment Instructions

### Existing Frontend (Vercel) + Dedicated Backend (Render)

This repository supports running the **existing Vercel frontend** (`https://ai-powered-research-intelligence-we.vercel.app`) connected to a dedicated stateful **Render backend** (`render.yaml`) without creating a duplicate Vercel project or changing the production domain:

1. **Deploy the Backend on Render (First)**:
   - Connect `https://github.com/shovonmahmud733-png/AI-Powered-Research-Intelligence-Web-Application` (`main` branch) to Render using the included [render.yaml](render.yaml) Blueprint (or a Node Web Service).
   - **Build Command:** `npm ci && npm run build`
   - **Start Command:** `npm run start:render` (binds `0.0.0.0` on Render's `$PORT`)
   - **Health Check Endpoint:** `GET /health` (and `GET /api/health`) — verifies SQLite/DB connectivity, persistent upload storage, and service uptime.
   - **Persistent Storage:** Mount a persistent disk at `/var/data` with `SQLITE_DB_PATH=/var/data/research_platform.sqlite` and `UPLOADS_DIR=/var/data/uploads` so database records and uploaded research PDFs survive redeployments (or provision Render PostgreSQL with `db/migrations/001_postgresql_schema.sql`).
   - **CORS:** `src/proxy.ts` allows `https://ai-powered-research-intelligence-we.vercel.app` (and any origins listed in `CORS_ALLOWED_ORIGINS`) with credentials enabled.
2. **Connect the Existing Vercel Frontend to Render (Second)**:
   - In your **existing Vercel project** (`https://ai-powered-research-intelligence-we.vercel.app`) → **Settings → Environment Variables**, add:
     - `BACKEND_API_ORIGIN=https://<your-actual-render-service>.onrender.com`
   - Redeploy the existing Vercel project. `next.config.mjs` automatically proxies `/api/:path*` and `/health` (`beforeFiles` rewrite) from Vercel to Render, keeping `HttpOnly` session cookies same-origin and preserving every frontend route and feature without modifying client code.
3. **Verify Live Integration**:
   - Check `https://<your-actual-render-service>.onrender.com/health` (`status: "ok"`, `host: "render"`).
   - Check `https://ai-powered-research-intelligence-we.vercel.app/api/platform/status` (`backendHost: "render"`).
   - Run `npm run verify:deploy` after pushes to `main`.

---

## Future Improvements

- Wire an async PostgreSQL runtime adapter (`pg` Pool) alongside the existing `001_postgresql_schema.sql` schema for durable multi-instance serverless persistence beyond ephemeral `/tmp` storage.
- Integrate transactional SMTP email delivery (e.g., Resend or Postmark) for automated email verification and password reset emails.
- Add a background job worker (e.g., Redis/BullMQ or Inngest) for asynchronous batch PDF ingestion and large-corpus embedding jobs.
- Complete repository-wide ESLint `@typescript-eslint/no-explicit-any` cleanup in legacy modules and tests.

---

## License

MIT License. Built for the academic and scientific research community.
