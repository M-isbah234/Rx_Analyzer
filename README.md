# Rx Analyzer — AI Prescription Reader & History Portal

> **Safety reminder:** A reading aid, not medical advice. Always confirm with your pharmacist or doctor.

All-in-one **Next.js (App Router) + TypeScript + Tailwind CSS + Supabase** application that deploys directly as a single project on **Vercel** with zero separate backend server or CORS configuration.

## Tech Stack

- **Framework:** Next.js 15 (App Router), TypeScript, Tailwind CSS
- **AI Extraction:** Google Gemini Vision (`@google/genai` + `zod` validation)
- **Database, Auth & Storage:** Supabase (`@supabase/ssr`, Email/Password Auth, PostgreSQL with RLS, private `prescriptions` Storage bucket scoped to `{user_id}/*`)
- **Read-Aloud (TTS):** Dual-language English (`en`) & Urdu (`ur`) MP3 streaming via `POST /api/tts`

## Project Structure

```text
Rx_Analyzer/
├── .env.example
├── .gitignore
├── next.config.ts
├── package.json
├── tsconfig.json
├── supabase/
│   └── schema.sql                       # Tables, RLS policies & private storage bucket
└── src/
    ├── middleware.ts                    # Supabase SSR session refresh
    ├── data/
    │   └── interactions.json            # Drug aliases & interaction rules
    ├── lib/
    │   ├── api.ts                       # Typed client calling relative /api/* paths
    │   ├── gemini.ts                    # Gemini Vision + Zod extraction
    │   ├── safety.ts                    # Allergy, duplicate & interaction checks
    │   ├── types.ts                     # Shared TypeScript interfaces
    │   └── supabase/
    │       ├── client.ts                # Browser Supabase client (@supabase/ssr)
    │       └── server.ts                # Cookie-backed server & storage clients
    ├── components/
    │   ├── AudioPlayer.tsx
    │   ├── ConfidenceBadge.tsx
    │   ├── MedicineCard.tsx
    │   ├── Navbar.tsx
    │   ├── ProtectedRoute.tsx
    │   └── SafetyBanner.tsx
    └── app/
        ├── globals.css
        ├── layout.tsx
        ├── page.tsx                     # Scan / Upload & Saved Allergies (/)
        ├── login/page.tsx               # Auth Login (/login)
        ├── signup/page.tsx              # Auth Signup (/signup)
        ├── results/[id]/page.tsx        # Results, Badges & Inline Listen (/results/[id])
        ├── listen/[id]/page.tsx         # Dual-Language Listen & Translate (/listen/[id])
        ├── reminders/[id]/page.tsx      # Dose Reminders & Progress (/reminders/[id])
        ├── history/page.tsx             # Private History Portal (/history)
        └── api/
            ├── analyze/route.ts         # POST /api/analyze
            ├── prescriptions/route.ts   # GET /api/prescriptions
            ├── prescriptions/[id]/route.ts # GET & DELETE /api/prescriptions/[id]
            ├── tts/route.ts             # POST /api/tts
            ├── check-safety/route.ts    # POST /api/check-safety
            ├── allergies/route.ts       # GET & POST /api/allergies
            ├── allergies/[id]/route.ts  # DELETE /api/allergies/[id]
            ├── config-status/route.ts   # GET /api/config-status
            └── health/route.ts          # GET /api/health
```

## Setup & Deployment

### 1. Supabase Setup
1. Open your Supabase project → **SQL Editor → New query**, paste [schema.sql](supabase/schema.sql), and click **Run**.
2. Under **Authentication → Providers**, ensure **Email** is enabled.

### 2. Local Development
```bash
cp .env.example .env   # Fill in GEMINI_API_KEY, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
npm install
npm run dev
```
Open `http://localhost:3000`.

### 3. Deploy as One Project on Vercel
1. Import this repository (`M-isbah234/Rx_Analyzer`) in **Vercel → Add New → Project** (Root Directory: `./`).
2. Add the 4 environment variables (`GEMINI_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) in **Project Settings → Environment Variables**.
3. Click **Deploy**.
