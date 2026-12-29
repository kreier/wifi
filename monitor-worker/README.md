# `wifi-d1-monitor` — Standalone D1 Daily Utilization Monitor

A separate, lightweight Cloudflare Worker that records daily `rows_read`, `rows_written`, `read_queries`, `write_queries`, and `database_size_bytes` for `wifi-mon-db` into the `d1_usage_daily` table via Cloudflare's GraphQL Analytics API (`d1AnalyticsAdaptiveGroups` + `d1StorageAdaptiveGroups`).

This README also serves as the reference guide for porting the same dashboard UI to sister D1 monitors (such as `https://d1-monitor.dhsp.workers.dev/`).

## One-Time Setup

1. Create a minimal **read-only** Cloudflare API Token at **Cloudflare Dashboard → My Profile → API Tokens → Create Token → Custom Token**:
   - Permission: **Account → Account Analytics → Read**
   - Account Resources: Include your account
2. Store secrets on the monitor Worker:
   ```bash
   cd monitor-worker
   npx wrangler secret put CF_API_TOKEN
   npx wrangler secret put MONITOR_SECRET   # required (fail-closed) for POST /api/collect and POST /api/note
   ```
3. Backfill up to 31 days of historic daily reads & writes:
   ```bash
   curl -X POST "https://wifi-d1-monitor.kreier.workers.dev/api/collect?days=30" \
     -H "Authorization: Bearer <MONITOR_SECRET>"
   ```
4. Tag a release/change date to measure before/after impact:
   ```bash
   curl -X POST "https://wifi-d1-monitor.kreier.workers.dev/api/note" \
     -H "Authorization: Bearer <MONITOR_SECRET>" \
     -H "Content-Type: application/json" \
     -d '{"date":"2026-12-29","note":"WITHOUT ROWID & lazy cache"}'
   ```
   *(Keep notes short — e.g. 3–6 words — so table rows stay compact.)*

## Viewing Usage

- Web dashboard: `https://wifi-d1-monitor.kreier.workers.dev/`
- JSON API: `https://wifi-d1-monitor.kreier.workers.dev/api/history?days=90`

## Dashboard UI Design Reference (Porting to Another Worker)

All UI logic lives inline inside `renderHtml()` in [`src/index.ts`](src/index.ts) with zero external CDN dependencies. To replicate it on another D1 monitor (e.g. `d1-monitor.dhsp.workers.dev`), reuse these pieces:

### 1. Query Limit & Safe Data Embedding
- Query `ORDER BY date DESC LIMIT 365` in `GET /`.
- Reverse into chronological order and embed inside `<script type="application/json" id="d1-rows">` with `<` escaped as `\u003c` (prevents XSS via `note`).

### 2. KPI Summary Strip
- Show 4 cards: **Latest Full Day Reads**, **Latest Full Day Writes** (`% of 100k`), **7-Day Avg (R / W)**, and **Database Size**.
- Skip partial post-midnight snapshots when picking the latest full day: if `rows[0].write_queries < 200 && rows[1].write_queries >= 200`, use `rows[1]`.

### 3. Zero-Scroll Responsive Chart (Option A)
- **Toolbar controls** (persisted in `localStorage` under `d1mon_range` / `d1mon_metric`):
  - Range: `14d` | `30d` *(default)* | `All`
  - Metric: `Both` *(default)* | `Reads` | `Writes` | `DB Size`
- **Auto-bucketing** keeps bar count ≤ ~30 with no horizontal scroll:
  - `≤ 31` days → `1`-day bars
  - `32–62` days → `2`-day avg
  - `63–93` days → `3`-day avg
  - `94–210` days → `7`-day avg
  - `> 210` days → `14`-day avg
- **CSS rules preventing horizontal overflow**:
  - `.plot { display:flex; align-items:flex-end; gap:clamp(2px, 0.4vw, 6px); width:100%; overflow:hidden; }`
  - `.bar-col { flex:1 1 0; min-width:0; }` *(never set a fixed `min-width` like `26px`)*
  - `.bar { width:44%; max-width:14px; min-width:2px; }` (`.bar.single { width:72%; max-width:24px; }`)
- **Axis & annotations**:
  - Y-axis gridlines at `0%`, `50%`, `100%` of scale (`Reads`/`Writes`/`DB Size` show real units; `Both` shows `0` / `50%` / `100%`).
  - In `Writes` mode, draw a dashed red `100k limit` line whenever `maxW >= WRITE_LIMIT * 0.45` (move label to `top: 2px` when `bottomPct > 86` so it never clips).
  - Auto-space X-axis labels via `tickStep = Math.ceil(buckets.length / maxTicks)` (`5` ticks on `< 560px`, `9` on desktop).
  - Render a small blue `.note-dot` above any bucket containing a release/note.
  - Hover/click tooltip displays exact date or bucket range, Reads/Writes + `% of limit`, avg queries, DB size, peak day (when bucketed), and notes.

### 4. Table Formatting Rules
Prevent long release notes from squeezing numeric columns like `DB Size` (`127.19` / `MB`):
```css
th { vertical-align: bottom; white-space: nowrap; }
.th-sub { display: block; font-size: 0.64rem; font-weight: 500; text-transform: none; letter-spacing: 0; color: var(--muted); opacity: 0.85; margin-top: 2px; }
td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
td.note-cell { max-width: 240px; }
.note-tag { display: inline-block; max-width: 100%; padding: 2px 8px; border-radius: 6px; font-size: 0.76rem; line-height: 1.35; white-space: normal; overflow-wrap: anywhere; }
```
Stack percentage sublabels directly under the column headers:
```html
<th class="num">Rows Read<span class="th-sub">(% of 5M)</span></th>
<th class="num">Rows Written<span class="th-sub">(% of 100k)</span></th>
```
Render the latest 60 rows initially with a `"Show all N rows"` button when more rows exist.

### 5. Checklist to Adapt for Another Worker
1. Update `wrangler.toml`: `name`, `account_id`, `CF_ACCOUNT_ID`, `D1_DATABASE_ID`, and `[[d1_databases]]` binding.
2. Update page title, DB name subtitle, and setup alert curl URL in `renderHtml()`.
3. Update `localStorage` keys if hosting multiple monitors on the same origin (otherwise `d1mon_range` / `d1mon_metric` are already isolated per `*.workers.dev` subdomain).
4. Set `CF_API_TOKEN` and `MONITOR_SECRET` via `wrangler secret put`, then `npx wrangler deploy`.
5. Backfill via `POST /api/collect?days=30` with `Authorization: Bearer <MONITOR_SECRET>`.

## Pausing or Stopping Later

- **Quick pause (no redeploy):** In Cloudflare Dashboard → Workers & Pages → `wifi-d1-monitor` → Settings → Variables, change `PAUSED` to `"true"`.
- **Disable cron completely:** Comment out `[triggers]` in `wrangler.toml` and run `npm run deploy`.
- **Remove completely:** `npx wrangler delete` (historical rows in `d1_usage_daily` remain preserved in D1).
