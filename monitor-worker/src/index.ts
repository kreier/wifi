interface Env {
  DB: D1Database;
  CF_ACCOUNT_ID: string;
  D1_DATABASE_ID: string;
  PAUSED?: string;
  CF_API_TOKEN?: string;
  MONITOR_SECRET?: string;
}

interface DailyUsageRow {
  date: string;
  database_id: string;
  rows_read: number;
  rows_written: number;
  read_queries: number;
  write_queries: number;
  database_size_bytes: number | null;
  note: string | null;
  recorded_at: number;
}

const DAILY_READ_LIMIT = 5_000_000;
const DAILY_WRITE_LIMIT = 100_000;

function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function isPaused(env: Env): boolean {
  return String(env.PAUSED || "").trim().toLowerCase() === "true";
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    }
  });
}

function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  const maxLen = Math.max(ab.length, bb.length);
  let result = ab.length ^ bb.length;
  for (let i = 0; i < maxLen; i++) {
    result |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return result === 0;
}

function isAuthorized(request: Request, env: Env): boolean {
  // Fail closed: mutating endpoints require MONITOR_SECRET to be configured
  const secret = env.MONITOR_SECRET?.trim();
  if (!secret) return false;
  const auth = request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : (new URL(request.url).searchParams.get("secret") || "");
  if (!token) return false;
  return timingSafeEqual(token, secret);
}

async function fetchD1DailyMetrics(
  env: Env,
  startDate: string,
  endDate: string
): Promise<Array<{
  date: string;
  rowsRead: number;
  rowsWritten: number;
  readQueries: number;
  writeQueries: number;
  databaseSizeBytes: number | null;
}>> {
  if (!env.CF_API_TOKEN) {
    throw new Error("CF_API_TOKEN secret is not configured. Set it via: npx wrangler secret put CF_API_TOKEN");
  }

  const query = `
    query D1DailyUsage($accountId: string!, $dbId: string!, $startDate: Date!, $endDate: Date!) {
      viewer {
        accounts(filter: { accountTag: $accountId }) {
          d1AnalyticsAdaptiveGroups(
            limit: 100
            filter: {
              databaseId: $dbId
              date_geq: $startDate
              date_leq: $endDate
            }
            orderBy: [date_ASC]
          ) {
            dimensions {
              date
            }
            sum {
              readQueries
              writeQueries
              rowsRead
              rowsWritten
            }
          }
          d1StorageAdaptiveGroups(
            limit: 100
            filter: {
              databaseId: $dbId
              date_geq: $startDate
              date_leq: $endDate
            }
            orderBy: [date_ASC]
          ) {
            dimensions {
              date
            }
            max {
              databaseSizeBytes
            }
          }
        }
      }
    }
  `;

  const resp = await fetch("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${env.CF_API_TOKEN}`
    },
    body: JSON.stringify({
      query,
      variables: {
        accountId: env.CF_ACCOUNT_ID,
        dbId: env.D1_DATABASE_ID,
        startDate,
        endDate
      }
    })
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Cloudflare GraphQL API returned HTTP ${resp.status}: ${text}`);
  }

  const json = await resp.json() as any;
  if (Array.isArray(json.errors) && json.errors.length > 0) {
    throw new Error(`Cloudflare GraphQL errors: ${JSON.stringify(json.errors)}`);
  }

  const acct = json?.data?.viewer?.accounts?.[0];
  const groups = acct?.d1AnalyticsAdaptiveGroups || [];
  const storageGroups = acct?.d1StorageAdaptiveGroups || [];
  const sizeByDate = new Map<string, number>();
  for (const s of storageGroups) {
    const dt = String(s?.dimensions?.date || "");
    if (/^\d{4}-\d{2}-\d{2}$/.test(dt) && s?.max?.databaseSizeBytes != null) {
      sizeByDate.set(dt, Number(s.max.databaseSizeBytes));
    }
  }

  return groups.map((g: any) => {
    const date = String(g?.dimensions?.date || "");
    return {
      date,
      rowsRead: Number(g?.sum?.rowsRead || 0),
      rowsWritten: Number(g?.sum?.rowsWritten || 0),
      readQueries: Number(g?.sum?.readQueries || 0),
      writeQueries: Number(g?.sum?.writeQueries || 0),
      databaseSizeBytes: sizeByDate.has(date) ? sizeByDate.get(date)! : null
    };
  }).filter((r: any) => /^\d{4}-\d{2}-\d{2}$/.test(r.date));
}

async function ensureTableExists(env: Env): Promise<void> {
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS d1_usage_daily (
      date TEXT PRIMARY KEY,
      database_id TEXT NOT NULL,
      rows_read INTEGER NOT NULL DEFAULT 0,
      rows_written INTEGER NOT NULL DEFAULT 0,
      read_queries INTEGER NOT NULL DEFAULT 0,
      write_queries INTEGER NOT NULL DEFAULT 0,
      database_size_bytes INTEGER,
      note TEXT,
      recorded_at INTEGER NOT NULL
    )
  `).run();
}

async function collectAndStoreDays(env: Env, lookbackDays: number): Promise<{
  startDate: string;
  endDate: string;
  recorded: number;
  rows: Array<{ date: string; rowsRead: number; rowsWritten: number; readQueries: number; writeQueries: number; databaseSizeBytes: number | null }>;
}> {
  await ensureTableExists(env);

  const clampedDays = Math.min(31, Math.max(1, lookbackDays));
  const now = new Date();
  const start = new Date(now.getTime() - (clampedDays - 1) * 86400 * 1000);
  const startDate = formatUtcDate(start);
  const endDate = formatUtcDate(now);

  const metrics = await fetchD1DailyMetrics(env, startDate, endDate);
  const recordedAt = Math.floor(Date.now() / 1000);

  if (metrics.length > 0) {
    const stmts = metrics.map(m =>
      env.DB.prepare(`
        INSERT INTO d1_usage_daily (
          date, database_id, rows_read, rows_written, read_queries, write_queries, database_size_bytes, recorded_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(date) DO UPDATE SET
          database_id = excluded.database_id,
          rows_read = excluded.rows_read,
          rows_written = excluded.rows_written,
          read_queries = excluded.read_queries,
          write_queries = excluded.write_queries,
          database_size_bytes = COALESCE(excluded.database_size_bytes, d1_usage_daily.database_size_bytes),
          recorded_at = excluded.recorded_at
      `).bind(
        m.date,
        env.D1_DATABASE_ID,
        m.rowsRead,
        m.rowsWritten,
        m.readQueries,
        m.writeQueries,
        m.databaseSizeBytes,
        recordedAt
      )
    );
    await env.DB.batch(stmts);
  }

  return { startDate, endDate, recorded: metrics.length, rows: metrics };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatNum(n: number): string {
  return n.toLocaleString("en-US");
}

function formatBytes(b: number | null): string {
  if (b == null || b <= 0) return "—";
  if (b >= 1048576) return (b / 1048576).toFixed(2) + " MB";
  return (b / 1024).toFixed(1) + " KB";
}

function renderHtml(rows: DailyUsageRow[], env: Env): string {
  const paused = isPaused(env);
  const hasToken = Boolean(env.CF_API_TOKEN);
  const chronological = [...rows].reverse();
  const safeJson = JSON.stringify(chronological).replace(/</g, "\\u003c");

  // KPI strip: pick latest complete day when today is just a tiny partial snapshot
  const latest = rows[0] || null;
  const completeDay = (rows.length >= 2 && latest && latest.write_queries < 200 && rows[1].write_queries >= 200) ? rows[1] : latest;
  const completeIdx = completeDay ? rows.indexOf(completeDay) : -1;
  const prev7 = completeIdx >= 0 ? rows.slice(completeIdx, completeIdx + 7) : [];
  const avg7Writes = prev7.length > 0 ? Math.round(prev7.reduce((s, r) => s + r.rows_written, 0) / prev7.length) : 0;
  const avg7Reads = prev7.length > 0 ? Math.round(prev7.reduce((s, r) => s + r.rows_read, 0) / prev7.length) : 0;
  const latestSize = rows.find(r => r.database_size_bytes != null && r.database_size_bytes > 0)?.database_size_bytes ?? null;
  const writePctLatest = completeDay ? ((completeDay.rows_written / DAILY_WRITE_LIMIT) * 100).toFixed(1) : "0.0";
  const readPctLatest = completeDay ? ((completeDay.rows_read / DAILY_READ_LIMIT) * 100).toFixed(1) : "0.0";

  const tableRows = rows.map((r, idx) => {
    const readPct = ((r.rows_read / DAILY_READ_LIMIT) * 100).toFixed(2);
    const writePct = ((r.rows_written / DAILY_WRITE_LIMIT) * 100).toFixed(2);
    const readCls = r.rows_read > DAILY_READ_LIMIT * 0.8 ? "danger" : (r.rows_read > DAILY_READ_LIMIT * 0.3 ? "warn" : "ok");
    const writeCls = r.rows_written > DAILY_WRITE_LIMIT * 0.8 ? "danger" : (r.rows_written > DAILY_WRITE_LIMIT * 0.5 ? "warn" : "ok");
    const extraCls = idx >= 60 ? ` class="extra-row" style="display:none;"` : "";
    return `
      <tr${extraCls}>
        <td class="mono">${escapeHtml(r.date)}</td>
        <td class="num ${readCls}">${formatNum(r.rows_read)} <span class="pct">(${readPct}%)</span></td>
        <td class="num ${writeCls}">${formatNum(r.rows_written)} <span class="pct">(${writePct}%)</span></td>
        <td class="num">${formatNum(r.read_queries)}</td>
        <td class="num">${formatNum(r.write_queries)}</td>
        <td class="num">${formatBytes(r.database_size_bytes)}</td>
        <td class="note-cell">${r.note ? `<span class="note-tag">${escapeHtml(r.note)}</span>` : `<span class="muted">—</span>`}</td>
      </tr>
    `;
  }).join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>D1 Daily Utilization Monitor — wifi-mon-db</title>
  <style>
    :root { --bg:#0f172a; --card:#1e293b; --border:#334155; --text:#f8fafc; --muted:#94a3b8; --blue:#38bdf8; --green:#10b981; --purple:#a78bfa; --amber:#f59e0b; --red:#ef4444; }
    * { box-sizing: border-box; }
    body { margin:0; padding:1.25rem; font-family: system-ui, -apple-system, sans-serif; background:var(--bg); color:var(--text); }
    .wrap { max-width: 1120px; margin: 0 auto; }
    h1 { margin: 0 0 0.25rem; font-size: 1.35rem; display:flex; align-items:center; gap:0.6rem; flex-wrap:wrap; }
    .pill { font-size:0.72rem; padding:0.2rem 0.6rem; border-radius:999px; font-weight:600; }
    .pill.active { background:rgba(16,185,129,0.2); color:#34d399; border:1px solid rgba(16,185,129,0.4); }
    .pill.paused { background:rgba(245,158,11,0.2); color:#fbbf24; border:1px solid rgba(245,158,11,0.4); }
    .pill.missing { background:rgba(239,68,68,0.2); color:#f87171; border:1px solid rgba(239,68,68,0.4); }
    .sub { color:var(--muted); font-size:0.86rem; margin-bottom:1.1rem; }
    .kpis { display:grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap:0.75rem; margin-bottom:1.1rem; }
    .kpi { background:var(--card); border:1px solid var(--border); border-radius:10px; padding:0.75rem 0.95rem; }
    .kpi-label { font-size:0.72rem; color:var(--muted); text-transform:uppercase; letter-spacing:0.04em; }
    .kpi-val { font-size:1.22rem; font-weight:700; margin-top:0.2rem; font-variant-numeric:tabular-nums; }
    .kpi-sub { font-size:0.74rem; color:var(--muted); margin-top:0.15rem; }
    .card { background:var(--card); border:1px solid var(--border); border-radius:12px; padding:1rem 1.2rem; margin-bottom:1.15rem; }
    .alert { background:rgba(245,158,11,0.12); border:1px solid rgba(245,158,11,0.4); border-radius:10px; padding:0.9rem 1rem; margin-bottom:1.15rem; font-size:0.86rem; line-height:1.5; }
    .alert code { background:rgba(15,23,42,0.7); padding:2px 6px; border-radius:4px; }
    .toolbar { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.65rem; margin-bottom:0.75rem; }
    .btn-group { display:flex; background:rgba(15,23,42,0.65); border:1px solid var(--border); border-radius:8px; padding:2px; gap:2px; }
    .btn { background:transparent; border:none; color:var(--muted); font-size:0.76rem; font-weight:600; padding:0.28rem 0.65rem; border-radius:6px; cursor:pointer; transition:all 0.12s; }
    .btn:hover { color:var(--text); }
    .btn.active { background:#334155; color:var(--text); }
    .chart-meta { font-size:0.76rem; color:var(--muted); margin-bottom:0.5rem; display:flex; flex-wrap:wrap; gap:0.85rem; align-items:center; }
    .dot { display:inline-block; width:9px; height:9px; border-radius:2px; margin-right:5px; vertical-align:middle; }
    .chart-shell { position:relative; display:flex; gap:0.5rem; width:100%; height:205px; }
    .y-axis { display:flex; flex-direction:column; justify-content:space-between; align-items:flex-end; font-size:0.68rem; color:var(--muted); padding-bottom:22px; min-width:44px; font-variant-numeric:tabular-nums; }
    .plot-wrap { position:relative; flex:1 1 0; min-width:0; display:flex; flex-direction:column; }
    .plot { position:relative; flex:1; display:flex; align-items:flex-end; gap:clamp(2px, 0.4vw, 6px); width:100%; overflow:hidden; border-bottom:1px solid var(--border); }
    .grid-line { position:absolute; left:0; right:0; border-top:1px dashed rgba(148,163,184,0.18); pointer-events:none; }
    .limit-line { position:absolute; left:0; right:0; border-top:1.5px dashed rgba(239,68,68,0.72); pointer-events:none; z-index:2; }
    .limit-tag { position:absolute; right:4px; top:-15px; font-size:0.63rem; color:#f87171; background:rgba(15,23,42,0.85); padding:0 4px; border-radius:3px; }
    .bar-col { flex:1 1 0; min-width:0; height:100%; display:flex; flex-direction:column; justify-content:flex-end; align-items:center; position:relative; z-index:1; cursor:crosshair; border-radius:3px 3px 0 0; }
    .bar-col:hover { background:rgba(148,163,184,0.08); }
    .bar-pair { display:flex; align-items:flex-end; justify-content:center; gap:2px; width:100%; height:100%; padding:0 1px; }
    .bar { width:44%; max-width:14px; min-width:2px; border-radius:2px 2px 0 0; transition:height 0.18s ease, opacity 0.12s; }
    .bar.single { width:72%; max-width:24px; }
    .note-dot { position:absolute; top:4px; width:6px; height:6px; border-radius:50%; background:var(--blue); box-shadow:0 0 0 2px rgba(15,23,42,0.9); pointer-events:none; }
    .x-axis { display:flex; width:100%; height:22px; padding-top:4px; gap:clamp(2px, 0.4vw, 6px); overflow:hidden; }
    .x-tick { flex:1 1 0; min-width:0; text-align:center; font-size:0.63rem; color:var(--muted); white-space:nowrap; overflow:visible; }
    .tooltip { position:fixed; z-index:50; pointer-events:none; background:#0b1220; border:1px solid #475569; border-radius:8px; padding:0.55rem 0.7rem; font-size:0.76rem; line-height:1.45; box-shadow:0 10px 28px rgba(0,0,0,0.45); max-width:280px; display:none; }
    .tooltip strong { color:#fff; }
    .tooltip .tt-note { margin-top:0.25rem; color:#7dd3fc; font-size:0.72rem; }
    table { width:100%; border-collapse:collapse; font-size:0.84rem; }
    th, td { text-align:left; padding:0.5rem 0.6rem; border-bottom:1px solid var(--border); }
    th { color:var(--muted); font-size:0.73rem; text-transform:uppercase; letter-spacing:0.04em; vertical-align:bottom; white-space:nowrap; }
    .th-sub { display:block; font-size:0.64rem; font-weight:500; text-transform:none; letter-spacing:0; color:var(--muted); opacity:0.85; margin-top:2px; }
    td.num, th.num { text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; }
    td.note-cell { max-width:240px; }
    .mono { font-family: ui-monospace, monospace; white-space:nowrap; }
    .pct { color:var(--muted); font-size:0.75rem; }
    .ok { color:#34d399; }
    .warn { color:#fbbf24; }
    .danger { color:#f87171; font-weight:700; }
    .muted { color:var(--muted); }
    .note-tag { display:inline-block; max-width:100%; background:rgba(56,189,248,0.16); color:#7dd3fc; padding:2px 8px; border-radius:6px; font-size:0.76rem; line-height:1.35; white-space:normal; overflow-wrap:anywhere; }
    .show-more-wrap { text-align:center; padding-top:0.75rem; }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>
      D1 Daily Utilization Monitor
      <span class="pill ${paused ? "paused" : "active"}">${paused ? "PAUSED" : "ACTIVE (CRON 23:55 & 00:10 UTC)"}</span>
      ${!hasToken ? `<span class="pill missing">CF_API_TOKEN NOT SET</span>` : ""}
    </h1>
    <div class="sub">Database: <code>wifi-mon-db</code> (${escapeHtml(env.D1_DATABASE_ID)}) &bull; Free limits: 5,000,000 rows read/day &bull; 100,000 rows written/day</div>

    ${!hasToken ? `
    <div class="alert">
      <strong>One-time setup needed:</strong> Create a read-only Cloudflare API Token with <strong>Account &rarr; Account Analytics: Read</strong>, then run:<br/>
      <code>cd monitor-worker &amp;&amp; npx wrangler secret put CF_API_TOKEN</code><br/>
      Then backfill the last 30 days with:<br/>
      <code>curl -X POST "https://wifi-d1-monitor.kreier.workers.dev/api/collect?days=30"</code>
    </div>` : ""}

    ${completeDay ? `
    <div class="kpis">
      <div class="kpi">
        <div class="kpi-label">Latest Full Day Reads</div>
        <div class="kpi-val" style="color:var(--blue);">${formatNum(completeDay.rows_read)}</div>
        <div class="kpi-sub">${escapeHtml(completeDay.date)} &bull; ${readPctLatest}% of 5M</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Latest Full Day Writes</div>
        <div class="kpi-val" style="color:${completeDay.rows_written > DAILY_WRITE_LIMIT * 0.8 ? "var(--red)" : "var(--green)"};">${formatNum(completeDay.rows_written)}</div>
        <div class="kpi-sub">${escapeHtml(completeDay.date)} &bull; ${writePctLatest}% of 100k</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">7-Day Avg (R / W)</div>
        <div class="kpi-val">${formatNum(avg7Writes)} <span style="font-size:0.78rem;font-weight:500;color:var(--muted);">w/d</span></div>
        <div class="kpi-sub">${formatNum(avg7Reads)} reads/day</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Database Size</div>
        <div class="kpi-val" style="color:var(--purple);">${formatBytes(latestSize)}</div>
        <div class="kpi-sub">${rows.length} day${rows.length === 1 ? "" : "s"} recorded</div>
      </div>
    </div>` : ""}

    <div class="card">
      <div class="toolbar">
        <div class="btn-group" id="rangeGroup">
          <button class="btn" data-range="14">14d</button>
          <button class="btn" data-range="30">30d</button>
          <button class="btn" data-range="all">All</button>
        </div>
        <div class="btn-group" id="metricGroup">
          <button class="btn" data-metric="both">Both</button>
          <button class="btn" data-metric="reads">Reads</button>
          <button class="btn" data-metric="writes">Writes</button>
          <button class="btn" data-metric="size">DB Size</button>
        </div>
      </div>
      <div class="chart-meta" id="chartMeta"></div>
      ${chronological.length > 0 ? `
      <div class="chart-shell">
        <div class="y-axis" id="yAxis"></div>
        <div class="plot-wrap">
          <div class="plot" id="chartPlot"></div>
          <div class="x-axis" id="xAxis"></div>
        </div>
      </div>` : `<div class="muted" style="padding:1rem 0;">No daily usage rows recorded yet.</div>`}
    </div>

    <div class="card" style="overflow-x:auto;">
      <table>
        <thead>
          <tr>
            <th>UTC Date</th>
            <th class="num">Rows Read<span class="th-sub">(% of 5M)</span></th>
            <th class="num">Rows Written<span class="th-sub">(% of 100k)</span></th>
            <th class="num">Read Queries</th>
            <th class="num">Write Queries</th>
            <th class="num">DB Size</th>
            <th>Release / Note</th>
          </tr>
        </thead>
        <tbody>
          ${tableRows || `<tr><td colspan="7" class="muted" style="text-align:center; padding:1.5rem;">No records yet. Trigger POST /api/collect?days=30 after setting CF_API_TOKEN.</td></tr>`}
        </tbody>
      </table>
      ${rows.length > 60 ? `<div class="show-more-wrap"><button class="btn" id="showAllRowsBtn" style="border:1px solid var(--border); padding:0.35rem 0.9rem;">Show all ${rows.length} rows</button></div>` : ""}
    </div>
  </div>

  <div class="tooltip" id="chartTooltip"></div>
  <script type="application/json" id="d1-rows">${safeJson}</script>
  <script>
    (function () {
      const READ_LIMIT = ${DAILY_READ_LIMIT};
      const WRITE_LIMIT = ${DAILY_WRITE_LIMIT};
      const rawRows = JSON.parse(document.getElementById("d1-rows").textContent || "[]");
      const plot = document.getElementById("chartPlot");
      const xAxis = document.getElementById("xAxis");
      const yAxis = document.getElementById("yAxis");
      const meta = document.getElementById("chartMeta");
      const tooltip = document.getElementById("chartTooltip");
      if (!plot || rawRows.length === 0) return;

      let range = localStorage.getItem("d1mon_range") || "30";
      let metric = localStorage.getItem("d1mon_metric") || "both";
      if (!["14", "30", "all"].includes(range)) range = "30";
      if (!["both", "reads", "writes", "size"].includes(metric)) metric = "both";

      function fmtCompact(n) {
        if (n >= 1000000) return (n / 1000000).toFixed(n >= 10000000 ? 0 : 1) + "M";
        if (n >= 1000) return (n / 1000).toFixed(n >= 100000 ? 0 : 1) + "k";
        return String(Math.round(n));
      }
      function fmtBytesCompact(b) {
        if (!b || b <= 0) return "0";
        if (b >= 1073741824) return (b / 1073741824).toFixed(1) + "G";
        if (b >= 1048576) return (b / 1048576).toFixed(b >= 10485760 ? 0 : 1) + "M";
        return (b / 1024).toFixed(0) + "K";
      }
      function fmtNum(n) { return Math.round(n).toLocaleString("en-US"); }
      function fmtBytes(b) {
        if (b == null || b <= 0) return "—";
        if (b >= 1048576) return (b / 1048576).toFixed(2) + " MB";
        return (b / 1024).toFixed(1) + " KB";
      }
      function esc(s) {
        return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
      }

      function buildBuckets(src, r) {
        const subset = r === "all" ? src : src.slice(-Number(r));
        if (subset.length === 0) return { bucketDays: 1, buckets: [] };
        let bucketDays = 1;
        if (subset.length > 210) bucketDays = 14;
        else if (subset.length > 93) bucketDays = 7;
        else if (subset.length > 62) bucketDays = 3;
        else if (subset.length > 31) bucketDays = 2;

        if (bucketDays === 1) {
          return {
            bucketDays: 1,
            buckets: subset.map(d => ({
              label: d.date.slice(5),
              rangeLabel: d.date,
              days: 1,
              reads: d.rows_read || 0,
              writes: d.rows_written || 0,
              peakReads: d.rows_read || 0,
              peakWrites: d.rows_written || 0,
              rq: d.read_queries || 0,
              wq: d.write_queries || 0,
              size: d.database_size_bytes || 0,
              notes: d.note ? [d.note] : []
            }))
          };
        }

        const out = [];
        for (let i = 0; i < subset.length; i += bucketDays) {
          const chunk = subset.slice(i, i + bucketDays);
          const n = chunk.length;
          const first = chunk[0].date;
          const last = chunk[n - 1].date;
          const sumR = chunk.reduce((s, d) => s + (d.rows_read || 0), 0);
          const sumW = chunk.reduce((s, d) => s + (d.rows_written || 0), 0);
          const sumRQ = chunk.reduce((s, d) => s + (d.read_queries || 0), 0);
          const sumWQ = chunk.reduce((s, d) => s + (d.write_queries || 0), 0);
          const maxSize = Math.max(0, ...chunk.map(d => d.database_size_bytes || 0));
          out.push({
            label: first.slice(5),
            rangeLabel: first === last ? first : (first + " → " + last + " (" + n + "d avg)"),
            days: n,
            reads: sumR / n,
            writes: sumW / n,
            peakReads: Math.max(...chunk.map(d => d.rows_read || 0)),
            peakWrites: Math.max(...chunk.map(d => d.rows_written || 0)),
            rq: sumRQ / n,
            wq: sumWQ / n,
            size: maxSize,
            notes: chunk.map(d => d.note).filter(Boolean)
          });
        }
        return { bucketDays, buckets: out };
      }

      function showTooltip(e, b) {
        const readPct = ((b.reads / READ_LIMIT) * 100).toFixed(1);
        const writePct = ((b.writes / WRITE_LIMIT) * 100).toFixed(1);
        const peakHtml = b.days > 1
          ? '<div style="color:#94a3b8;">Peak day: ' + fmtNum(b.peakReads) + ' r / ' + fmtNum(b.peakWrites) + ' w</div>'
          : '';
        const notesHtml = b.notes.length
          ? '<div class="tt-note">' + b.notes.map(esc).join("<br/>") + '</div>'
          : '';
        tooltip.innerHTML =
          '<strong>' + esc(b.rangeLabel) + '</strong>' +
          '<div><span style="color:#38bdf8;">Reads:</span> ' + fmtNum(b.reads) + ' (' + readPct + '%)</div>' +
          '<div><span style="color:#10b981;">Writes:</span> ' + fmtNum(b.writes) + ' (' + writePct + '%)</div>' +
          '<div style="color:#cbd5e1;">Queries: ' + fmtNum(b.rq) + ' r / ' + fmtNum(b.wq) + ' w</div>' +
          '<div><span style="color:#a78bfa;">DB Size:</span> ' + fmtBytes(b.size) + '</div>' +
          peakHtml + notesHtml;
        tooltip.style.display = "block";
        const pad = 12;
        const rect = tooltip.getBoundingClientRect();
        let x = e.clientX + pad;
        let y = e.clientY - rect.height - pad;
        if (x + rect.width > window.innerWidth - 8) x = e.clientX - rect.width - pad;
        if (y < 8) y = e.clientY + pad;
        tooltip.style.left = x + "px";
        tooltip.style.top = y + "px";
      }

      function render() {
        document.querySelectorAll("#rangeGroup .btn").forEach(el => {
          el.classList.toggle("active", el.getAttribute("data-range") === range);
        });
        document.querySelectorAll("#metricGroup .btn").forEach(el => {
          el.classList.toggle("active", el.getAttribute("data-metric") === metric);
        });

        const { bucketDays, buckets } = buildBuckets(rawRows, range);
        const maxR = Math.max(100000, ...buckets.map(b => b.reads));
        const maxW = Math.max(10000, ...buckets.map(b => b.writes));
        const maxS = Math.max(1048576, ...buckets.map(b => b.size));

        const scaleR = maxR * 1.05;
        const scaleW = (metric === "writes" && maxW >= WRITE_LIMIT * 0.45) ? Math.max(WRITE_LIMIT * 1.05, maxW * 1.05) : maxW * 1.05;
        const scaleS = maxS * 1.08;

        const bucketNote = bucketDays > 1
          ? '<span style="color:#cbd5e1;">Grouped: ' + bucketDays + '-day avg (' + buckets.length + ' bars)</span>'
          : '<span style="color:#cbd5e1;">' + buckets.length + ' daily bars</span>';
        const noteDotLegend = buckets.some(b => b.notes.length > 0)
          ? '<span><span class="dot" style="background:#38bdf8;border-radius:50%;"></span>Note / Release</span>'
          : '';

        if (metric === "both") {
          meta.innerHTML =
            '<span><span class="dot" style="background:#38bdf8;"></span>Reads (max ' + fmtNum(maxR) + ')</span>' +
            '<span><span class="dot" style="background:#10b981;"></span>Writes (max ' + fmtNum(maxW) + ')</span>' +
            noteDotLegend + bucketNote;
          yAxis.innerHTML = '<span>100%</span><span>50%</span><span>0</span>';
        } else if (metric === "reads") {
          meta.innerHTML =
            '<span><span class="dot" style="background:#38bdf8;"></span>Rows Read (limit 5M/day)</span>' +
            noteDotLegend + bucketNote;
          yAxis.innerHTML = '<span>' + fmtCompact(scaleR) + '</span><span>' + fmtCompact(scaleR / 2) + '</span><span>0</span>';
        } else if (metric === "writes") {
          meta.innerHTML =
            '<span><span class="dot" style="background:#10b981;"></span>Rows Written (limit 100k/day)</span>' +
            noteDotLegend + bucketNote;
          yAxis.innerHTML = '<span>' + fmtCompact(scaleW) + '</span><span>' + fmtCompact(scaleW / 2) + '</span><span>0</span>';
        } else {
          meta.innerHTML =
            '<span><span class="dot" style="background:#a78bfa;"></span>D1 Database Size</span>' +
            noteDotLegend + bucketNote;
          yAxis.innerHTML = '<span>' + fmtBytesCompact(scaleS) + '</span><span>' + fmtBytesCompact(scaleS / 2) + '</span><span>0</span>';
        }

        plot.innerHTML =
          '<div class="grid-line" style="top:0;"></div>' +
          '<div class="grid-line" style="top:50%;"></div>';

        if (metric === "writes" && WRITE_LIMIT <= scaleW) {
          const bottomPct = (WRITE_LIMIT / scaleW) * 100;
          const line = document.createElement("div");
          line.className = "limit-line";
          line.style.bottom = bottomPct.toFixed(2) + "%";
          line.innerHTML = '<span class="limit-tag" style="top:' + (bottomPct > 86 ? "2px" : "-15px") + ';">100k limit</span>';
          plot.appendChild(line);
        }

        xAxis.innerHTML = "";
        const maxTicks = window.innerWidth < 560 ? 5 : 9;
        const tickStep = Math.max(1, Math.ceil(buckets.length / maxTicks));

        buckets.forEach((b, i) => {
          const col = document.createElement("div");
          col.className = "bar-col";

          const pair = document.createElement("div");
          pair.className = "bar-pair";

          if (metric === "both" || metric === "reads") {
            const br = document.createElement("div");
            br.className = "bar" + (metric === "reads" ? " single" : "");
            const pct = Math.max(1.5, Math.min(100, (b.reads / scaleR) * 100));
            br.style.height = pct.toFixed(2) + "%";
            br.style.background = b.reads > READ_LIMIT * 0.8 ? "#ef4444" : (b.reads > READ_LIMIT * 0.4 ? "#f59e0b" : "#38bdf8");
            pair.appendChild(br);
          }

          if (metric === "both" || metric === "writes") {
            const bw = document.createElement("div");
            bw.className = "bar" + (metric === "writes" ? " single" : "");
            const pct = Math.max(1.5, Math.min(100, (b.writes / scaleW) * 100));
            bw.style.height = pct.toFixed(2) + "%";
            bw.style.background = b.writes > WRITE_LIMIT * 0.8 ? "#ef4444" : (b.writes > WRITE_LIMIT * 0.5 ? "#f59e0b" : "#10b981");
            pair.appendChild(bw);
          }

          if (metric === "size") {
            const bs = document.createElement("div");
            bs.className = "bar single";
            const pct = b.size > 0 ? Math.max(2, Math.min(100, (b.size / scaleS) * 100)) : 0;
            bs.style.height = pct.toFixed(2) + "%";
            bs.style.background = "#a78bfa";
            pair.appendChild(bs);
          }

          col.appendChild(pair);
          if (b.notes.length > 0) {
            const nd = document.createElement("span");
            nd.className = "note-dot";
            col.appendChild(nd);
          }

          col.addEventListener("mousemove", e => showTooltip(e, b));
          col.addEventListener("mouseleave", () => { tooltip.style.display = "none"; });
          col.addEventListener("click", e => showTooltip(e, b));
          plot.appendChild(col);

          const tick = document.createElement("div");
          tick.className = "x-tick";
          const showLabel = (i === 0 || i === buckets.length - 1 || i % tickStep === 0);
          tick.textContent = showLabel ? b.label : "";
          xAxis.appendChild(tick);
        });
      }

      document.querySelectorAll("#rangeGroup .btn").forEach(el => {
        el.addEventListener("click", () => {
          range = el.getAttribute("data-range");
          localStorage.setItem("d1mon_range", range);
          render();
        });
      });
      document.querySelectorAll("#metricGroup .btn").forEach(el => {
        el.addEventListener("click", () => {
          metric = el.getAttribute("data-metric");
          localStorage.setItem("d1mon_metric", metric);
          render();
        });
      });

      const showAllBtn = document.getElementById("showAllRowsBtn");
      if (showAllBtn) {
        showAllBtn.addEventListener("click", () => {
          document.querySelectorAll(".extra-row").forEach(tr => { tr.style.display = ""; });
          showAllBtn.parentElement.style.display = "none";
        });
      }

      window.addEventListener("resize", render);
      render();
    })();
  </script>
</body>
</html>`;
}

export default {
  async scheduled(_event: ScheduledEvent, env: Env, _ctx: ExecutionContext): Promise<void> {
    if (isPaused(env)) {
      console.log("[D1 Monitor] Worker is PAUSED=true; skipping scheduled collection.");
      return;
    }
    try {
      // Collect yesterday + today (2 days) so 23:55 UTC snapshots today and 00:10 UTC finalizes yesterday
      const result = await collectAndStoreDays(env, 2);
      console.log(`[D1 Monitor] Recorded ${result.recorded} daily usage rows (${result.startDate}..${result.endDate}).`);
    } catch (err) {
      console.error("[D1 Monitor] Scheduled collection failed:", err);
    }
  },

  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization"
        }
      });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // GET /api/history?days=90
      if (path === "/api/history" && request.method === "GET") {
        await ensureTableExists(env);
        const days = Math.min(365, Math.max(1, parseInt(url.searchParams.get("days") || "90", 10) || 90));
        const res = await env.DB.prepare(`
          SELECT date, database_id, rows_read, rows_written, read_queries, write_queries, database_size_bytes, note, recorded_at
          FROM d1_usage_daily
          ORDER BY date DESC
          LIMIT ?
        `).bind(days).all<DailyUsageRow>();

        return jsonResponse({
          paused: isPaused(env),
          token_configured: Boolean(env.CF_API_TOKEN),
          database_id: env.D1_DATABASE_ID,
          daily_limits: { rows_read: DAILY_READ_LIMIT, rows_written: DAILY_WRITE_LIMIT },
          count: (res.results || []).length,
          history: res.results || []
        });
      }

      // POST /api/collect?days=30 (Manual snapshot or up-to-31-day backfill)
      if (path === "/api/collect" && request.method === "POST") {
        if (!isAuthorized(request, env)) {
          return jsonResponse({ error: "Unauthorized" }, 401);
        }
        const days = parseInt(url.searchParams.get("days") || "2", 10) || 2;
        const result = await collectAndStoreDays(env, days);
        return jsonResponse({ success: true, ...result });
      }

      // POST /api/note { "date": "2026-11-29", "note": "Deployed D1 optimization" }
      if (path === "/api/note" && request.method === "POST") {
        if (!isAuthorized(request, env)) {
          return jsonResponse({ error: "Unauthorized" }, 401);
        }
        await ensureTableExists(env);
        const body = await request.json() as { date?: string; note?: string };
        const date = (body.date || formatUtcDate(new Date())).trim();
        const note = (body.note || "").trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          return jsonResponse({ error: "Invalid date format (expected YYYY-MM-DD)" }, 400);
        }
        await env.DB.prepare(`
          INSERT INTO d1_usage_daily (date, database_id, rows_read, rows_written, read_queries, write_queries, note, recorded_at)
          VALUES (?, ?, 0, 0, 0, 0, ?, ?)
          ON CONFLICT(date) DO UPDATE SET note = excluded.note
        `).bind(date, env.D1_DATABASE_ID, note, Math.floor(Date.now() / 1000)).run();
        return jsonResponse({ success: true, date, note });
      }

      // GET / -> Responsive HTML dashboard (up to 365 days, auto-bucketed in chart)
      if (path === "/" && request.method === "GET") {
        await ensureTableExists(env);
        const res = await env.DB.prepare(`
          SELECT date, database_id, rows_read, rows_written, read_queries, write_queries, database_size_bytes, note, recorded_at
          FROM d1_usage_daily
          ORDER BY date DESC
          LIMIT 365
        `).all<DailyUsageRow>();
        return new Response(renderHtml(res.results || [], env), {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store"
          }
        });
      }

      return jsonResponse({ error: "Not found", endpoints: ["GET /", "GET /api/history", "POST /api/collect?days=30", "POST /api/note"] }, 404);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return jsonResponse({ error: msg }, 500);
    }
  }
};
