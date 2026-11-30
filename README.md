# Kirana Wise — Voice-First Inventory, Billing & Reports

**Live App:** [https://kiranawise.arpits.online](https://kiranawise.arpits.online)

A Hindi, Hinglish, and English voice-first point-of-sale (POS), inventory, and analytics assistant built for small kirana shops and family-run businesses in India.

> **Runs out of the box with zero API keys required** — starts with 91 pre-seeded products and 17 historical bills across 14 days. For AI voice & command features, either set `GEMINI_API_KEY` in `.env` or click **🔑 API Key** in the top-right header to **Bring Your Own Key** in your browser.

---

## Quick Start with Docker Compose (Recommended for Evaluation)

```bash
docker compose up --build
```

Open **http://localhost:3000**.

* No `.env` file or secret keys are needed to boot and explore the full UI (Counter, Inventory, Sales, and 14-day Reports).
* SQLite data persists in the `shop-data` Docker volume (`/app/data/shop.sqlite`).
* An empty database automatically seeds 91 sample products and 17 historical receipts on startup.

---

## Run Locally (Node.js 24+)

```bash
npm ci
npm run dev
```

Open **http://127.0.0.1:5173** (Vite dev server + SQLite API).

For a production build:

```bash
npm run build
npm start
```

Run unit tests:

```bash
npm test
```

---

## Environment Variables (`.env.example`)

Copy `.env.example` to `.env` if you want server-side keys, or use the in-app **🔑 API Key** button (stored only in your browser's `localStorage`):

| Variable | Required? | Description |
|---|---|---|
| `GEMINI_API_KEY` | Optional (for AI voice) | Google AI Studio key for Gemini Live, command interpretation, and TTS. |
| `GEMINI_MODEL` | Optional | Single-command model (default: `gemini-3.1-flash-lite`). |
| `GEMINI_LIVE_MODEL` | Optional | Live WebSocket model (default: `gemini-3.8-live`). |
| `SARVAM_API_KEY` | Optional | Enables Sarvam `saaras:v4` Hindi/Hinglish STT and `bulbul:v2` natural TTS. |
| `COLAB_OPENAI_URL` | Optional | OpenAI-compatible `/v1` base URL (e.g., Colab + Ollama + `trycloudflare.com`) for **Custom Runtime (OpenAI)**. Can also be set in the browser **🔑 API Key** modal. |
| `COLAB_MODEL` | Optional | Model name for Custom Runtime (default: `qwen2.5:7b`; must support OpenAI tool/function calling). |
| `PORT` / `HOST` | Optional | Server port/host (defaults: `3000` / `127.0.0.1`, or `0.0.0.0` in Docker/cloud). |

---

## Key Features (Click **Features & Guide** in App Header)

* 🎙️ **Full AI Live Mode (`Right Ctrl`):** Hands-free real-time Hindi/Hinglish voice conversation with silence VAD optimization, **Pause/Resume** (single tap `Right Ctrl`, double-tap to end), and automatic screen switching.
* ⚡ **Single-Command Mic (`Right Alt`) & Wispr Flow:** 1-hop local catalog pre-matching (with Devanagari transliteration), 1.5s auto-send on silence, and an always-visible **Wispr Flow** dictation bar.
* 🏷️ **Per-Item & Overall Bill Discounts:** Ask *"Cheeni ₹42/kg laga do"*, *"10% discount de do"*, or *"Total pe ₹10 kam kar do"*—the AI calls `apply_discount` to calculate exact paise/rupee totals without mutating catalog shelf prices.
* 🗣️ **Shop-Specific Spoken Nicknames:** Teach local aliases (*"Red Label Tea ka nickname lal wala rakh do"*) saved in SQLite—next time say *"Do lal wala"*.
* 📦 **Hands-Free Inventory & Low-Stock Alerts:** Add products, edit prices/nicknames, receive stock, and query low-stock items via voice or non-blocking slide-over drawers.
* 🧾 **Printable & WhatsApp Receipts:** Say *"Receipt print karo"* or inspect itemized bills in **Sales** to print or share on WhatsApp.
* 📊 **14-Day Reports & Generative UI Cards:** KPI cards, 14-day SVG revenue trend, brand share, top products, and inline visual cards for AI queries.
* 🔑 **Bring Your Own Key (BYOK):** Works out of the box with 91 seeded products & 17 historical bills; paste your Gemini key in **🔑 API Key** (stored in browser `localStorage` only).

---

## Core Flow to Test

1. **Counter (Voice, Live Mode & Wispr Flow):**
   * Press **Start Full AI Live Mode**, **Tap to speak** (or press **Right Alt**), or dictate with **Wispr Flow** into the command bar.
   * Try: *"Dedh kilo atta aur 2 Amul Taaza 500 ml"* → *"Nahi, doodh ek hi"* → *"Bill save karo"*.
   * Single-command mic includes **Auto-send after 1.5s silence** and 1-hop local catalog pre-matching with live latency readout (`⚡ ms`).
2. **Inventory & Spoken Nickname Dictionary:**
   * Switch to **Inventory** (or ask by voice: *"Kya kam stock hai?"*).
   * Add/edit products in a non-blocking slide-over drawer, receive stock, or teach custom shop nicknames (e.g., *"Red Label Tea ka nickname lal wala rakh do"* → next time say *"Do lal wala"*).
3. **Sales & Printable / WhatsApp Receipts:**
   * Open **Sales** to inspect itemized receipts, **Print receipt**, or **Share on WhatsApp**.
4. **Reports & Analytics:**
   * Open **Reports** (or ask *"Aaj kitni sale hui?"*) to view KPI cards, 14-day revenue trend SVG chart, brand revenue share, top-selling products, and low-stock watchlist.

---

## Built With Wispr Flow

Requirements, iterative architecture prompts, Hindi/Hinglish test phrases, and documentation were dictated using **Wispr Flow**, and the app's command bar supports direct Wispr Flow voice-to-text dictation alongside Gemini Live and Sarvam STT.
