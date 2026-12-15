# Akyodex - Next.js 16 + Cloudflare Pages

**VRChat Avatar & World Encyclopedia**

## 📋 Table of Contents

1. [Quick Start](#quick-start)
2. [Project Overview](#project-overview)
3. [Glossary](#glossary)
4. [Architecture](#architecture)
5. [Tech Stack](#tech-stack)
6. [Project Structure](#project-structure)
7. [Development Setup](#development-setup)
8. [Deployment Guide](#deployment-guide)
9. [Deployment Verification](#deployment-verification)
10. [Environment Variables](#environment-variables)
11. [Features](#features)
12. [API Endpoints](#api-endpoints)
13. [Security](#security)
14. [Troubleshooting](#troubleshooting)
15. [Migration History](#migration-history)
16. [Contributing](#contributing)

---

## ⚡ Quick Start

**Get Akyodex running locally in 5 minutes!**

### Prerequisites Check
```bash
# Check Node.js version (need 20.x or later)
node --version

# Check npm version (need 10.x or later)
npm --version
```

### Step 1: Clone and Install (2 minutes)
```bash
# Clone repository
git clone https://github.com/rad-vrc/Akyodex.git
cd Akyodex

# Install dependencies
npm install
```

### Step 2: Set Up Environment (1 minute)

The example below uses Bash heredoc syntax. On PowerShell, create `.env.local` manually and paste the same key/value pairs.

```bash
# Create .env.local file with default credentials
cat > .env.local << 'EOF'
# Admin Authentication (simple access codes)
# Owner password (full access): RadAkyo
# Admin password (limited access): Akyo
ADMIN_PASSWORD_OWNER=RadAkyo
ADMIN_PASSWORD_ADMIN=Akyo

# Session Secret (Development only)
SESSION_SECRET=629de6ec4bc16b1b31a6b0be24a63a9ab32869c3e7138407cafece0a5226c39d8439bd4ac8c21b028d7eb9be948cf37a23288ce4b8eebe3aa6fefb255b9c4cbf

# R2 Base URL (for image fetching)
NEXT_PUBLIC_R2_BASE=https://images.akyodex.com

# App Origin (for CSRF protection)
NEXT_PUBLIC_APP_URL=http://localhost:3000
EOF
```

### Step 3: Run Development Server (30 seconds)
```bash
# Start dev server
npm run dev
```

### Step 4: Open in Browser
```
✅ Gallery:     http://localhost:3000/zukan
✅ Admin Panel: http://localhost:3000/admin
```

**Default Admin Credentials:**
- Owner Password: `RadAkyo` (full access)
- Admin Password: `Akyo` (limited access)

---

## 📖 Project Overview

**Akyodex** は、VRChatのオリジナルアバター「Akyo」シリーズと関連ワールドを網羅したオンライン図鑑です。

### Key Features
- 🎨 **アバター＋ワールドデータベース** - 4桁ID管理システム（日本語/英語/韓国語 CSV + JSON データ、avatar/world 二種別）
- 🔐 **Admin Panel** - HMAC署名セッション認証、画像クロッピング、VRChat連携
- 📱 **PWA対応** - 6種類のキャッシング戦略
- 🌍 **多言語対応** - 日本語/英語/韓国語（自動検出 + 手動切替）
- ⚡ **Edge Runtime** - Cloudflare Pages + R2 + KV
- 🤖 **Difyチャットボット** - AI搭載のアバター検索アシスタント
- 📊 **多段データロード** - KV → JSON → CSV 自動フォールバック
- 🔍 **Sentry 監視** - エラー追跡 + パフォーマンスモニタリング

### Project Status
- ✅ **Next.js 16.1.6 + Cloudflare Pages** (OpenNext adapter)
- ✅ **Avatar + World Support** (Dual entry types with separate display IDs)
- ✅ **Security Hardening** (Timing attack, XSS prevention, Input validation)
- ✅ **PWA Implementation** (Service Worker with 6 caching strategies)
- ✅ **VRChat Image Fallback** (3-tier fallback: R2 → VRChat page/API → Placeholder)
- ✅ **Sentry Observability** (Error tracking + performance monitoring)
- ✅ **Dify AI Chatbot Integration** (Natural language avatar search)
- ✅ **Dual Admin System** (Owner/Admin role separation)
- ✅ **On-demand ISR** (Revalidation API + KV Edge Cache)

---

## 📖 Glossary

**Key terms used in this documentation:**

### General Terms
- **SSG (Static Site Generation)**: Pre-rendering pages at build time for faster performance
- **ISR (Incremental Static Regeneration)**: Updating static pages periodically without rebuilding the entire site
- **PWA (Progressive Web App)**: Web application with native app-like features (offline support, installable)
- **Edge Runtime**: Code execution at CDN edge locations (closer to users) for lower latency
- **HMAC (Hash-based Message Authentication Code)**: Cryptographic signature for verifying data integrity and authenticity

### Cloudflare Services
- **Cloudflare Pages**: Static site hosting with automatic deployment from Git
- **R2 Bucket**: Object storage (like AWS S3) for files (CSV, images)
- **KV (Key-Value) Store**: Fast distributed database for simple key-value pairs (used for sessions and data cache)

### VRChat Terms
- **Avatar**: 3D character model used in VRChat
- **Akyo (あきょ)**: Japanese VRChat avatar series created by the community
- **VRChat ID**: Unique identifier for avatars (format: `avtr_xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`)

### Technical Terms
- **XSS (Cross-Site Scripting)**: Security vulnerability where attackers inject malicious scripts
- **CSRF (Cross-Site Request Forgery)**: Attack forcing users to execute unwanted actions
- **ReDoS (Regular Expression Denial of Service)**: Attack exploiting inefficient regex patterns
- **Timing Attack**: Exploiting time differences in operations to extract sensitive information
- **HTTP-only Cookie**: Cookie inaccessible to JavaScript (prevents XSS attacks)
- **SameSite Cookie**: Cookie security attribute preventing CSRF attacks

---

## 🏗️ Architecture

### Deployment Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Cloudflare Pages                         │
│  ┌───────────────────────────────────────────────────────┐  │
│  │          Next.js 16 App (OpenNext Adapter)            │  │
│  │  ┌─────────────┐  ┌──────────────┐  ┌─────────────┐  │  │
│  │  │   SSG Pages │  │ API Routes   │  │ Middleware  │  │  │
│  │  │   (Static)  │  │ (Edge/Node)  │  │  (i18n+CSP) │  │  │
│  │  └─────────────┘  └──────────────┘  └─────────────┘  │  │
│  └───────────────────────────────────────────────────────┘  │
│           │                │                │                │
│           ├────────────────┼────────────────┤                │
│           ▼                ▼                ▼                │
│  ┌────────────┐  ┌─────────────┐  ┌──────────────┐         │
│  │  R2 Bucket │  │  KV Store   │  │   GitHub     │         │
│  │  (Images + │  │  (Session + │  │   (CSV Sync) │         │
│  │   CSV/JSON)│  │   Data Cache)│  └──────────────┘         │
│  └────────────┘  └─────────────┘                            │
└─────────────────────────────────────────────────────────────┘

Data Source Priority: KV (~5ms) → JSON (~20ms) → CSV (~200ms)
```

---

## 🛠️ Tech Stack

### Frontend
- **Framework**: Next.js 16.1.6 (App Router)
- **React**: 19.2.4 (Server/Client Components)
- **Styling**: Tailwind CSS 4 (PostCSS plugin)
- **Fonts**: Google Fonts (M PLUS Rounded 1c, Kosugi Maru, Noto Sans JP)
- **PWA**: Custom Service Worker with 6 caching strategies

### Backend
- **Runtime**: Cloudflare Pages (Edge + Node.js Runtime)
- **Adapter**: @opennextjs/cloudflare ^1.16.5
- **Authentication**: HMAC-signed sessions (Web Crypto API)
- **Session Storage**: Cloudflare KV
- **File Storage**: Cloudflare R2
- **CSV Processing**: csv-parse / csv-stringify
- **Data Sync**: GitHub API (CSV commit on CRUD operations)

### Observability
- **Error Tracking**: Sentry (@sentry/nextjs ^10.39.0) — runtime errors + performance monitoring
- **Instrumentation**: Server-side (`instrumentation.ts`) + client-side (`instrumentation-client.ts`)

### Security
- **HTML Sanitization**: sanitize-html ^2.17.0
- **Timing Attack Prevention**: Node.js `crypto.timingSafeEqual`
- **Input Validation**: Length-limited regex patterns
- **XSS Prevention**: HTML entity decoding + tag stripping
- **CSRF Protection**: Origin/Referer header validation
- **CSP**: Nonce-based Content Security Policy via middleware

### DevOps
- **Package Manager**: npm 10.x
- **Node Version**: 20.x
- **TypeScript**: 5.9.3 (Strict mode)
- **Linting**: ESLint 9 with Next.js config
- **Testing**: Playwright (E2E), node:test + assert (unit tests)
- **Dead Code Analysis**: Knip
- **Git Workflow**: Feature branches → PR → main
- **CI/CD**: Cloudflare Pages automatic deployment

---

## 📁 Project Structure

```
Akyodex/
├── README.md                        # This file
├── package.json                     # Dependencies and scripts
├── next.config.ts                   # Next.js + Cloudflare config
├── open-next.config.ts              # OpenNext Cloudflare adapter config
├── wrangler.toml                    # Cloudflare Pages / R2 / KV bindings
├── tsconfig.json                    # TypeScript config
├── eslint.config.mjs                # ESLint flat config
├── knip.json                        # Dead code analysis config
├── postcss.config.mjs               # PostCSS config (Tailwind CSS 4)
├── playwright.config.ts             # E2E test config
│
├── public/
│   ├── sw.js                        # Service Worker (6 caching strategies)
│   └── images/                      # PWA icons, logos, placeholder
│
├── src/
│   ├── app/                         # Next.js App Router
│   │   ├── layout.tsx               # Root layout (fonts, Dify chatbot, Sentry)
│   │   ├── page.tsx                 # Landing page (redirects to /zukan)
│   │   ├── globals.css              # Global styles (Tailwind CSS 4)
│   │   ├── manifest.ts              # PWA manifest (dynamic)
│   │   ├── sitemap.ts               # Dynamic sitemap
│   │   ├── robots.ts                # robots.txt
│   │   ├── not-found.tsx            # 404 page
│   │   ├── error.tsx                # Error boundary
│   │   ├── global-error.tsx         # Global error boundary
│   │   ├── offline/                 # PWA offline page
│   │   ├── admin/                   # Admin panel
│   │   │   ├── page.tsx             # Admin server component
│   │   │   └── admin-client.tsx     # Admin client logic
│   │   ├── zukan/                   # Entry gallery
│   │   │   ├── page.tsx             # Gallery page (SSG + ISR)
│   │   │   ├── loading.tsx          # Loading skeleton
│   │   │   └── zukan-client.tsx     # Gallery client component
│   │   └── api/                     # API Routes
│   │       ├── admin/               # Auth APIs
│   │       │   ├── login/           # POST - Login
│   │       │   ├── logout/          # POST - Logout
│   │       │   ├── verify-session/  # GET - Session verification
│   │       │   └── next-id/         # GET - Next available ID
│   │       ├── akyo-data/           # GET - Data retrieval API (Node.js runtime)
│   │       ├── upload-akyo/         # POST - Entry registration
│   │       ├── update-akyo/         # POST - Entry update
│   │       ├── delete-akyo/         # POST - Entry deletion
│   │       ├── categories/          # GET/POST - Category tree, create/rename/merge/delete (one commit)
│   │       ├── check-duplicate/     # POST - Duplicate check
│   │       ├── avatar-image/        # GET - Image proxy (R2 → VRChat page/API → Placeholder)
│   │       ├── vrc-avatar-info/     # GET - VRChat avatar info fetch
│   │       ├── vrc-avatar-image/    # GET - VRChat avatar image fetch
│   │       ├── vrc-world-info/      # GET - VRChat world info fetch (Node.js runtime)
│   │       ├── vrc-world-image/     # GET - VRChat world image fetch (Node.js runtime)
│   │       ├── csv/                 # GET - CSV data endpoint
│   │       ├── download-reference/  # GET - Reference image download (R2)
│   │       ├── revalidate/          # POST - On-demand ISR revalidation
│   │       ├── kv-migrate/          # POST - KV data migration
│   │       └── manifest/            # GET - Dynamic manifest
│   │
│   ├── components/                  # React Components
│   │   ├── akyo-card.tsx            # Entry card (grid view)
│   │   ├── akyo-list.tsx            # Entry list (list view)
│   │   ├── akyo-detail-modal.tsx    # Detail modal
│   │   ├── filter-panel.tsx         # Category/author filter
│   │   ├── search-bar.tsx           # Search input
│   │   ├── language-toggle.tsx      # Language switcher
│   │   ├── loading-spinner.tsx      # Loading indicator
│   │   ├── mini-akyo-bg.tsx         # Animated background
│   │   ├── icons.tsx                # SVG icon components
│   │   ├── dify-chatbot.tsx         # Dify chatbot loader/state handler
│   │   ├── structured-data.tsx      # JSON-LD structured data
│   │   ├── web-vitals.tsx           # Web Vitals reporting
│   │   ├── service-worker-register.tsx  # SW registration
│   │   └── admin/                   # Admin components
│   │       ├── admin-header.tsx
│   │       ├── admin-login.tsx
│   │       ├── admin-tabs.tsx
│   │       ├── attribute-modal.tsx  # Category management
│   │       ├── edit-modal.tsx       # Edit modal
│   │       └── tabs/
│   │           ├── add-tab.tsx      # Add entry tab
│   │           ├── edit-tab.tsx     # Edit entry tab
│   │           └── tools-tab.tsx    # Tools tab
│   │
│   ├── hooks/                       # Custom React Hooks
│   │   ├── use-akyo-data.ts         # Data loading + language refetch
│   │   └── use-language.ts          # Language detection + cookie
│   │
│   ├── lib/                         # Utility Libraries
│   │   ├── akyo-data.ts             # Unified data module (KV → JSON → CSV)
│   │   ├── akyo-data-json.ts        # JSON data source
│   │   ├── akyo-data-kv.ts          # KV data source
│   │   ├── akyo-data-server.ts      # Server-side CSV data loading
│   │   ├── akyo-data-helpers.ts     # Shared helpers (extractCategories, etc.)
│   │   ├── akyo-crud-helpers.ts     # CRUD operation helpers
│   │   ├── akyo-entry.ts            # Entry normalization (hydrateAkyoDataset)
│   │   ├── api-helpers.ts           # API helpers (jsonError, getApiErrorResponse, CSRF, session)
│   │   ├── csv-utils.ts             # CSV parsing/stringify + GitHub sync
│   │   ├── github-utils.ts          # GitHub API operations
│   │   ├── r2-utils.ts              # R2 storage operations
│   │   ├── html-utils.ts            # HTML sanitization
│   │   ├── i18n.ts                  # i18n utilities
│   │   ├── next-id-state.ts         # Next ID allocation state
│   │   ├── session.ts               # HMAC session management
│   │   ├── sentry-browser.ts        # Sentry browser configuration
│   │   ├── vrchat-utils.ts          # VRChat avatar/world utilities
│   │   ├── vrchat-world-image.ts    # VRChat world image fetch
│   │   ├── vrchat-world-info.ts     # VRChat world info fetch
│   │   ├── world-registration.ts    # World entry registration helpers
│   │   ├── blur-data-url.ts         # Blur placeholder generation
│   │   └── cloudflare-image-loader.ts # Cloudflare Images loader
│   │
│   ├── types/
│   │   ├── akyo.ts                  # Core types (AkyoData, AkyoEntryType, etc.)
│   │   ├── kv.ts                    # KV binding types
│   │   ├── env.d.ts                 # Environment variable types
│   │   ├── cloudflare-workers.d.ts  # Cloudflare Workers type declarations
│   │   ├── css.d.ts                 # CSS module types
│   │   └── sanitize-html.d.ts       # sanitize-html type augmentation
│   │
│   └── middleware.ts                # Edge middleware (i18n + CSP + nonce)
│
├── instrumentation.ts               # Sentry server-side initialization
├── instrumentation-client.ts        # Sentry client-side initialization
│
├── scripts/                         # Utility scripts (ESLint excluded)
│   ├── csv-to-json.ts               # CSV → JSON conversion
│   ├── fix-categories.js            # Japanese category fixes
│   ├── fix-categories-en.js         # English category fixes
│   ├── category-definitions-ja.js   # Japanese category keywords
│   ├── category-definitions-en.js   # English category keywords
│   ├── category-translations.js     # Loads data/category-translations.json (JA → EN/KO)
│   ├── generate-ko-data.js          # Generate KO data from JA source
│   ├── nickname-map-ko.js           # KO nickname translation map
│   ├── update-categories-v3.js      # Japanese category updater
│   ├── update-categories-en-v3.js   # English category updater
│   ├── update-categories-common.js  # Shared category logic
│   ├── sync-akyo-data-en-from-ja.js # Sync EN data from JA
│   ├── convert-akyo-data.js         # Data conversion utility
│   ├── generate-vectorize-payload.js # Vectorize payload generator
│   ├── prepare-cloudflare-pages.js  # Cloudflare Pages build prep
│   └── test-csv-quality.js          # CSV data quality tests
│
└── data/
    ├── akyo-data-ja.csv             # Japanese avatar data
    ├── akyo-data-en.csv             # English avatar data
    ├── akyo-data-ko.csv             # Korean avatar data
    ├── akyo-data-ja.json            # Japanese data (JSON cache)
    ├── akyo-data-en.json            # English data (JSON cache)
    └── akyo-data-ko.json            # Korean data (JSON cache)
```

---

## 🚀 Development Setup

### Prerequisites

- **Node.js**: 20.x or later
- **npm**: 10.x or later
- **Git**: Latest version
- **Cloudflare Account**: For deployment

### Installation

The example below uses Bash heredoc syntax. On PowerShell, create `.env.local` manually and paste the same key/value pairs.

```bash
# Clone repository
git clone https://github.com/rad-vrc/Akyodex.git
cd Akyodex

# Install dependencies
npm install

# Create .env.local file for local development
cat > .env.local << 'EOF'
# Admin Authentication (simple access codes)
# Owner password (full access): RadAkyo
# Admin password (limited access): Akyo
ADMIN_PASSWORD_OWNER=RadAkyo
ADMIN_PASSWORD_ADMIN=Akyo

# Session Secret (Development only)
SESSION_SECRET=629de6ec4bc16b1b31a6b0be24a63a9ab32869c3e7138407cafece0a5226c39d8439bd4ac8c21b028d7eb9be948cf37a23288ce4b8eebe3aa6fefb255b9c4cbf

# R2 Base URL (for image fetching)
NEXT_PUBLIC_R2_BASE=https://images.akyodex.com

# App Origin (for CSRF protection)
NEXT_PUBLIC_APP_URL=http://localhost:3000
EOF

# Run development server
npm run dev
```

### Admin Password Setup

**Simple Access Codes** (same for development and production):
- **Owner Password**: `RadAkyo` (full access - can delete avatars)
- **Admin Password**: `Akyo` (limited access - can add/edit only)

These are simple, easy-to-share access codes for community contributors.

### Available Scripts

```bash
# Development
npm run dev              # Start dev server with Turbopack (localhost:3000)
npm run build            # Build for Cloudflare Pages (OpenNext + prepare script)
npm run next:build       # Next.js build only
npm run start            # Start production server (local)

# Quality
npm run lint             # Run ESLint
npm run knip             # Dead code analysis

# Testing
npm run test             # Run Playwright E2E tests
npm run test:playwright  # Run Playwright tests (alias)
npm run test:ui          # Run Playwright with UI mode
npm run test:headed      # Run Playwright with headed browser
npm run test:csv         # CSV data quality checks

# Data
npm run data:convert     # Convert CSV to JSON (npx tsx scripts/csv-to-json.ts)
```

---

## 🚀 Deployment Guide

### Current Deployment Model

- Production runs on `akyodex-workers-production`; `push` to `main` uploads a tagged candidate without changing traffic.
- Application changes still require the manual `activate` action in `.github/workflows/deploy-cloudflare-workers-production.yml`. Regenerated font subsets can use the guarded `activate-fonts` action automatically; see below.
- Production rollback uses Wrangler to restore the previous Worker deployment. The Worker route remains attached and Pages is not a production rollback target.
- `npm run build` and `.github/workflows/deploy-cloudflare-pages-preview.yml` are retained only for isolated PR previews in the `akyodex-pr-preview` Pages project.

### 1. Create Cloudflare Pages Preview Project

Via Cloudflare Dashboard:
1. Go to Cloudflare Dashboard → Pages
2. Create a new project
3. Use the isolated `akyodex-pr-preview` project; do not attach `akyodex.com`

### 2. Build Configuration

```yaml
Framework preset: None
Build command: npm ci && npm run build
Build output directory: .open-next
Root directory: /
```

### 3. Required Cloudflare Bindings

Bindings are defined in `wrangler.toml` and configured in **Settings** → **Functions**:

| Binding | Type | Purpose | Notes |
| ------- | ---- | ------- | ----- |
| `AKYO_BUCKET` | R2 Bucket | Avatar images and `data/*.json` / CSV files | Usually points to `akyo-images` |
| `NEXT_INC_CACHE_R2_BUCKET` | R2 Bucket | OpenNext incremental cache | Keys are namespaced under `incremental-cache/...` |
| `AKYO_KV` | KV Namespace | Admin sessions + app data cache | App cache keys use `akyo-data:<locale>` |
| `NEXT_TAG_CACHE_KV` | KV Namespace | OpenNext tag revalidation cache | Tag keys use `<NEXT_BUILD_ID>/<tag>` |

`AKYO_BUCKET` と `NEXT_INC_CACHE_R2_BUCKET` は同じ bucket を共有できます。`AKYO_KV` と `NEXT_TAG_CACHE_KV` も同じ namespace を共有できますが、キー体系が重ならないことを確認してください。

### 4. Runtime Secrets and Variables (Cloudflare Pages)

Go to **Settings** → **Environment variables** and add:

| Variable | Required | Purpose |
| -------- | -------- | ------- |
| `ADMIN_PASSWORD_OWNER` | Yes | Owner role login code (`src/app/api/admin/login/route.ts`) |
| `ADMIN_PASSWORD_ADMIN` | Yes | Admin role login code (`src/app/api/admin/login/route.ts`) |
| `SESSION_SECRET` | Yes | HMAC session signing key (`src/lib/session.ts`) |
| `NEXT_PUBLIC_APP_URL` | Yes | CSRF allowlist origin (`src/lib/api-helpers.ts`) |
| `NEXT_PUBLIC_R2_BASE` | Yes | Public base URL for R2-hosted images/data |
| `GITHUB_TOKEN` | Yes | CSV sync and admin-side GitHub writes |
| `GITHUB_REPO_OWNER` | Yes | GitHub repo owner for CSV sync |
| `GITHUB_REPO_NAME` | Yes | GitHub repo name for CSV sync |
| `GITHUB_BRANCH` | Yes | Target branch for CSV sync |
| `GITHUB_CSV_PATH_JA` | Yes | JA CSV path in repo |
| `REVALIDATE_SECRET` | Recommended | Protects `/api/revalidate` |
| `NEXT_PUBLIC_DIFY_CHATBOT_TOKEN` | Optional | Enables Dify/Udify chatbot widget |
| `ADMIN_LOGIN_RATE_LIMIT` | Optional | Emergency switch: set to `off` to disable the admin login rate limit (`src/lib/admin-login-rate-limit.ts`) |

**Admin login rate limiting.** `POST /api/admin/login` is throttled per client IP with a Workers Rate Limiting binding (`ADMIN_LOGIN_IP_LIMITER`, nominal 10 attempts per 60 seconds, keyed by `CF-Connecting-IP`). A second binding (`ADMIN_LOGIN_GLOBAL_LIMITER`, nominal 60 per 60 seconds across all clients) is monitor-only: exceeding it is logged but never blocks, so a distributed attack cannot lock legitimate admins out. The nominal values are configuration targets, not guarantees: Cloudflare enforces them per location and eventually consistently, and staging measurements showed roughly 3-4x the nominal count getting through before 429s start. A blocked IP is accepted again within 60 seconds after its own attempts stop. The check fails open: when a binding is missing (local dev, Pages preview) or throws, the request is allowed; on Workers deployments (`CLOUDFLARE_DEPLOY_TARGET=workers`) a warning is logged so a configuration regression is visible. Emergency switch: create a Worker version with the secret `ADMIN_LOGIN_RATE_LIMIT=off` (production: `npx wrangler versions secret put ADMIN_LOGIN_RATE_LIMIT --config wrangler.workers.production.jsonc`, then activate that version; staging: `npx wrangler secret put ADMIN_LOGIN_RATE_LIMIT --config wrangler.workers.jsonc`) and delete the secret again once the limiter is healthy.

### 5. GitHub Actions Secrets and Variables

These are for GitHub-hosted workflows, not for the runtime app itself:

| Name | Required | Used by | Notes |
| ---- | -------- | ------- | ----- |
| `CLOUDFLARE_API_TOKEN` | Yes | Deploy + Preview Gate | Must be able to deploy Pages and inspect deployments |
| `CLOUDFLARE_ACCOUNT_ID` | Yes | Deploy + Preview Gate | Cloudflare account identifier |
| `CLOUDFLARE_PAGES_PROJECT` | Recommended | Deploy + Preview Gate | Primary Pages project candidate; Preview Gate falls back to `akyodex` |
| `NEXT_PUBLIC_SITE_URL` | Optional | Build workflows | Build-time public URL fallback |
| `NEXT_PUBLIC_R2_BASE` | Optional | Build workflows | Build-time R2 URL fallback |
| `R2_ACCESS_KEY_ID` | Optional | `sync-json-data.yml` | Required when JSON sync uploads to R2 |
| `R2_SECRET_ACCESS_KEY` | Optional | `sync-json-data.yml` | Required when JSON sync uploads to R2 |
| `DEFAULT_ADMIN_PASSWORD_HASH` | Optional / legacy | Build workflows only | Legacy fallback still exported by workflow YAML |
| `DEFAULT_OWNER_PASSWORD_HASH` | Optional / legacy | Build workflows only | Legacy fallback still exported by workflow YAML |
| `DEFAULT_JWT_SECRET` | Optional / legacy | Build workflows only | Legacy fallback still exported by workflow YAML |

The current runtime code reads `ADMIN_PASSWORD_OWNER`, `ADMIN_PASSWORD_ADMIN`, and `SESSION_SECRET`. The `*_HASH` / `DEFAULT_JWT_SECRET` values above are workflow-side compatibility defaults and are not read by `src/app/api/admin/login/route.ts` or `src/lib/session.ts`.

### 6. Deployment Paths

- **Production candidate**: push or merge to `main` → `deploy-cloudflare-workers-production.yml` uploads a zero-traffic Worker version
- **Production activation**: Actions → `Deploy Cloudflare Workers Production` → `activate`
- **Catalog activation**: verified CSV sync → guarded `activate-fonts` for a changed WOFF2 or `activate-catalog` for stale fallback snapshots
- **Production rollback**: the same workflow → `rollback-worker`; optionally specify a Worker `version-id`, and the production route stays on Workers
- **PR preview**: `deploy-cloudflare-pages-preview.yml` deploys an isolated, read-only Pages preview
- **Reference image generator**: [read-only audit, serialization constraints, and staged rollout](docs/reference-image-generation.md)

PagesはPRの画面確認専用です。本番のsource of truth、activation、rollbackはすべてWorkers workflowです。
Worker rollback cannot cross a Durable Object class lifecycle change; Durable Object migrationを跨ぐ復帰は専用のmigration手順として扱います。

### Guarded Automatic Activation (fonts and category colors)

検索用の読み辞書（`src/lib/catalog-readings.json`）はカタログ変換後に `npm run catalog:readings` で生成します。生成に失敗した場合は警告を出して前回の辞書に戻し、データ同期を続けます。新しい語の読みが反映されないときは原因を修正し、`Sync JSON Data from CSV` を再実行してください。辞書だけの差分では自動反映が始まらないため、すぐ反映する場合は手動 activate が必要です。

固有の読みや通称は管理画面の「検索用別名」に任意で追加できます。カンマ・読点区切りで合計256文字以内です。例：`あしながきつね, さきょん, sAKYOn`。別名はその項目だけに前方一致し、表示名や共有の読み辞書は変えません。`〜Akyo` で終わるアバターは別名に `Akyo` を書かなくても `別名Akyo` / `別名あきょう` で検索できます。空欄に戻すと手入力分だけが消えます。初回保存時に CSV に `SearchAliases` 列を追加し、日英韓の公開カタログに同じ内容を配信します。非公開メモには使わないでください。

漢字の別名には読みを自動で付けないため、必要な読みも別名として入力します。別名の運用は対応版の Worker を activate してから開始してください。別名列を追加した後に未対応版へロールバックした場合は、行の編集で別名が消えるため、対応版に戻すまで書き込みを止めてください。

管理画面での編集は KV/R2 に反映されますが、障害時に使う静的カタログ、フォント、カテゴリ色は Worker のビルドに含まれます。以下の経路で自動反映します。

- **`activate-fonts`** — 同期で WOFF2 が変わった場合に、R2 と公開 API の確認後に要求します。
- **`activate-catalog`** — フォントが変わらなくても、公開中の静的カタログが同期結果と異なり、少なくとも 1 言語の JSON に差分があれば要求します。同期から渡したコミット、候補、公開直前の main が一致しない場合は切り替えません。
- **`activate-colors`** — `Activate category colors` が、`src/lib/category-colors.json` だけが動いた push を拾って要求します。管理画面の「色を変える」は CSV も対訳も動かさず文字も増やさないため、カタログの自動反映にもフォントの自動追従にも乗らないからです。この経路が無いと、色を変えても反映されないまま残り、次のフォント自動追従もそこで止まります。

同期は R2 の 3 ファイルの SHA-256 を照合してから KV を更新し、公開 API を生成済みカタログと全文比較します。伝播待ち後も不一致なら一度だけ再更新し、解消しなければ失敗します。公開後は 3 言語の静的ファイルも照合し、不一致が続く場合はロールバックします。復旧時は main で `Sync JSON Data from CSV` を再実行してください。新たなコミットがなくても古い静的ファイルを検出できます。コード変更等で自動反映が止まった場合は Actions の警告と差分を確認し、通常の手動 activate を行います。

どの経路も `scripts/guarded-release.js` が **稼働中の本番 Worker** のコミットと候補を比較します。自動 activate には次のすべてが必要です。

- Production is healthy and reports a full Git commit ID and Worker version UUID; its commit is an ancestor of the candidate.
- 対象ファイル（WOFF2、カテゴリ色、またはカタログ JSON）が実際に変わっていること。
- Every changed path is an existing file in the allowlist: that WOFF2, `src/fonts/subset-manifest.json`, `src/lib/category-canonical.json`, `src/lib/catalog-readings.json`, `src/lib/category-colors.json`, `data/category-translations.json`, or `data/akyo-data-{ja,en,ko}.{csv,json}`. Added/deleted files and all other paths are rejected. 対訳表は実行時に GitHub から読むだけでバンドルに入らないため、色の対応表は書けるのが管理画面だけで内容が色コードに限られる（`category-operations.ts` が最上位カテゴリと登録済みの色しか通さない）ため、それぞれ許可しています。
- Font inventory verification and the production Workers build succeed. The built font must exactly match the generated WOFF2. **フォント固有の 3 つの検証（収録状況・ビルド内 WOFF2 のバイト一致・本番の配信と CSS 参照）を回すかどうかは action 名ではなく、ゲートが検出した実差分で決まります。** `activate-colors` のゲートは WOFF2 が一緒に動いていても通すので、action 名で分岐すると未反映のフォント更新がある状態で色を変えたときに、従来必須だった検証なしでそのフォントまで公開されてしまいます（フォント起因の失敗を検出できないため巻き戻しも働きません）。
- Production still has the same commit **and version** immediately before deployment.

色替えがコード変更と同じ push に乗っていた場合、`Activate category colors` は失敗せずに理由を warning と job summary に残して終わります。その変更を activate するのはそのマージを見た人の判断だからです。

本番ワークフローの concurrency は `queue: max`（`cancel-in-progress: false`）です。GitHub の既定は「同じグループの **pending** をキャンセルして新しいものが置き換わる」で、`cancel-in-progress: false` が守るのは実行中のものだけです。これがないと、待機中の activate 要求を後から来た候補アップロードが取り消してしまい、`Activate category colors` は dispatch 成功のまま本番は旧色のまま残ります（再要求する経路がありません）。`queue: max` は本番操作の直列化を保ったまま、最大 100 件を FIFO で待たせます。

Pending application code, dependencies, scripts, configuration, or workflow changes stop the automatic action with an explicit error; they are never silently activated together with a font. Review those changes and use normal manual activation first. The existing locale-ID regression test remains unchanged; automatic font activation does not translate or repair missing EN/KO records.

The action retains production runtime checks, downloads the deployed font to verify byte-for-byte equality, and checks that the live page's stylesheets reference it. A failed post-deploy check restores the recorded previous Worker version. It never attaches, removes, or changes the production route, and never switches to Pages. Open browser tabs pick up the new hashed font after a page reload; they are not forcibly reloaded.

**Initial rollout:** after reviewing and merging this workflow change, activate it once through the normal manual path. Until that baseline is live, the workflow/script changes themselves correctly block `activate-fonts`. Subsequent qualifying catalog/font updates no longer need manual activation. A blocked or interrupted run can be retried with `activate-fonts` on `main`; the same guards apply.

---

## ✅ Deployment Verification

### Fast Checks After `main` Deploy

| Check | Where | Expected Result |
| ----- | ----- | --------------- |
| Deploy summary | GitHub Actions `Deploy to Cloudflare Pages` | `Deploy Step: success` and `Health Check: healthy` |
| Deployment URL | Workflow output / Step Summary | URL is present and responds with `200`, `301`, or `302` within the health-check retry window |
| Core routes | `/`, `/zukan`, `/admin` | Landing redirect works, gallery loads, admin login page renders |
| Static/PWA assets | `/manifest.webmanifest`, `/sw.js` | Assets return successfully |
| Cloudflare bindings | Pages dashboard or `wrangler.toml` | All four bindings (`AKYO_BUCKET`, `NEXT_INC_CACHE_R2_BUCKET`, `AKYO_KV`, `NEXT_TAG_CACHE_KV`) are present |
| Admin flow | `/admin` | Login succeeds and session cookie is set |
| Data plane | `https://images.akyodex.com/data/*.json` | Latest JSON is reachable after data sync |

### PR Preview Gate Checks

1. Open a non-draft PR against `main` or `develop`.
2. Confirm `Cloudflare Pages Preview Gate / Verify Cloudflare Pages Preview` succeeds.
3. If Cloudflare's deployment API does not return commit metadata, confirm the fallback GitHub check run named `Cloudflare Pages` completed successfully.
4. If the gate times out, check `CLOUDFLARE_PAGES_PROJECT`, the Cloudflare preview deployment logs, and the GitHub Actions run logs together.

### Known Limitations

- **Fork PRs**: Cloudflare secrets are unavailable by design, so Preview Gate is skipped for forked PRs.
- **Project resolution**: Preview Gate checks `vars.CLOUDFLARE_PAGES_PROJECT` first and then falls back to `akyodex`.
- **Missing deploy URL**: If deploy succeeds but the action does not return a URL, the workflow records `missing_url` and skips HTTP verification. Use the Pages dashboard URL in that case.
- **Manual `staging` runs**: the workflow input only changes the GitHub Actions environment label. If you want true staging isolation, you must also provision separate Pages project / bindings / secrets.

---

## 🔑 Environment Variables

### Required Variables

#### Local Development (`.env.local`)

| Variable | Description | Example |
|----------|-------------|---------|
| `ADMIN_PASSWORD_OWNER` | Owner access code（平文） | `RadAkyo` |
| `ADMIN_PASSWORD_ADMIN` | Admin access code（平文） | `Akyo` |
| `SESSION_SECRET` | Secret key for HMAC signing | `629de6ec...` (128 chars) |
| `NEXT_PUBLIC_APP_URL` | App origin for CSRF allowlist | `http://localhost:3000` |
| `NEXT_PUBLIC_R2_BASE` | R2 bucket base URL | `https://images.akyodex.com` |
| `NEXT_PUBLIC_DIFY_CHATBOT_TOKEN` | Udify cloud token | *(optional, chatbot disabled if unset)* |
| `CSRF_DEV_ALLOWLIST` (任意) | Playwright などで localhost を許可する場合 `true` | `true` |

#### Production (Cloudflare Pages)

| Variable | Description | Example |
|----------|-------------|---------|
| `ADMIN_PASSWORD_OWNER` | Owner access code（平文、Secrets経由） | *(secret)* |
| `ADMIN_PASSWORD_ADMIN` | Admin access code（平文、Secrets経由） | *(secret)* |
| `SESSION_SECRET` | HMAC signing key、必ず 128 文字以上 | `629de6ec...` |
| `NEXT_PUBLIC_APP_URL` | Production URL | `https://akyodex.com` |
| `NEXT_PUBLIC_R2_BASE` | CDN base | `https://images.akyodex.com` |
| `NEXT_PUBLIC_DIFY_CHATBOT_TOKEN` | Udify token | *(optional)* |
| `GITHUB_TOKEN` | CSV 更新用 PAT（`repo` scope） | `ghp_xxx` |
| `GITHUB_REPO_OWNER` | GitHub org/user | `rad-vrc` |
| `GITHUB_REPO_NAME` | Repo name | `Akyodex` |
| `GITHUB_BRANCH` | Tracking branch | `main` |
| `GITHUB_CSV_PATH_JA` | Japanese CSV path in repo | `data/akyo-data-ja.csv` |
| `REVALIDATE_SECRET` | ISR revalidation API key | *(secret)* |

#### GitHub Actions / CI-CD

| Variable / Secret | Description | Example |
| ----------------- | ----------- | ------- |
| `CLOUDFLARE_API_TOKEN` | GitHub Actions から Pages deploy / preview を操作する API token | *(secret)* |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account ID | *(secret)* |
| `CLOUDFLARE_PAGES_PROJECT` | Preview Gate が最初に参照する Pages project 名 | `akyodex` |
| `NEXT_PUBLIC_SITE_URL` | Workflow build-time fallback URL | `https://akyodex.com` |
| `NEXT_PUBLIC_R2_BASE` | Workflow build-time fallback R2 base | `https://images.akyodex.com` |
| `R2_ACCESS_KEY_ID` | `sync-json-data.yml` が R2 に JSON を upload するときの access key | *(secret)* |
| `R2_SECRET_ACCESS_KEY` | `sync-json-data.yml` が R2 に JSON を upload するときの secret key | *(secret)* |
| `DEFAULT_ADMIN_PASSWORD_HASH` | Legacy workflow fallback（runtime 未使用） | *(optional)* |
| `DEFAULT_OWNER_PASSWORD_HASH` | Legacy workflow fallback（runtime 未使用） | *(optional)* |
| `DEFAULT_JWT_SECRET` | Legacy workflow fallback（runtime 未使用） | *(optional)* |

Current runtime code reads `ADMIN_PASSWORD_OWNER`, `ADMIN_PASSWORD_ADMIN`, `SESSION_SECRET`, and `NEXT_PUBLIC_APP_URL`. The `DEFAULT_*_HASH` / `DEFAULT_JWT_SECRET` values are only referenced by the current workflow YAML.

### Cloudflare Bindings (wrangler.toml)

| Binding | Type | Purpose |
| ------- | ---- | ------- |
| `AKYO_BUCKET` | R2 Bucket | Avatar images and data files |
| `NEXT_INC_CACHE_R2_BUCKET` | R2 Bucket | OpenNext incremental cache |
| `AKYO_KV` | KV Namespace | Admin session storage + data cache |
| `NEXT_TAG_CACHE_KV` | KV Namespace | OpenNext tag revalidation cache |

`AKYO_KV` と `NEXT_TAG_CACHE_KV` を同じ namespace に割り当てる場合は、キー体系が重ならないことを確認してください。
- App data cache keys: `akyo-data:ja`, `akyo-data:en` (pattern: `akyo-data:<locale>`)
- OpenNext tag cache keys: `<NEXT_BUILD_ID>/<tag>`

`AKYO_BUCKET` と `NEXT_INC_CACHE_R2_BUCKET` を同じ bucket に割り当てる場合は、OpenNext incremental cache が `incremental-cache/...` 配下に保存される前提で、画像や `data/*.json` と衝突しない構成にしてください。

### How to Generate Session Secret

```bash
# Session Secret (128 hex characters)
openssl rand -hex 64

# Or use Node.js
node -e "const crypto = require('crypto'); console.log(crypto.randomBytes(64).toString('hex'));"
```

### About Access Codes

The admin passwords are **simple access codes** designed to be easily shared with community contributors:
- **RadAkyo**: Full access (owner role)
- **Akyo**: Limited access (admin role)

These are not meant to be highly secure passwords, but rather easy-to-remember codes for trusted community members.

---

## ✨ Features

### Recent behavior updates (2026-03)

- **Mobile filter panel default**: On first render, mobile keeps the filter panel closed by default (`isMobile === true`), while desktop keeps it open.
- **Catalog card image request width**: Card image width is tuned per entry type (`avatar: 512`, `world: 384`) to reduce world-card transfer size.
- **Accessibility fixes (WCAG 2.1)**: Recent updates include contrast and keyboard/semantic improvements across filter controls and related UI.

### 1. Avatar Gallery

- **Avatars**: Complete database with 4-digit IDs, JP/EN/KO data
- **Search**: By nickname, avatar name, category, author
- **Filtering**: Multi-select categories (OR/AND) + multi-select authors
- **Keyboard A11y**: Arrow/Home/End/Enter support in filter lists
- **View Modes**: Grid view and list view
- **Detail View**: Modal with full information
- **SSG + ISR**: Static generation with 1-hour revalidation
- **Responsive**: Mobile-first design
- **Image Fallback**: R2 → VRChat page/API → Placeholder (3-tier fallback system)
- **Favorites**: localStorage-based favorite system

### 2. Admin Panel

**Access**: `/admin` (requires authentication)

#### Features:
- ✅ **HMAC Authentication**: Secure session management (Web Crypto API)
- ✅ **Add Entry**: 
  - Auto ID numbering (fetches next available ID)
  - Image upload to R2
  - VRChat integration (fetch avatar/world info from VRChat)
  - Duplicate checking (nickname, avatar name)
- ✅ **Edit Entry**:
  - Update all fields (category, comment, author, etc.)
  - Re-upload images
  - Delete entries (owner only)
- ✅ **Category Management**:
  - Add new categories
  - Edit existing categories
  - Unicode normalization (NFC) for duplicate checking
- ✅ **Tools**:
  - CSV export
  - Data management

#### Security:
- 🔒 Timing-safe password comparison (prevents timing attacks)
- 🔒 HTTP-only cookies for session tokens
- 🔒 Session expiration (24 hours)
- 🔒 CSRF protection (Origin/Referer validation)
- 🔒 Role-based access control (Owner/Admin)
- 🔒 CSP with nonce (Content Security Policy)

### 3. PWA (Progressive Web App)

#### Service Worker Caching Strategies:

1. **Cache First** (Fonts, Icons)
   - Check cache → Network fallback
   - 30-day cache duration

2. **Network First** (HTML, API)
   - Network first → Cache fallback
   - 5-minute cache duration

3. **Cache Only** (Offline page)
   - Always serve from cache

4. **Network Only** (Admin, Auth)
   - Never cache sensitive data

5. **Stale While Revalidate** (Images, CSS, JS)
   - Serve from cache immediately
   - Fetch fresh copy in background
   - 7-day cache duration

6. **Offline Fallback**
   - Custom offline page
   - Shows cached avatars

#### PWA Features:
- ✅ Installable (Add to Home Screen)
- ✅ Offline support
- ✅ Background sync
- ✅ Push notifications (future)
- ✅ App-like experience

### 4. Internationalization (i18n)

#### Supported Languages:
- 🇯🇵 Japanese (ja) - Default
- 🇺🇸 English (en)
- 🇰🇷 Korean (ko)

#### Detection Priority:
1. **Cookie** (`AKYO_LANG=ja` / `en` / `ko`)
2. **Cloudflare Header** (`cf-ipcountry`)
3. **Accept-Language Header**
4. **Default**: Japanese

#### Implementation:
- Edge Middleware for language detection
- Client-side language toggle
- Separate data files (akyo-data-ja/en/ko.csv + .json)
- Dynamic content loading with language refetch

### 5. Dify AI Chatbot

#### Features:
- 🤖 **AI-Powered Search**: Natural language avatar queries
- 💬 **Embedded Widget**: Right-bottom corner chat button
- 🎨 **Custom Styling**: Orange theme (#EE7800) matching site design
- 📱 **Responsive**: Works on desktop and mobile

#### Configuration:
- **Token**: `NEXT_PUBLIC_DIFY_CHATBOT_TOKEN` から読み込み（必須・未設定ならチャットボットを読み込まない）
- **Provider**: Udify.app（`https://udify.app/embed.min.js`）
- **Position**: Fixed bottom-right
- **Size**: 24rem × 40rem

#### Usage:
Users can ask questions like:
- "チョコミント類のAkyoを見せて"
- "Show me fox-type Akyos"
- "ugaiさんが作ったアバターは？"

---

## 🔌 API Endpoints

### Public APIs

#### `GET /api/avatar-image`
**Avatar image proxy with VRChat fallback**

**Query Parameters**:
- `id` (string): Avatar ID (e.g., "0001")
- `avtr` (string, optional): VRChat avatar ID (e.g., "avtr_abc123...")
- `w` (number, optional): Image width (default: 512, max: 4096)

**Fallback Priority**:
1. R2 Bucket (`https://images.akyodex.com/images/{id}.webp`)
2. VRChat API (if `avtr` provided or found in CSV)
3. Placeholder image

**Response**: Image binary (WebP/PNG/JPEG)

#### `GET /api/vrc-avatar-info`
**Fetch VRChat avatar info**

**Query Parameters**:
- `avtr` (string): VRChat avatar ID (e.g., "avtr_abc123...")

**Response**:
```json
{
  "avatarName": "Avatar Name",
  "creatorName": "Creator Name",
  "description": "Description...",
  "fullTitle": "Full OGP Title",
  "avtr": "avtr_abc123..."
}
```

#### `GET /api/vrc-avatar-image`
**Fetch VRChat avatar image**

**Query Parameters**:
- `avtr` (string): VRChat avatar ID

**Response**: Image binary

#### `GET /api/vrc-world-info`
**Fetch VRChat world info (Node.js runtime)**

**Query Parameters**:
- `wrld` (string): VRChat world ID (e.g., "wrld_abc123...")

**Response**:
```json
{
  "success": true,
  "data": {
    "worldName": "World Name",
    "creatorName": "Creator Name",
    "description": "Description...",
    "wrld": "wrld_abc123..."
  }
}
```

#### `GET /api/vrc-world-image`
**Fetch VRChat world image (Node.js runtime)**

**Query Parameters**:
- `wrld` (string): VRChat world ID
- `w` (number, optional): snapped to 96 / 384 / 512 / 800 / 1024 pixels

**Response**: Image binary

World thumbnails now follow the avatar path's saved-image-first approach. The
private `NEXT_INC_CACHE_R2_BUCKET` stores successful VRChat fetches under
`world-thumbnails/v1/`, separately for world ID, size, and negotiated format.
Registration-time uploads in `AKYO_BUCKET` are neither read nor overwritten.

- Under 30 days old: return R2 bytes without a VRChat request.
- From 30 to 37 days old: return R2 bytes immediately; Next `after()` fetches
  current OGP HTML and refreshes the image after responding. Refresh is on demand,
  not a scheduled monthly job. Successful refreshes start the next 30-day interval.
  Conditional R2 writes prevent a late response from replacing
  a newer image; simultaneous stale requests may still duplicate the upstream work.
  The real VRChat file version is preserved, never forced to `1`.
- Failed refreshes preserve the previous bytes and acquisition timestamp and can
  retry on subsequent access. After the seven-day grace period (37 days total),
  the old copy is no longer served; fetch live or return an error.
- A new world/size/format's first request still needs the live fetch. R2 metadata
  and body reads each have a one-second fallback deadline; live HTML plus image
  headers/body share twenty seconds. Only nonempty images up to 4 MiB are accepted.
- Browser HTTP freshness is at most one day, capped at the remaining 30-day refresh interval (stale responses: one minute).
  Service Worker image SWR also handles this route, but refuses undated or
  37-day-old world entries. `X-World-Image-Fetched-At` retains the acquisition
  time; `X-World-Image-Cache` reports HIT / STALE / MISS / BYPASS.

No bucket creation, data sync, or modification to existing uploaded thumbnails is
required. Deployment needs a manual site activate; the cache fills on demand.
Local `next start` without Cloudflare bindings uses live fetches (BYPASS), so local
UI timings do not measure the R2 acceleration. `world-thumbnail-runtime.test.ts`
tests R2 conditional writes and post-response refresh in local workerd; production
latency and `after()` completion must also be checked after activation.

#### `GET /api/akyo-data`
**Fetch Akyo data by language (Node.js runtime)**

**Query Parameters**:
- `lang` (string): Language code (`ja`, `en`, `ko`)

**Response**:
```json
{
  "success": true,
  "data": [/* AkyoData[] */]
}
```

### Admin APIs (Authentication Required)

#### `POST /api/admin/login`
**Admin login**

**Body**:
```json
{
  "password": "YourPassword"
}
```

**Response**:
```json
{
  "success": true,
  "role": "admin",
  "message": "ログインしました"
}
```

**Sets HTTP-only cookie**: `admin_session` (HMAC-signed token, 24h expiry)

#### `POST /api/admin/logout`
**Admin logout**

**Response**:
```json
{
  "success": true
}
```

#### `GET /api/admin/verify-session`
**Verify admin session**

**Response**:
```json
{
  "valid": true,
  "role": "admin"
}
```

#### `GET /api/admin/next-id`
**Get next available avatar ID**

**Response**:
```json
{
  "nextId": "0640"
}
```

#### `POST /api/upload-akyo`
**Register new avatar**

**Body** (FormData):
- `id`: Avatar ID (4-digit)
- `nickname`: Nickname
- `avatarName`: Avatar name
- `category`: Categories (comma-separated)
- `comment`: Notes/comments
- `author`: Author name
- `avatarUrl`: VRChat avatar URL
- `imageData`: Base64 image data (optional)

#### `POST /api/update-akyo`
**Update existing entry**

**Body** (FormData): Same as upload-akyo

#### `POST /api/delete-akyo`
**Delete entry**

**Body**:
```json
{
  "id": "0001"
}
```

#### `GET /api/categories`
**List categories** (admin or owner). Reads `data/akyo-data-ja.csv`, `data/category-translations.json` and `src/lib/category-colors.json` from the current `main` commit.

**Response**:
```json
{
  "head": "<commit sha>",
  "categories": [{ "path": "動物/うま", "en": "Animal/Horse", "ko": "동물/말", "count": 12 }],
  "colors": { "動物": "#d44335" }
}
```

#### `POST /api/categories`
**Create / translate / rename / merge / delete a category**. `create` and `translate` are open to admins; `rename`, `merge` and `delete` are owner-only. Every call is one commit on `main` (Git Data API) that updates the JA CSV, the translation table and the colour table together; EN/KO CSV/JSON are regenerated by the Sync JSON Data workflow.

**Body**:
```json
{ "action": "create",    "path": "動物/ねこ", "en": "Cat", "ko": "고양이" }
{ "action": "translate", "path": "動物",      "en": "Animal", "ko": "동물" }
{ "action": "rename",    "from": "動物", "to": "生き物", "en": "Creature", "ko": "생물" }
{ "action": "merge",     "from": "乗り物", "into": "機械" }
{ "action": "delete",    "path": "動物/うま" }
```
`en` / `ko` are the names of that level only; the parent's translations are prepended. Renaming or deleting a parent applies to every descendant. `Booth` and the world marker categories cannot be changed. Every action except `create` must also send `head` (the commit returned by `GET`); a different current head, or a push that lands while the commit is being built, returns `409`.

#### `POST /api/check-duplicate`
**Check for duplicates**

**Body**:
```json
{
  "field": "nickname" | "avatarName",
  "value": "value to check",
  "excludeId": "0001" (optional)
}
```

---

## 🔒 Security

### Implemented Security Measures

#### 1. Timing Attack Prevention
**File**: `src/app/api/admin/login/route.ts`

```typescript
function timingSafeCompare(a: string, b: string): boolean {
  const digestA = createHash('sha256').update(a, 'utf8').digest();
  const digestB = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(digestA, digestB);
}

// Always check both passwords to prevent role detection
const isOwner = timingSafeCompare(password, ownerPassword);
const isAdmin = timingSafeCompare(password, adminPassword);
```

#### 2. XSS Prevention
**File**: `src/lib/html-utils.ts`

```typescript
import sanitizeHtml from 'sanitize-html';

// Strip all HTML tags safely
export function stripHTMLTags(html: string): string {
  if (!html) return html;
  return sanitizeHtml(html, { 
    allowedTags: [], 
    allowedAttributes: {} 
  });
}
```

#### 3. Input Validation
**File**: `src/app/api/vrc-avatar-info/route.ts`

```typescript
import { VRCHAT_AVATAR_ID_PATTERN } from '@/lib/akyo-entry';
import { jsonError } from '@/lib/api-helpers';

// Length-limited regex via shared pattern (prevents ReDoS)
if (!VRCHAT_AVATAR_ID_PATTERN.test(avtr)) {
  return jsonError('Invalid avtr format (must be avtr_[A-Za-z0-9-]{1,64})', 400);
}
```

#### 4. Session Management
**File**: `src/lib/session.ts`

```typescript
// HMAC-signed sessions with Web Crypto API
export async function createSessionToken(
  username: string,
  role: AdminRole,
  durationMs: number = 24 * 60 * 60 * 1000
): Promise<string> {
  // Signs session data with HMAC SHA-256
  // Returns base64url-encoded signed token
}
```

**File**: `src/lib/api-helpers.ts`

```typescript
// Secure cookie configuration
export async function setSessionCookie(token: string, maxAge: number) {
  cookieStore.set('admin_session', token, {
    httpOnly: true,                              // Prevent XSS
    secure: process.env.NODE_ENV === 'production', // HTTPS only in production
    sameSite: 'strict',                          // CSRF protection
    maxAge,
    path: '/',
  });
}
```

#### 5. Content Security Policy
**File**: `src/middleware.ts`

```typescript
// Nonce-based CSP generated per request
const randomBytes = crypto.getRandomValues(new Uint8Array(16));
const nonce = btoa(String.fromCharCode(...randomBytes));
const cspHeader = `default-src 'self'; script-src 'self' 'nonce-${nonce}' ...`;
```

### Security Best Practices

✅ **Passwords**: Server-side comparison, never exposed to client
✅ **Sessions**: HMAC-signed with HTTP-only cookies (24h expiry)
✅ **API Keys**: Environment variables only (never in code)
✅ **Input**: Validated with length-limited regex
✅ **HTML**: Sanitized with `sanitize-html` library
✅ **Timing Attacks**: Constant-time comparison for passwords
✅ **CSRF**: Origin/Referer validation + SameSite=Strict cookies
✅ **XSS**: HTML entity decoding + tag stripping + CSP
✅ **CSP**: Nonce-based Content Security Policy per request

---

## 🐛 Troubleshooting

### Common Issues

#### 1. Build Fails on Cloudflare Pages

**Error**: `Build failed`

**Solution**: Ensure the build command and output directory are correct:

```yaml
Build command: npm ci && npm run build
Build output directory: .open-next
```

#### 2. Admin Login Fails

**Possible Causes**:
1. Wrong password
2. Missing SESSION_SECRET
3. Cookie not set (check browser)

**Solution**:
```bash
# Check environment variables are set
# ADMIN_PASSWORD_OWNER and ADMIN_PASSWORD_ADMIN must be set

# Regenerate session secret
openssl rand -hex 64
```

#### 3. Images Not Loading

**Possible Causes**:
1. R2 bucket not created
2. Binding name mismatch (should be `AKYO_BUCKET`)
3. NEXT_PUBLIC_R2_BASE not set

**Solution**:
```bash
# Check R2 bucket
npx wrangler r2 bucket list

# Re-upload images
npx wrangler r2 object put akyo-images/images/0001.webp --file=path/to/image.webp
```

#### 4. PWA Not Installing

**Possible Causes**:
1. Service Worker not registered
2. HTTPS not enabled (required for PWA)
3. Manifest issues

**Solution**:
1. Check browser console for SW errors
2. Ensure HTTPS is enabled (Cloudflare Pages auto-enables)
3. Verify manifest is accessible at `/manifest.webmanifest`

#### 5. API Route Type Errors After Refactoring

**Error**: `Type 'NextRequest' is not assignable to type 'Request'`

**Solution**: Use standard Web API types:

```typescript
// ❌ Old pattern
import { NextRequest, NextResponse } from 'next/server';
export async function POST(request: NextRequest) {
  return NextResponse.json({ success: true });
}

// ✅ New pattern
export async function POST(request: Request) {
  return Response.json({ success: true });
}
```

**When to use NextRequest**: Only if you need Next.js-specific features like `request.nextUrl`. Document the reason in a comment.

#### 6. Error Response Format Issues

**Solution**: Use the `jsonError()` helper for all error responses:

```typescript
import { jsonError } from '@/lib/api-helpers';

// ✅ Correct pattern
return jsonError('Invalid input', 400);
// Returns: { success: false, error: 'Invalid input' }
```

#### 7. Cookie Management Issues

**Solution**: Use the cookie helper functions:

```typescript
import { setSessionCookie, clearSessionCookie } from '@/lib/api-helpers';

// ✅ Set session cookie
await setSessionCookie(token);

// ✅ Clear session cookie
await clearSessionCookie();
```

#### 8. Runtime Configuration Errors

**Error**: Route using Node.js APIs fails on Edge Runtime

**Solution**: Add the runtime export:

```typescript
// For routes using csv-parse/sync, GitHub API, or Buffer
export const runtime = 'nodejs';
```

---

## 📜 Migration History

### Phase 1: Initial Next.js Setup (Completed 2025-01-15)
- ✅ Next.js project setup
- ✅ Tailwind CSS configuration
- ✅ Basic routing structure

### Phase 2: Static Site Generation (Completed 2025-01-20)
- ✅ SSG implementation for avatar gallery
- ✅ ISR (Incremental Static Regeneration) with 1-hour revalidation
- ✅ CSV data parsing and loading
- ✅ Detail pages with dynamic routes

### Phase 3: Internationalization (Completed 2025-01-25)
- ✅ i18n middleware implementation
- ✅ Language detection (Cookie → cf-ipcountry → Accept-Language)
- ✅ English CSV support
- ✅ Language toggle component

### Phase 4: Admin Panel (Completed 2025-02-01)
- ✅ Authentication system
- ✅ Admin dashboard with tabs
- ✅ CRUD operations for avatars
- ✅ VRChat integration

### Phase 5: PWA (Completed 2025-02-15)
- ✅ Service Worker with 6 caching strategies
- ✅ Offline support
- ✅ PWA manifest
- ✅ Install prompt

### Phase 6: Security Hardening (Completed 2025-10-22)
- ✅ Timing attack prevention
- ✅ XSS prevention with sanitize-html
- ✅ Input validation improvements
- ✅ HTML entity decoding
- ✅ Session management hardening

### Phase 7: Best Practices Refactoring (Completed)
- ✅ Migrated API routes to standard `Request`/`Response` types
- ✅ Created helper functions (`jsonError`, `jsonSuccess`, `setSessionCookie`)
- ✅ Added runtime declarations (Edge/Node.js) to all routes
- ✅ Centralized CSRF validation and admin authentication

### Phase 8: Data Architecture Modernization (Completed)
- ✅ CSV → JSON data conversion pipeline
- ✅ Multi-tier data loading (KV → JSON → CSV fallback)
- ✅ On-demand ISR revalidation API
- ✅ KV Edge Cache for data
- ✅ GitHub API integration for CSV sync on CRUD operations
- ✅ Data module refactoring (shared helpers, DRY)

### Phase 9: Schema Migration (Completed)
- ✅ `attribute` → `category`, `notes` → `comment`, `creator` → `author`
- ✅ `akyo-data.csv` → `akyo-data-ja.csv`, `akyo-data-US.csv` → `akyo-data-en.csv`
- ✅ Category definition scripts (JA/EN keyword matching)
- ✅ HMAC-signed sessions (replacing JWT)
- ✅ Nonce-based CSP via middleware

### Phase 10: Next.js 16 + World Support (Completed)
- ✅ Next.js 15 → 16 upgrade (React 19.2.4, @opennextjs/cloudflare ^1.16.5)
- ✅ World entry type support (avatar + world dual entries)
- ✅ Entry normalization (`hydrateAkyoDataset` — type inference, display serial allocation)
- ✅ VRChat World APIs (`vrc-world-info`, `vrc-world-image`)
- ✅ Extended CSV schema (`SourceURL`, `EntryType`, `DisplaySerial` columns)
- ✅ Korean language data support (`akyo-data-ko.csv`)
- ✅ Sentry integration (error tracking + performance monitoring)
- ✅ Korean data generation script (`generate-ko-data.js`)

---

## 🤝 Contributing

### Git Workflow

```bash
# 1. Create feature branch from main
git checkout main
git pull origin main
git checkout -b feature/your-feature-name

# 2. Make changes and commit
git add .
git commit -m "feat: description of changes"

# 3. Push to remote
git push -u origin feature/your-feature-name

# PowerShell in this repo automatically runs the PR conflict check after push.
# Use this instead of plain git push in other shells:
npm run push:check-pr -- -u origin HEAD

# 4. Create Pull Request on GitHub
```

If the push check exits with code `5`, the branch already has a merged PR and you should continue on a new branch / PR.
Exit code `2` means the open PR has merge conflicts, and exit code `4` means GitHub has not finished calculating mergeability yet.

### Commit Message Convention

```
feat: Add new feature
fix: Fix bug
docs: Update documentation
style: Format code
refactor: Refactor code
test: Add tests
chore: Update dependencies
```

### Code Style

- **TypeScript**: Strict mode enabled
- **Linting**: ESLint 9 with Next.js config
- **Components**: Functional components with TypeScript
- **Naming**: PascalCase for components, camelCase for functions
- **`any` type prohibited**: Use precise type definitions

### Before PR

1. ✅ Run `npm run lint`
2. ✅ Run `npm run build` (includes type checking)
3. ✅ If needed, re-run `npm run push:check-pr -- --skip-push` to confirm the branch PR is still mergeable
4. ✅ Test locally with `npm run dev`
5. ✅ Write descriptive PR description with deploy/test notes

---

## 📞 Support

For questions or issues:
1. Check this README
2. Check existing issues: https://github.com/rad-vrc/Akyodex/issues
3. Create new issue with detailed description

---

## 📄 License

[MIT License](./LICENSE) - See LICENSE file for details

---

## 🎉 Acknowledgments

- **Next.js Team**: For the amazing framework
- **Cloudflare**: For Pages platform, R2, and KV services
- **OpenNext**: For the Cloudflare Pages adapter
- **VRChat**: For avatar data and API
- **Akyo Community**: For the avatar designs and support

---

**Last Updated**: 2026-03-07  
**Status**: ✅ Production Ready

