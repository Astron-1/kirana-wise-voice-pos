# Kirana Counter — Developer & Agent Reference

> Internal architecture and tool-calling reference for developers and AI coding agents.  
> For public setup and hackathon demo instructions, see `README.md`. For hackathon submission tracking, see `requirement.md`.

---

## 1. System Overview

Kirana Counter is a Hindi / Hinglish / English voice-first POS, inventory, sales, and reporting web app built with:
- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`, and `shadcn/ui`-style components in `src/components/ui/`.
- **Backend:** Node.js 24 (`http`, `node:sqlite` `DatabaseSync`), zero external runtime dependencies on the server.
- **Containers:** `Dockerfile` + `compose.yaml` (runs `node server.mjs` on port `3000` with persistent volume `shop-data:/app/data`).

---

## 2. File & Module Map

### Backend (Root `.mjs` Modules)
| File | Responsibility |
|---|---|
| `server.mjs` | HTTP server, static `dist/` serving, Vite dev middleware (`--dev`), auto-seeding when DB has 0 products, and JSON API routes (`/api/shop`, `/api/sales`, `/api/reports`, `/api/products`, `/api/products/:id`, `/api/receipts`, `/api/live-session`, `/api/command`, `/api/tts`). |
| `ledger.mjs` | SQLite schema (`products`, `sales`), integer paise pricing, grams-based `kg` stock, atomic `sale()` with idempotency by bill ID, `receive()`, `product()`, `updateProduct()`, `history()`, and `reports()` (14-day daily trend, brand breakdown, top products, low-stock watchlist). |
| `catalog.mjs` | Hindi/Hinglish/English alias dictionary (`aliasesFor`), ranked local search (`findProducts`), matching/checkout prompt guides, and shared Gemini function declarations. |
| `providers.mjs` | `liveSession()` (ephemeral token), `transcribeAudio()` (modular STT router for Sarvam `saaras:v4`, Gemini audio, and future `whisper.cpp`), `synthesizeSpeech()` (Sarvam Bulbul TTS / Gemini TTS), and `interpret()` (single-command tool-calling loop returning `action`, `view`, `uiCard`, and `shop`). |
| `seed.mjs` | `seedShop(shop)` — idempotently seeds 91 sample products + 17 historical bills across the last 14 days. |

### Frontend (`src/`)
| File | Responsibility |
|---|---|
| `src/main.tsx` | Top-level app state, `Right Alt` global hotkey (`AltRight`), `note()` audio playback (`/api/tts` with `speechSynthesis` fallback), cross-tab routing, and Live/command callbacks. |
| `src/conversation.ts` | Gemini Live WebSocket client (`16 kHz` PCM mic streaming, RMS silence VAD gate after `1.2s`, `pause()`/`resume()`, `Aoede` voice output, tool execution, and `navigate_view`). |
| `src/record.ts` | Single-command 25s max WAV recorder + provisional browser `SpeechRecognition` (`hi-IN`). |
| `src/types.ts` | Shared TypeScript types (`Product`, `DraftBill`, `ReportsData`, `GenerativeCard`, `ToolActivity`, etc.). |
| `src/lib/api.ts`, `format.ts`, `utils.ts` | Fetch wrapper, `₹` currency/quantity formatters, and Tailwind `cn()` helper. |
| `src/components/Header.tsx` | Sticky navigation bar (`Counter`, `Inventory`, `Sales`, `Reports`), today's sales total, speech engine selector, sound toggle. |
| `src/components/VoicePanel.tsx` | View-aware voice control (centered hero on `Counter`, compact bar on other tabs), animated `SoundWave`, Wispr Flow dictation input, `Right Alt` hint, and clearable output area. |
| `src/components/GenerativeCardView.tsx` | Inline visual cards for AI responses (`sales_summary`, `recent_bills`, `low_stock`, `stock_lookup`, `inventory_updated`). |
| `src/components/CatalogPanel.tsx` & `BillPanel.tsx` | Searchable/paginated product tiles and sticky draft bill with `Undo`, inline quantity edit, and checkout confirmation. |
| `src/components/InventoryView.tsx` | Single-row paginated inventory table with non-blocking slide-over drawers (`Dialog mode="sheet"`) for Add, Edit, and Receive Stock. |
| `src/components/SalesView.tsx` | Paginated saved bills list with search and rich itemized receipt modal (`Dialog mode="modal"`). |
| `src/components/ReportsView.tsx` | 4 KPI cards, 14-day SVG revenue trend chart, brand/category share bar, top-selling products, and low-stock watchlist. |

---

## 3. AI Tool Declarations & Handlers

| Tool Name | Declared In | Handled In | Purpose |
|---|---|---|---|
| `find_products` | `catalog.mjs` (`lookupTool`) | `providers.mjs` & `src/conversation.ts` | Search catalog by Hindi/Hinglish/English name, brand, or pack size. |
| `get_sales_summary` | `catalog.mjs` (`salesSummaryTool`) | `providers.mjs` & `src/conversation.ts` | Fetch today/7d/30d revenue, 14-day trend, brand share, and top items; renders `sales_summary` card. |
| `get_recent_bills` | `catalog.mjs` (`recentBillsTool`) | `providers.mjs` & `src/conversation.ts` | Fetch recent saved bills; renders `recent_bills` card. |
| `get_low_stock` | `catalog.mjs` (`lowStockTool`) | `providers.mjs` & `src/conversation.ts` | List products at `<= 5` units; renders `low_stock` card. |
| `add_product` | `catalog.mjs` (`addProductTool`) | `providers.mjs` (`server.mjs`) & `src/conversation.ts` | Create a new product in SQLite and refresh UI. |
| `receive_stock` | `catalog.mjs` (`receiveStockTool`) | `providers.mjs` (`server.mjs`) & `src/conversation.ts` | Add incoming stock to an existing product ID. |
| `update_product` | `catalog.mjs` (`updateProductTool`) | `providers.mjs` (`server.mjs`) & `src/conversation.ts` | Edit product name, brand, unit, price, or stock in SQLite. |
| `counter_action` | `providers.mjs` | `src/main.tsx` (`command()`) | Single-command final response (`action`, optional `view`, `lines`, `receipt`, `product`, `reply`). |
| `update_bill` | `src/conversation.ts` | `src/main.tsx` (`revise()`) | Replace draft bill lines in Live mode and switch to `Counter`. |
| `checkout` | `src/conversation.ts` | `src/main.tsx` (`checkout()`) | Save, finish, start new bill, discard, or keep editing. |
| `navigate_view` | `src/conversation.ts` | `src/main.tsx` (`setTab()`) | Switch active tab (`Counter`, `Inventory`, `Sales`, `Reports`) in Live mode. |

---

## 4. Environment Variables (Server-Side Only)
All provider keys stay on the server (`.env` or `compose.yaml`); the browser only receives a single-use ephemeral token from `POST /api/live-session`.
- `GEMINI_API_KEY` — Required for Gemini Live, command interpretation, and Gemini TTS fallback.
- `GEMINI_MODEL` — Single-command model (default: `gemini-3.1-flash-lite`).
- `GEMINI_LIVE_MODEL` — Live WebSocket model (default: `gemini-3.8-live`).
- `GEMINI_TTS_MODEL` — Optional TTS model (default: `gemini-2.5-flash-preview-tts`).
- `SARVAM_API_KEY` — Optional; enables Sarvam `saaras:v4` STT and `bulbul:v2` natural TTS.
- `DATA_DIR` — SQLite directory (default: `data`).
- `PORT` / `HOST` — Server bind settings (defaults: `3000` / `127.0.0.1`, `0.0.0.0` in Docker).

---

## 5. Planned Future Extensions
- Local `whisper.cpp` CPU STT branch inside `transcribeAudio()` in `providers.mjs`.
- Shop-specific spoken alias dictionary (*"lal wala"* -> specific tea packet).
- Confirmed post-sale adjustments for already-saved bills.
