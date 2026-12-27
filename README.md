# ComplyDesk

ComplyDesk is a demonstration workflow for AICTE-style college approval and compliance monitoring. It supports application intake, document completeness and consistency checks, reviewer decisions, deficiencies, and deadline alerts. **All included names, institutions, applications, and documents are fictional demo data. Do not upload real institutional documents or credentials.**

## Features by role

- **College:** create and track applications, upload supporting documents, review findings, respond to queries, submit deficiency fixes, and view notifications.
- **Reviewer:** work an assigned review queue, inspect documents and findings, record notes, raise queries or deficiencies, and approve or reject applications.
- **Admin:** monitor applications and risk, manage alert/checklist rules and users, inspect audit events, and review reports.

Document checks use configured deterministic rules to report `Found`, `Missing`, or `Mismatch`. They are completeness and consistency checks, not forgery or authenticity detection. An optional LLM may explain the rule result; it cannot decide pass/fail.

## Technology stack

- Frontend: Next.js 13 App Router, React 18, Tailwind CSS, Radix UI.
- Backend: Flask 3, Flask-SQLAlchemy, Flask-Migrate/Alembic, JWT, APScheduler.
- Database: SQLite by default; PostgreSQL is available for Docker Compose.
- Document extraction: `pdfplumber`, Poppler, and Tesseract OCR.
- Tests and CI: pytest, GitHub Actions, npm build.

## Architecture

The browser application talks to the Flask API through the `lib/api` client layer. Flask authenticates and authorizes each request, applies workflow and rule logic, persists records in the database, and runs deadline jobs through APScheduler. See [docs/architecture.md](docs/architecture.md), [docs/database.md](docs/database.md), and the implemented endpoint reference in [API_CONTRACT.md](API_CONTRACT.md).

## Run locally in mock mode

Requirements: Node.js 20+ and npm. From the repository root, in PowerShell:

```powershell
npm ci
$env:NEXT_PUBLIC_USE_MOCK = "true"
npm run dev
```

Open `http://localhost:3000`. The quick demo login buttons let you choose a role; mock mode does not require the Flask backend. If desired, copy `.env.example` to `.env.local` for the API URL, but the environment setting above selects mock mode.

## Run locally in real API mode

Requirements: Node.js 20+, Python 3.12, and PowerShell. Start the backend first:

```powershell
Set-Location .\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
flask --app wsgi.py db upgrade
python seed.py
flask --app wsgi.py run
```

The API listens on `http://localhost:5000`. Open a second PowerShell terminal at the repository root:

```powershell
Copy-Item .env.example .env.local
```

Ensure `.env.local` contains:

```dotenv
NEXT_PUBLIC_USE_MOCK=false
NEXT_PUBLIC_API_URL=http://localhost:5000
```

Then start the frontend:

```powershell
npm ci
npm run dev
```

Open `http://localhost:3000`. The demo seed accounts created by `python seed.py` are:

| Role | Email | Password |
| --- | --- | --- |
| College | `college@demo.in` | `demo123` |
| Reviewer | `reviewer@demo.in` | `demo123` |
| Admin | `admin@demo.in` | `demo123` |

These are intentionally public demo credentials, not production accounts. The reset option `python seed.py --reset` drops the current tables and rebuilds the fake dataset; use it only with disposable demo data.

## Run the backend with Docker Compose

Requirements: Docker Desktop with Docker Compose v2. From the repository root in PowerShell:

```powershell
Copy-Item .env.docker.example .env
```

Replace `SECRET_KEY` and `JWT_SECRET_KEY` in `.env` with distinct random values before use. For the default persistent SQLite container:

```powershell
docker compose up --build
```

The Flask API is at `http://localhost:5000`; database migrations run on backend startup. The `backend_instance` and `backend_uploads` volumes retain local data and uploads.

To use the optional PostgreSQL service, set `POSTGRES_PASSWORD` and change `DATABASE_URL` in `.env` to use the same credentials and the Compose service hostname, for example:

```dotenv
DATABASE_URL=postgresql://complydesk:replace-with-a-local-postgres-password@postgres:5432/complydesk
```

Then run:

```powershell
docker compose --profile postgres up --build
```

The PostgreSQL database is stored in the `postgres_data` named volume. Do not use example keys/passwords in a shared or deployed environment. The included scheduler runs in the single Gunicorn worker; do not scale the backend service horizontally with this in-process scheduler.

## Screenshot placeholders

Replace these role/viewport placeholders with current screenshots when available:

| Role | Desktop | Mobile |
| --- | --- | --- |
| College | Screenshot placeholder — College dashboard (desktop) | Screenshot placeholder — College application wizard (mobile) |
| Reviewer | Screenshot placeholder — Review workspace (desktop) | Screenshot placeholder — Review workspace (mobile) |
| Admin | Screenshot placeholder — Compliance monitor (desktop) | Screenshot placeholder — Reports (mobile) |

## End-to-end testing

Use the role-by-role desktop and mobile checklist in [docs/testing-checklist.md](docs/testing-checklist.md). The executable backend suite is `pytest` from `backend/`; CI also runs the frontend production build.

## Limitations

- This is a prototype with fictional seed data, not an official regulatory system or a production-ready compliance determination.
- Document validation checks configured fields and consistency only. OCR quality depends on the document and runtime tools; an LLM explanation is optional and never determines a result.
- Some product capabilities are mock-only or do not yet have a corresponding real API endpoint. See [API_CONTRACT.md](API_CONTRACT.md) for the exact implemented backend routes.
- Forgot-password currently validates/echoes the submitted email; it does not send a reset message. Email alerts require SMTP configuration.
- Offline support is read-only for selected cached data; uploads, submissions, and review decisions require a network connection.
- APScheduler is in-process and intended for a single backend instance. A production deployment should move scheduled work to a dedicated worker.
- The sample secrets and demo credentials are for local development only. Production requires managed secrets, deployment hardening, backups, monitoring, and a security/privacy review.
