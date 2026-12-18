# Rx Reader — AI Prescription Reader & History Portal

> **Safety reminder:** A reading aid, not medical advice. Always confirm with your pharmacist or doctor.

A full-stack prescription reading aid that uses **Google Gemini Vision** to extract structured instructions in both **plain English** and **plain Urdu (اردو)**, plays them aloud via **in-memory TTS**, checks for **allergies & drug interactions**, and stores each user's scans privately in **Supabase**.

## Tech Stack

- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS (deployable on Vercel)
- **Backend / AI Service:** Python, FastAPI, Google Gemini Vision API (`google-genai`), `gTTS`
- **Database, Auth & Storage:** Supabase (Email/Password Auth, PostgreSQL with RLS, private `prescriptions` bucket scoped to `{user_id}/*`)

## Project Structure

```text
Prescription_Analyzer/
├── .gitignore
├── README.md
├── supabase/
│   └── schema.sql                  # Module 1: Tables, RLS, private bucket & policies
├── backend/
│   ├── .env.example
│   ├── requirements.txt
│   ├── main.py                     # Module 2: FastAPI app, CORS, /health
│   ├── config.py                   # Module 2: Settings via pydantic-settings
│   ├── schemas.py                  # Module 2: Strict Pydantic models
│   ├── auth.py                     # Module 2: Supabase JWT verification dependency
│   ├── data/
│   │   └── interactions.json       # Module 6: Aliases & interaction rules
│   ├── routers/
│   │   ├── analyze.py              # Module 3: POST /api/analyze
│   │   ├── history.py              # Module 4: GET/DELETE /api/prescriptions
│   │   ├── tts.py                  # Module 5: POST /api/tts
│   │   ├── safety.py               # Module 6: POST /api/check-safety
│   │   └── allergies.py            # CRUD: GET/POST/DELETE /api/allergies
│   └── services/
│       ├── gemini_vision.py        # Gemini Vision structured JSON extraction
│       ├── supabase_service.py     # Storage upload, signed URLs, DB CRUD
│       ├── tts_service.py          # In-memory MP3 synthesis (en & ur)
│       └── safety_service.py       # Allergy, duplicate & interaction checks
└── frontend/
    ├── .env.example
    ├── package.json
    ├── tsconfig.json
    ├── next.config.ts
    ├── postcss.config.mjs
    ├── app/
    │   ├── layout.tsx
    │   ├── globals.css
    │   ├── page.tsx                # Scan Page (/)
    │   ├── login/page.tsx          # Auth Login (/login)
    │   ├── signup/page.tsx         # Auth Signup (/signup)
    │   ├── results/[id]/page.tsx   # Result Page (/results/[id])
    │   ├── listen/[id]/page.tsx    # Listen / Translation View (/listen/[id])
    │   ├── reminders/[id]/page.tsx # Dose Reminders Page (/reminders/[id])
    │   └── history/page.tsx        # History Page (/history)
    ├── components/
    │   ├── Navbar.tsx
    │   ├── SafetyBanner.tsx
    │   ├── ConfidenceBadge.tsx
    │   ├── MedicineCard.tsx
    │   ├── AudioPlayer.tsx
    │   └── ProtectedRoute.tsx
    └── lib/
        ├── supabase.ts
        ├── api.ts
        └── types.ts
```

## Setup

### 1. Supabase (Module 1)
1. Create a Supabase project and enable **Email + Password** under **Authentication → Providers**.
2. Open the **SQL Editor** and run `supabase/schema.sql`. This creates:
   - `prescriptions`, `medicines`, and `user_allergies` tables with RLS (`auth.uid() = user_id`)
   - Private Storage bucket `prescriptions` with folder-scoped policies (`{auth.uid()}/*`)

### 2. Backend (Modules 2–6)
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate      # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # Fill in GEMINI_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ALLOWED_ORIGINS
uvicorn main:app --reload --port 8000
```

Interactive OpenAPI docs: `http://localhost:8000/docs`

### 3. Frontend (Module 7)
```bash
cd frontend
npm install
cp .env.example .env.local  # Fill in NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, NEXT_PUBLIC_API_URL
npm run dev
```

Open `http://localhost:3000`.

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/health` | No | Health check (`{"status": "ok"}`) |
| `POST` | `/api/analyze` | Bearer JWT | Upload prescription image (JPEG/PNG/WEBP, max 10 MB), extract EN/UR JSON, store privately, return signed URL |
| `GET` | `/api/prescriptions` | Bearer JWT | List user's prescriptions (newest first) with fresh signed URLs |
| `GET` | `/api/prescriptions/{id}` | Bearer JWT | Fetch a single prescription with fresh signed URL |
| `DELETE` | `/api/prescriptions/{id}` | Bearer JWT | Delete prescription record and its Storage image |
| `POST` | `/api/tts` | No | Generate in-memory MP3 (`audio/mpeg`) for `en` or `ur` |
| `POST` | `/api/check-safety` | Bearer JWT | Check medicines against saved allergies, duplicate ingredients, and `interactions.json` |
| `GET/POST/DELETE` | `/api/allergies` | Bearer JWT | Manage saved user allergens |
