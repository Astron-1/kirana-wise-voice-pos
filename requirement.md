# Hackathon Requirements & Alignment — Wispr x Scaler Round 2

## Deadlines & Submission Checklist
> **Safe target deadline:** **29 November 2026** (Round 2 dashboard states "Closes 29 Nov"; email states 30 Nov 11:59 PM — aim to finish and submit by **29 Nov**).

**Scoring:** `90%` Build evaluation + `10%` Round 1 score.

### Required Deliverables
1. **Public GitHub Repo (Docker Compose ready)**
   - `docker compose up` must start the app with **no extra steps**.
   - List all environment variables and API keys in `README.md` (`.env.example`).
2. **Video Walkthrough (Public YouTube link, ≤ 3 minutes)**
   - Show the working prototype and core voice-first flow end to end.
3. **Idea Deck (Investment-style)**
   - Problem & solution (must match what the code actually does)
   - Addressable market (small businesses / kirana / home businesses in Tier-3/4 India & villages)
   - Downstream dependencies (voice providers, models, APIs: Gemini Live, Gemini Flash-Lite, Sarvam Saaras v4, Wispr Flow, future `whisper.cpp` local option)
   - Go-to-market plan
4. **Short Note on Wispr Flow Usage**
   - How Wispr Flow was used to dictate requirements, prompt AI coding tools, test commands, and write the README/deck.
5. **Round 1 Relationship**
   - Declare that this **extends the Round 1 idea** (voice-first small business & kirana assistant for Tier-3/village India, Hindi/Hinglish/Awadhi).
6. **Deployed Link (Optional)**
   - Public HTTPS URL if available.

---

## Core Product Scope (Aligned with Round 1 + Round 2)
- **Target Users:** Small shopkeepers, home bakeries, kirana stores, and family-run businesses in Tier-3/4 towns and villages speaking Hindi, Hinglish, and regional dialects (e.g., UP East Hindi / Awadhi).
- **Navigation / Core Views:**
  - **Counter (Billing + Voice):** Prominent mic / Live conversation button, real-time transcription, always-accessible Wispr Flow dictation input, itemized draft bill, instant total calculation, easy edit/revert, and confirmation before saving.
  - **Inventory:** Single-row product list with pagination/search/brand filter, quick `+Stock` receive, product add/edit, and optional photo upload.
  - **Sales (Bills / Receipts):** Paginated saved bills with detailed line-item modal/drawer inspection.
  - **Reports (Analytics):** Daily, weekly, and monthly sales totals, top-selling products, and simple visual summary (matching R1 Activity 2).
- **Agent Tool Calling (Gemini Live + Single-Command):**
  - `find_products` (Hindi/Hinglish/alias/brand/pack search)
  - `update_bill` (add, update, remove lines; loose `kg` & `₹X worth` calculations)
  - `checkout` (`save`, `finish`, `new_bill`, `discard`, `keep` with confirmation)
  - `add_product` & `receive_stock` (voice-driven inventory updates)
  - `get_sales_summary` & `get_recent_bills` (daily/weekly/monthly sales & top products)
- **Provider Abstraction:**
  - Keep backend provider routing modular (`providers.mjs` / `server/`) so `gemini`, `sarvam`, and future local `whisper.cpp` can be plugged in cleanly.

---

## Phased Build Plan

### Phase 1 — UI/UX & Modular Frontend (`shadcn/ui` + Tailwind CSS)
- Set up Tailwind CSS v4 + `shadcn/ui`-style component primitives (`Button`, `Card`, `Input`, `Badge`, `Table`, `Sheet`/drawer, `Dialog`, `Tabs`).
- Fix desktop spacing and layout; keep catalog/bill lists visible alongside non-blocking add/edit drawers and rich receipt modals.
- Always-visible Wispr Flow dictation bar alongside Live & Single-command voice controls.
- Single-row paginated Inventory table with search, brand filter, quick `+Stock`, and Edit actions.
- New **Reports** view (daily, weekly, monthly totals + top-selling products).

### Phase 2 — Modular Backend & Expanded Agent Tool Calling
- Modularize backend ledger, catalog, and provider routing (leaving clean provider interface space for future `whisper.cpp`).
- Add backend support for product updates (`PUT /api/products/:id`), sales reports (`GET /api/reports`), and recent bills.
- Expand Gemini Live & Single-Command tools: `find_products`, `update_bill`, `checkout`, `add_product`, `receive_stock`, `get_sales_summary`, `get_recent_bills`.
- Strengthen ambiguity/quantity confirmation and draft undo/revert.

### Phase 3 — Verification, Demo Prep & Future Extensions
- Verify `npm test`, `npm run build`, and `docker compose` plug-and-play configuration (`GEMINI_LIVE_MODEL`, auto-seed option).
- Real-device mobile/desktop voice testing, 3-minute demo video, and investment-style pitch deck.
- Future (post-hackathon/later): local `whisper.cpp` CPU STT provider, shop-specific spoken dictionary (*"lal wala"*), confirmed post-sale adjustments.
