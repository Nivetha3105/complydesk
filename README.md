# ComplyDesk

ComplyDesk is a college prototype for an AICTE approval workflow, compliance monitoring, and alerts. All bundled and seeded records are fake demo data. Do not upload real institutional documents or credentials.

The frontend is a Next.js App Router application. The backend is a Flask API. The implemented HTTP routes and frontend compatibility notes are in [API_CONTRACT.md](API_CONTRACT.md).

## Run locally

### Backend

From the repository root, create a Python environment, install the backend requirements, and copy the sample environment file. On Windows PowerShell:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
flask --app wsgi.py db upgrade
python seed.py
flask --app wsgi.py run
```

The API runs at `http://localhost:5000`. Seeded demo accounts use `demo123`:

- College: `college@demo.in`
- Reviewer: `reviewer@demo.in`
- Admin: `admin@demo.in`

### Frontend

In a second terminal at the repository root:

```powershell
Copy-Item .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000`. The sample frontend environment selects the Flask API. To use the built-in mock data instead, set `NEXT_PUBLIC_USE_MOCK=true` in `.env.local` and restart the dev server. The backend CORS defaults permit both port `3000` and the legacy development port `5173`.

Local `.env` and `.env*.local` files are ignored by Git. Keep credentials and real secrets out of the repository.