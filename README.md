# BCBA Talent Intelligence & Interview Copilot

Full-stack healthcare recruiting platform built for hiring **Board Certified Behavior Analysts (BCBAs)** across **Rhode Island and Massachusetts**.

## Quick Start

```bash
cd bcba-talent-copilot
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The local SQLite database (`data/aba-talent.db`) is created and pre-seeded automatically on first run with 25 anonymized historical BCBAs and 8 RI/MA pipeline candidates.

### Optional: Enable Live Gemini AI Mode

By default, the app runs in **Demo Mode** (deterministic fallback) so every AI workflow works reliably with zero API key setup. To enable **Live AI** mode using Google Gemini (`@google/genai`):

1. Copy `.env.local.example` to `.env.local`:
   ```bash
   cp .env.local.example .env.local
   ```
2. Set your API key in `.env.local`:
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   ```
3. Restart `npm run dev`. The top navigation bar status pill will automatically switch from **Demo Mode** to **Live AI**.

## Core Workflow

- **Overview (`/`)** — Executive summary, projected annual ROI, 4-step walkthrough, and top candidates ready for interview.
- **1. Find BCBAs (`/sourcing`)** — Live CMS NPPES v2.1 API search (`taxonomy_description=Behavior Analyst`, RI/MA) with 4 corridor presets, one-click deduplicated import, CSV/JSON upload (RIDOH/MA LABA/Indeed/LinkedIn), license verification, and a slide-over Credential & Payer-Readiness Drawer.
- **2. ROI & Scoring (`/benchmarks`)** — Interactive CFO Hiring & Retention ROI Calculator, 3 auto-computed historical insights, 4 one-click scoring strategy presets with live deltas, editable EEOC-safe weight sliders, and Recharts analytics across 25 anonymized historical BCBAs.
- **3. Outreach (`/outreach`)** — Angle-based Email, LinkedIn DM, and Opt-In SMS generation, authentic Gmail/LinkedIn preview frames, Human-in-the-Loop approval queue, daily send-rate cap, CAN-SPAM footer, and an interactive Confidential Questionnaire preview modal.
- **4. Interview (`/interviews/[id]`)** — Pre-Interview 9-question tailored guide, Live Interview split-screen with Web Speech dictation + simulated live stream + real-time 5-pillar Coaching HUD & tagged follow-up probes, and a printable 1-page Executive Partner Decision Memo with EEOC recruiter override audit trail.
