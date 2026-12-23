# FlowNote — Full-Stack MERN Notes Application

A typed full-stack notes management application built with Express 5, TypeScript, MongoDB (Mongoose), React 19, and Tailwind CSS, backed by automated Mocha/Chai + Jest test suites and local SonarQube code-quality analysis.

## Repository Structure

```text
.
├── backend/                  # Express 5 + TypeScript REST API, Pino logging, Mocha/Chai/c8 suite
│   ├── src/
│   │   ├── config/           # Environment parsing and JWT startup validation
│   │   ├── controller/       # HTTP request/response handlers and cookie lifecycle
│   │   ├── dal/              # Mongoose data-access queries
│   │   ├── db/               # MongoDB connection setup
│   │   ├── middleware/       # Auth guard, Joi validation, Pino request logger, global error handler
│   │   ├── model/            # User, Session, and Note schemas
│   │   ├── routes/           # /api/v1/auth and /api/v1/notes routers
│   │   ├── service/          # Auth, session token lifecycle, and note business logic
│   │   ├── types/            # DTOs and domain TypeScript contracts
│   │   ├── utils/            # ApiError and structured utilities
│   │   └── validation/       # Joi request/params/query schemas
│   ├── tests/                # Mocha + Chai + Sinon + Supertest unit and integration tests
│   └── server.ts             # Database bootstrap and HTTP server entry point
├── frontend/                 # React 19 + TypeScript + Vite + Jest + React Testing Library
│   ├── src/
│   │   ├── components/       # NoteCard, NoteEditor, SearchToolbar, SidebarRail, ProfileModal, RouteGuards
│   │   ├── context/          # AuthContext (in-memory token + restore) and ThemeContext
│   │   ├── pages/            # AuthPage (/login, /register) and DashboardPage (/dashboard)
│   │   ├── services/         # Axios instance with silent refresh queue and note API service
│   │   └── types/            # Shared API response and note contracts
│   └── tests/                # Jest + jsdom + React Testing Library component, page, and service suites
├── sonar/                    # SonarQube Quality Profile and Quality Gate setup script
├── docker-compose.sonar.yml  # Local SonarQube Community container definition
├── package.json              # Root test, coverage, and SonarQube orchestration scripts
└── sonar-project.properties  # Scanner source/test paths, tsconfig links, LCOV & ESLint reports
```

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Node.js, Express 5, TypeScript, Mongoose (MongoDB), Pino + `pino-http`, Joi, `bcrypt`, `jsonwebtoken`, `sanitize-html`, `helmet`, `cors`, `cookie-parser` |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router v7, Axios, `dompurify` |
| **Backend Testing** | Mocha, Chai, Sinon, Supertest, `mongodb-memory-server`, `c8` (LCOV coverage) |
| **Frontend Testing** | Jest 30, `ts-jest`, `jest-environment-jsdom`, React Testing Library, `@testing-library/user-event` |
| **Static Analysis** | ESLint, TypeScript (`tsc`), SonarQube Community (Docker) + `@sonar/scan` |

## Key Features

- **Authentication & Multi-Device Sessions:** Registration (`201`), login (`200`), single-device logout, revoke all sessions (`POST /api/v1/auth/logout-all`), and token refresh via `HttpOnly` strict cookies paired with short-lived in-memory bearer access tokens.
- **Note Management & Rich Text Editor:** Create, edit, pin, archive, tag (up to 10 tags, max 30 chars each), search, sort (`createdAt`, `updatedAt`, `title`), and paginate notes. HTML note bodies are sanitized on both client (`DOMPurify`) and server (`sanitize-html`).
- **Validation & Exception Handling:** Strict Joi body, param (`24`-char hex ObjectId), and query validation plus centralized `notFoundHandler` and `errorHandler` middleware producing consistent error payloads and Pino logs without leaking raw parser internals.
- **Dual Theme & Accessibility:** Light and dark themes persisted on `document.documentElement.dataset.theme`, focus-managed modals (`ProfileModal` and delete confirmation dialog), inert background locking, and protected/public route guards.

## Environment Setup

Copy `backend/.env.example` to `backend/.env` and provide distinct signing secrets:

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `5000` | Backend HTTP port |
| `NODE_ENV` | `development` | Runtime mode (`development` or `production`; sets `secure` cookie flag in production) |
| `MONGO_URI` | `mongodb://localhost:27017/notes_app_10pearls` | MongoDB connection string |
| `LOG_LEVEL` | `debug` (`info` in production) | Pino logger level |
| `CLIENT_URL` | `http://localhost:5173` | Allowed CORS origin |
| `JWT_ACCESS_TOKEN` | — (required) | Access token HMAC secret (must differ from refresh secret) |
| `JWT_REFRESH_TOKEN` | — (required) | Refresh token HMAC secret |
| `JWT_ACCESS_TOKEN_EXPIRES_IN` | `15m` | Validated at startup via `jsonwebtoken` |
| `JWT_REFRESH_TOKEN_EXPIRES_IN` | `7d` | Validated at startup; drives DB session TTL and cookie `maxAge` |

## Running Locally

Install dependencies for the root workspace, backend, and frontend:

```bash
npm install
npm --prefix backend install
npm --prefix frontend install
```

Start MongoDB locally, then run the backend and frontend dev servers in separate terminals:

```bash
# Terminal 1: Express API on http://localhost:5000
npm --prefix backend run dev

# Terminal 2: Vite SPA on http://localhost:5173 (proxies /api -> localhost:5000)
npm --prefix frontend run dev
```

Build and typecheck commands:

```bash
npm --prefix backend run typecheck && npm --prefix backend run build
npm --prefix frontend run typecheck && npm --prefix frontend run lint && npm --prefix frontend run build
```

## API Reference

All `/api/v1/notes` routes require an `Authorization: Bearer <accessToken>` header (`authValidate`).

### Health & Authentication (`/api/v1`)

| Method | Endpoint | Auth | Success Status | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Public | `200` | Service health check and uptime |
| `POST` | `/api/v1/auth/register` | Public | `201` | Register user (`name`, `email`, password 8–30 chars with upper/lower/digit/special, `<= 72` UTF-8 bytes), issue access token & `refreshToken` cookie |
| `POST` | `/api/v1/auth/login` | Public | `200` | Authenticate credentials and start a device session |
| `POST` | `/api/v1/auth/refresh` | Refresh cookie / body | `200` | Verify active non-expired session and issue a new access token |
| `POST` | `/api/v1/auth/logout` | Refresh cookie / body | `200` | Revoke current session and clear `refreshToken` cookie |
| `POST` | `/api/v1/auth/logout-all` | Refresh cookie / body | `200` | Revoke all active sessions for the account and clear cookie |
| `GET` | `/api/v1/auth/me` | Bearer token | `200` | Return the authenticated user profile |

### Notes (`/api/v1/notes`)

| Method | Endpoint | Success Status | Notes |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/notes` | `201` | Create note (`title`, HTML `content` `<= 50,000` chars, optional `tags`, `isPinned`) |
| `GET` | `/api/v1/notes` | `200` | Query params: `page` (`1`), `limit` (`10`, max `50`), `search` (max `100`), `tag` (max `30`), `isPinned`, `isArchived` (`false`), `sortBy` (`createdAt \| updatedAt \| title`), `orderBy` (`asc \| desc`) |
| `GET` | `/api/v1/notes/:noteId` | `200` | Fetch owner-scoped note by 24-char hex ObjectId |
| `PATCH` | `/api/v1/notes/:noteId` | `200` | Partial update (at least 1 field: `title`, `content`, `tags`, `isPinned`, `isArchived`) |
| `DELETE` | `/api/v1/notes/:noteId` | `200` | Delete owner-scoped note |

## Testing & Coverage

Run suites individually or together from the repository root:

```bash
npm run test:backend      # Mocha unit + integration tests (37 passing)
npm run test:frontend     # Jest + React Testing Library tests (10 suites, 41 tests)
npm run test:all          # Both backend and frontend suites
npm run coverage:all      # Generates backend/coverage/lcov.info and frontend/coverage/lcov.info
```

Observed coverage runs:
- **Backend (`c8 mocha`):** `37 passing` — `94.14%` statements/lines, `98.31%` functions, `77.2%` branches.
- **Frontend (`jest --coverage`):** `10` suites / `41 passing` — `84.76%` statements/lines, `81.55%` functions, `77.76%` branches.

## SonarQube Code Quality

Local static analysis runs against SonarQube Community in Docker using `sonar-project.properties` and `sonar/configure-rules.mjs`.

1. Start SonarQube on `http://localhost:9000`:

   ```bash
   npm run sonar:up
   ```

2. Sign in at `http://localhost:9000` (`admin` / `admin` on first boot, then set a new password), generate a **User Token** (`My Account -> Security`), and export it as `SONAR_TOKEN` (or save it in a git-ignored `.sonartoken` file at the repo root).

   In PowerShell:

   ```powershell
   $env:SONAR_TOKEN = (Get-Content .sonartoken -Raw).Trim()
   ```

3. Provision the custom **FlowNote JS-TS Standard** Quality Profile (including cognitive complexity `S3776` <= 15, ignored/empty catches `S2486`/`S108`, nested ternaries `S3358`, max parameters `S107` <= 6, ReDoS protection `S5852`, optional chaining `S6582`) and **FlowNote Quality Gate** (`coverage >= 80%`, `bugs = 0`, `vulnerabilities = 0`, `duplicated_lines_density <= 3%`):

   ```bash
   npm run sonar:rules
   ```

4. Generate fresh LCOV reports and frontend ESLint JSON (`frontend/eslint-report.json`), then run the scanner:

   ```bash
   npm run sonar:prepare
   npm run sonar:scan
   ```

5. Stop the container when finished:

   ```bash
   npm run sonar:down
   ```

Latest verified scan on `flownote-mern-ts`:
- **Quality Gate (`FlowNote Quality Gate`):** `OK` (all conditions passing)
- **Measures:** `5,722` NCLOC, `85.7%` overall coverage (`84.3%` on new code), `1.0%` duplicated lines (`0.0%` on new code)
- **Issues:** `0` Bugs, `0` Vulnerabilities, `0` Code Smells, `0` Security Hotspots
