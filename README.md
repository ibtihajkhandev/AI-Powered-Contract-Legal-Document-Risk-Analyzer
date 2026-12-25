# Contract Risk Analyzer

A full-stack web application that analyzes legal contracts (**PDF**, **DOCX**, **TXT**), identifies potential risks with severity-weighted scoring, answers natural-language questions using semantic search (**RAG**), and exports formatted **PDF** and **DOCX** reports.

Built with **Angular 21**, **Express 5**, **Firebase Authentication**, **Cloud Firestore**, and **Google Gemini**.
<img width="1353" height="683" alt="Screenshot 2026-12-25 204750" src="https://github.com/user-attachments/assets/22fa5f64-65ec-4c45-8227-126863fa6bb7" />

<img width="1364" height="681" alt="Screenshot 2026-12-25 204947" src="https://github.com/user-attachments/assets/4cf9e77d-3e0c-4ca3-8791-1e250feb6263" />


---

## Features

- **Authentication with Role-Based Access & Password Reset**
  - Sign in with **Google** or **Email & Password**, **Create Account**, and reset forgotten passwords via **Forgot password?** (Firebase Authentication).
  - Automatic **email verification** prompt and resend/refresh controls for new email/password accounts before cloud Firestore writes.
  - Choose **User Access** or **Admin Access** on the sign-in screen (admin access enforced server-side via Firestore security rules).
  - Verified admins can switch between User and Admin modes directly from the sidebar.
- **Light & Dark Theme**
  - Toggle between a crisp **Light** theme and a high-contrast, easy-to-read **Dark** theme from the header on both sign-in and workspace views (saved in `localStorage` with zero reload flash and system-preference fallback).
- **Contract Analysis & Risk Scoring**
  - Extracts text from `.pdf`, `.docx`, and `.txt` files (up to 20 MB).
  - Extracts contract type, parties involved, effective/expiry dates, payment terms, renewal, confidentiality, termination clauses, and responsibilities.
  - Flags missing clauses, high-risk conditions, ambiguous statements, unusual payment terms, and legal red flags with severity (`Low`, `Medium`, `High`) and confidence scores (`0–100`).
  - Computes a weighted overall risk score (`Low = 1`, `Medium = 2`, `High = 3`).
  - Generates an executive summary covering key obligations, important dates, clauses, and recommended actions.
- **Ask Document (Semantic Search / RAG)**
  - Splits contracts into overlapping chunks, embeds chunks in parallel batches with `gemini-embedding-2` (with in-memory caching and request deduplication), retrieves top matches via cosine similarity, and answers questions strictly from the retrieved excerpts.
- **Persistent Workspace State**
  - Switching between **Analyze Contract**, **Ask Document**, **Dashboard**, **History**, and **Reports** preserves your uploaded file, in-progress analysis, question draft, loading status, answers, and selected report contract.
- **Insights Dashboard & History**
  - Aggregated metrics from Firestore: contracts analyzed, average risk score, high-risk count, and frequently detected risk types.
  - Filter saved contracts by filename, type, or risk level; re-open full analysis or delete documents.
- **PDF & DOCX Report Export**
  - Streams downloadable PDF (`pdfkit`) and Word DOCX (`docx`) reports containing the executive summary, contract details, risk assessment, and recommended actions.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Angular 21 (zoneless, standalone components, signals, Reactive Forms), Tailwind CSS v4 |
| Backend | Node.js 22+, Express 5, Angular SSR (`@angular/ssr`) |
| AI & Embeddings | Google Gemini (`@google/genai`) |
| Auth & Database | Firebase Authentication (Google + Email/Password + Password Reset) & Cloud Firestore |
| Document Parsing | `unpdf` (PDF), `mammoth` (DOCX), UTF-8 (TXT) |
| Report Export | `pdfkit` (PDF), `docx` (Word) |

---

## Architecture

```mermaid
flowchart TD
    U["User (Browser)"] --> NG["Angular 21 App"]
    NG --> Auth["Firebase Auth\n(Google & Email/Password)"]
    NG --> FS["Cloud Firestore\n(/users, /contracts, /admins)"]

    NG --> API["Express Server (/api/*)"]
    API --> Analyze["POST /api/analyze\nExtract + Analyze + Risk Score + Summary"]
    API --> Search["POST /api/search\nBatched Embeddings + RAG"]
    API --> Export["POST /api/reports/export\nPDF / DOCX Report Generator"]

    Analyze --> Gemini["Google Gemini API"]
    Search --> Gemini
```

---

## Project Structure

```text
├── api/
│   └── index.ts                     # Vercel serverless Express entry (/api/*)
├── public/
│   ├── favicon.ico                  # Browser ICO favicon
│   └── favicon.svg                  # Scalable brand SVG favicon
├── src/
│   ├── app/
│   │   ├── components/
│   │   │   ├── analyze-panel.ts     # Upload & analysis results view
│   │   │   ├── search-panel.ts      # Ask Document (semantic RAG search)
│   │   │   ├── dashboard-panel.ts   # KPIs & risk breakdown charts
│   │   │   ├── history-panel.ts     # Searchable contract history table
│   │   │   ├── reports-panel.ts     # PDF / DOCX export panel
│   │   │   └── admin-panel.ts       # Admin overview & processing log
│   │   ├── services/
│   │   │   ├── api.ts               # Backend API HTTP client
│   │   │   ├── firebase-store.ts    # Firebase Auth, Firestore & persisted UI state
│   │   │   └── theme.ts             # Light / Dark theme state & persistence
│   │   └── app.ts                   # Shell layout, auth forms & navigation
│   ├── api-router.ts                # Shared Express /api/* router (local & Vercel)
│   ├── extract.ts                   # PDF, DOCX & TXT text extraction
│   ├── gemini.ts                    # Gemini analysis, risk scoring & batched RAG
│   ├── reports.ts                   # PDF & DOCX report generators
│   ├── server.ts                    # Express server & Angular SSR host
│   ├── styles.css                   # Light/dark theme tokens & Tailwind v4 styles
│   └── types.ts                     # Shared TypeScript interfaces
├── firestore.rules                  # Firestore security rules
├── firestore.rules.test.ts          # Adversarial test specification
├── firebase-blueprint.json          # Firestore schema blueprint
├── security_spec.md                 # Security invariants & test cases
├── vercel.json                      # Vercel /api/* rewrite & 60s timeout config
├── .env.example                     # Environment variable template
└── .gitignore                       # Secret & build artifact exclusions
```

---

## Step-by-Step Setup Guide

### Prerequisites

- **Node.js** `>= 22.0.0`
- **npm** (included with Node.js)
- A **Google Gemini API key**
- A **Firebase project** with **Google Sign-In** and **Cloud Firestore** enabled

### Step 1: Clone the repository

```bash
git clone https://github.com/ibtihajkhandev/AI-Powered-Contract-Legal-Document-Risk-Analyzer.git
cd <your-repo-folder>
```

### Step 2: Install dependencies

```bash
npm install
```

### Step 3: Configure environment variables

Copy `.env.example` to `.env` and add your server-side Gemini API key:

```bash
cp .env.example .env
```

Edit `.env`:

```env
GEMINI_API_KEY=your_gemini_api_key_here
PORT=3000
```

> **Security:** Keep `GEMINI_API_KEY` only in `.env` or your host's environment variables. Never commit `.env` to GitHub (it is already listed in `.gitignore`).

### Step 4: Configure Firebase

1. Create a project in the [Firebase Console](https://console.firebase.google.com/).
2. Enable **Authentication → Sign-in method → Google** and **Email/Password**.
3. Create a **Cloud Firestore** database.
4. Update `firebase-config.json` with your Firebase web app config (`projectId`, `appId`, `apiKey`, `authDomain`, `firestoreDatabaseId`, `storageBucket`, `messagingSenderId`).
5. Under **Authentication → Settings → Authorized domains**, add `localhost` and your deployed production domain (for example, `your-app.vercel.app`).
6. Deploy the security rules:
   ```bash
   firebase deploy --only firestore:rules
   ```

### Step 5: Grant yourself Admin Access (optional)

Admin access is controlled strictly by **Firebase Auth UID** (no personal email is hardcoded in the app code):

1. Sign in to the app once with Google so your user profile is created.
2. In **Firebase Console → Authentication → Users**, copy your **User UID**.
3. In **Cloud Firestore**:
   - Create a collection named `admins` and add a document whose ID is your **User UID** (e.g. `{ "active": true }`).
   - Open `users/{your-uid}` and set `role` to `"admin"`.
4. Refresh the app and sign in using **Admin Access**.

### Step 6: Run the app locally

```bash
npm run dev
```

Open **`http://localhost:3000`** in your browser, select **User Access** or **Admin Access**, and sign in with Google.

### Step 7: Build, lint, and run for production

```bash
npm run lint                  # Type-check TypeScript
npx eslint firestore.rules    # Lint Firestore security rules
npm run build                 # Production build
npm start                     # Start production Express + Angular SSR server
```

---

## API Endpoints

| Method | Route | Description |
|---|---|---|
| `GET` | `/api/health` | Lightweight backend health check returning `{ "ok": true }`. |
| `POST` | `/api/analyze` | Accepts multipart `file` (`.pdf`, `.docx`, `.txt`, max 20 MB; ~4.5 MB on Vercel Serverless Functions). Returns extracted clauses, risks, weighted risk score, summary, and text excerpt. |
| `POST` | `/api/search` | Runs batched semantic search (RAG) against a contract (`contractId`, `rawText`, `query`) and returns an answer with matched excerpts. |
| `POST` | `/api/reports/export` | Generates and streams a downloadable PDF or DOCX report for a contract record. |

---

## Deployment Notes

- **Node Server Hosts (Render, Railway, Cloud Run, Fly.io):** Works out of the box using `npm run build` and `npm start`. Set `GEMINI_API_KEY` in the platform's environment variables and add your deployed domain to Firebase Auth **Authorized domains**.
- **Vercel:** Pre-configured with `vercel.json` and `api/index.ts` (reusing `src/api-router.ts` with a 60s function timeout). Add `GEMINI_API_KEY` in **Project Settings → Environment Variables**, add your `*.vercel.app` domain to Firebase Auth **Authorized domains**, and verify deployment at `/api/health`. *(Note: Vercel Serverless Functions limit request body size to ~4.5 MB.)*

---

## Security & Privacy

- **Server-Side API Key:** All Gemini API calls run exclusively inside the Express backend using `process.env.GEMINI_API_KEY`; the key is never sent to the browser.
- **Git Protection (`.gitignore`):** `.env`, private keys, Firebase service-account JSONs, emulator logs, `node_modules/`, and build artifacts are excluded from version control. *(Note: `firebase-config.json` contains only public Firebase web client identifiers, not a private secret key.)*
- **Strict Firestore Rules (`firestore.rules`):** Global default-deny fallback, owner-only contract access, verified-email requirement for writes, bounded string/array validation, immutable IDs/ownership/timestamps, and UID-based admin checks.
- **Input & Response Hardening:** Upload size limit (20 MB), sanitized download filenames, bounded search payloads, and `X-Content-Type-Options: nosniff` on API routes.
- Before deploying broadly, always review and tailor `firestore.rules` (and replace any hardcoded UIDs with `/admins/{uid}` documents in your own Firebase project).

---

## Disclaimer

This application provides automated AI-assisted document analysis for informational and productivity purposes only. It does **not** constitute legal advice. Always consult a qualified attorney before signing or relying on any legal agreement.
