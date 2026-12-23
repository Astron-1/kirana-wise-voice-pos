# Momora Voice POS — Project Status, Architecture & Roadmap

> Comprehensive reference of everything built for **Momora** (`momora.fun`), how backups & Northflank free-tier hosting work, and what optional enhancements remain for the future.

---

## 1. Completed Features

### A. Core Platform, Security & Multi-Shop Database
- **Archive of Hackathon v1:** Saved cleanly in `archives/kirana-wise-hackathon-v1.zip`.
- **Multi-Shop SQLite Schema (`ledger.mjs`):**
  - Tables: `shops`, `products`, `offers`, `orders`, `sales`, `customers`, `app_config`.
  - Default shop seeded for **Momora** with **64 official menu items & 5 combos/offers** extracted from `momora.fun/menu/`, `momora.fun/offers/`, `momora.fun/links`, and `momora.fun/llms.txt`.
- **Authentication & Rate Limiting (`auth.mjs`, `server.mjs`):**
  - Persistent 30-day `HttpOnly` HMAC-signed session cookie (`momora_session`).
  - PIN hashed with `scrypt` (configurable via `SHOP_PIN` env var or **Admin → Change Shop PIN**).
  - All `/api/*` data and AI routes require authentication (`401 AUTH_REQUIRED` for public visitors).
  - 5-attempt / 60-second login rate limiter (`429`) to prevent brute-force PIN guessing.
- **Server-Side AI Config (`AdminModal.tsx`, `server.mjs`):**
  - All API keys (`GEMINI_API_KEY`, `SARVAM_API_KEY`, `GROQ_API_KEY`, custom SLM URLs) live strictly on the server; masked previews only in Admin.
  - Switchable command provider (`Gemini`, `Sarvam + Gemini`, `Groq`, `Custom SLM / OpenAI`) and Gemini Live model directly from the Admin modal without rebuilding.

### B. Mobile-First UI/UX & Momora Theme
- **Momora Black & Yellow Theme:** `zinc-950` + `yellow-400` branding across buttons, badges, header, login, Order Book tokens, and mobile navigation.
- **Mobile-First Layout (`main.tsx`):**
  - Fixed thumb-reachable bottom navigation (`Home`, `Orders`, `Menu`, `Offers`, `Sales`) + sticky floating review-order pill.
  - **Home (`Counter`):** Glanceable **Running Orders** strip at top → **New Order / Counter** (`BillPanel`) → **Menu** (`CatalogPanel`, 12 items/page, category pills, full-name wrapping).
  - **Order Book (`OrderBookView.tsx`):** Dedicated cards view with memorable daily token numbers (`#1`, `#2`, `#3`…), `Preparing` / `Ready` filters, **tap-to-serve** per item (keeps price in total), inline `-`/`+` quantity steppers, 1-tap **Add-on** chips, **Mark All Done**, and **Pay Cash / Pay UPI**.
  - **Direct Sell:** Instant `Direct Cash` / `Direct UPI` walk-up billing alongside Order Book tickets.
  - **Cafe Menu (`InventoryView.tsx`):** Mobile cards (`< md`) + desktop table (`md+`), 1-tap **Available / Sold Out** toggle, Edit/Add drawer, and 12/page pagination.
  - **Combos & Offers (`OffersView.tsx`):** Create, edit, pause/activate, or delete combos, threshold deals, BOGO, and percent discounts.
  - **Customers (`CustomersView.tsx`):** Optional customer directory with auto-assigned `tag_id` (`C-001`…), search by name / mobile / last 2–4 digits / `tag_id`, **Edit** & **Delete** actions, 18/page pagination, and `points` column ready for future loyalty.
  - **Sales & Reports (`SalesView.tsx`, `ReportsView.tsx`):** Paginated receipts, print + WhatsApp share, 14-day SVG trend, top items, and category breakdown.

### C. Momora AI (Live Voice + Single-Command)
- **Mobile Floating Pill (`VoicePanel.tsx`):** Compact `Momora AI` Live pill + `^` expand sheet (single-command Mic, text/Wispr input, quick prompts), clear `Connecting…` spinner, pulsing active dot, and in-flow response cards that never block the bottom card.
- **Noise Suppression & Fast Turn Detection (`conversation.ts`):** WebRTC `echoCancellation`, `noiseSuppression`, `autoGainControl`, `1800 ms` trailing-silence hangover, and compact inline menu/offers cheat-sheet for fast responses.
- **Full Tool Suite (`catalog.mjs`, `providers.mjs`, `conversation.ts`):**
  - Order Book: `list_running_orders`, `create_order`, `add_to_order`, `mark_order_item_served` (single or `all=true`), `mark_order_ready` (single, `token_nos`, or `all=true`), `update_order_item`, `settle_order`, `cancel_order`
  - Menu & Offers: `find_products`, `add_product`, `update_product`, `receive_stock`, `toggle_item_availability`, `save_nickname`, `list_offers`, `apply_discount`
  - Customers: `find_customer`, `save_customer` (create or edit), `delete_customer`, `attach_customer_to_order`
  - Reports, Bills & Control: `get_sales_summary`, `get_recent_bills`, `get_low_stock`, `print_receipt`, `navigate_view`, `end_session`

### D. Free-Tier Persistence & Backups (`githubBackup.mjs`, `server.mjs`)
- **Hourly + 7-Day Compressed Local Backups:** `data/backups/hourly-latest.sqlite.gz` and `daily-YYYY-MM-DD.sqlite.gz`.
- **Automatic Private GitHub Repo Sync:** Restores `data/shop.sqlite` from `GITHUB_BACKUP_REPO` on container startup if missing, and uploads compressed snapshots on every change (works on Northflank Free plan with zero paid volumes).

---

## 2. How to Test Backups Right Now
1. **Verify Upload:** Open **Admin → Backup Now** (or create/settle an order), wait ~2–3 seconds, and check your private GitHub backup repo (`momora-backups`)—you will see a fresh commit for `momora-latest.sqlite.gz`.
2. **Verify Restore:** Run locally into a fresh temp directory:
   ```powershell
   $env:DATA_DIR="data-restore-test"; node --env-file-if-exists=.env server.mjs
   ```
   You should see `Restored data-restore-test\shop.sqlite from GitHub backup` in the terminal, and opening the app will show all your live orders, customers, and menu. (Delete `data-restore-test` afterwards.)

---

## 3. Running Production + Test Environments on Northflank (Free Plan)
1. Create two Git branches: `main` (Production) and `staging` (Test).
2. Create two Free services on Northflank: `momora-prod` (tracks `main`) and `momora-test` (tracks `staging`).
3. Use a separate Secret Group for `momora-test` with **`GITHUB_BACKUP_PATH=momora-staging.sqlite.gz`** (and a test `SHOP_PIN`), while `momora-prod` keeps `GITHUB_BACKUP_PATH=momora-latest.sqlite.gz`. Both share the same free private GitHub repo without ever overwriting each other's data.

---

## 4. Remaining / Optional Future Enhancements
- **PWA Manifest & App Icons:** Add `manifest.webmanifest` + icons so Android Chrome "Add to Home Screen" opens Momora in full-screen standalone mode.
- **Screen Wake Lock & `AudioWorklet`:** Keep the phone screen awake during rush hours and migrate `ScriptProcessorNode` in `conversation.ts` to `AudioWorklet`.
- **Loyalty Points Earning & Redemption:** Award points automatically on `sale()` / `settleOrder()` when a `customer_id` is attached and allow redeeming points as a bill discount.
- **Multi-Shop Switcher UI:** Expose a shop selector in Admin when adding a second shop (e.g., bakery).
- **Hybrid Vector Search:** Add SQLite-cached embeddings only if the menu grows past ~200+ items.
