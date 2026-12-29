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
  const maxReads = Math.max(100_000, ...chronological.map(r => r.rows_read));
  const maxWrites = Math.max(10_000, ...chronological.map(r => r.rows_written));

  const barsHtml = chronological.map(r => {
    const readPct = Math.min(100, Math.round((r.rows_read / maxReads) * 100));
    const writePct = Math.min(100, Math.round((r.rows_written / maxWrites) * 100));
    const readColor = r.rows_read > DAILY_READ_LIMIT * 0.8 ? "#ef4444" : (r.rows_read > DAILY_READ_LIMIT * 0.4 ? "#f59e0b" : "#38bdf8");
    const writeColor = r.rows_written > DAILY_WRITE_LIMIT * 0.8 ? "#ef4444" : "#10b981";
    const label = r.date.slice(5);
    const title = `${r.date}: ${formatNum(r.rows_read)} reads (${((r.rows_read / DAILY_READ_LIMIT) * 100).toFixed(1)}%), ${formatNum(r.rows_written)} writes (${((r.rows_written / DAILY_WRITE_LIMIT) * 100).toFixed(1)}%)${r.note ? " — " + r.note : ""}`;
    return `
      <div class="bar-col" title="${escapeHtml(title)}">
        <div class="bar-pair">
          <div class="bar" style="height:${Math.max(2, readPct)}%; background:${readColor};"></div>
          <div class="bar" style="height:${Math.max(2, writePct)}%; background:${writeColor};"></div>
        </div>
        <div class="bar-label">${escapeHtml(label)}</div>
      </div>
    `;
  }).join("");

  const tableRows = rows.map(r => {
    const readPct = ((r.rows_read / DAILY_READ_LIMIT) * 100).toFixed(2);
    const writePct = ((r.rows_written / DAILY_WRITE_LIMIT) * 100).toFixed(2);
    const readCls = r.rows_read > DAILY_READ_LIMIT * 0.8 ? "danger" : (r.rows_read > DAILY_READ_LIMIT * 0.3 ? "warn" : "ok");
    const writeCls = r.rows_written > DAILY_WRITE_LIMIT * 0.8 ? "danger" : (r.rows_written > DAILY_WRITE_LIMIT * 0.5 ? "warn" : "ok");
    return `
      <tr>
        <td class="mono">${escapeHtml(r.date)}</td>
        <td class="num ${readCls}">${formatNum(r.rows_read)} <span class="pct">(${readPct}%)</span></td>
        <td class="num ${writeCls}">${formatNum(r.rows_written)} <span class="pct">(${writePct}%)</span></td>
        <td class="num">${formatNum(r.read_queries)}</td>
        <td class="num">${formatNum(r.write_queries)}</td>
        <td class="num">${formatBytes(r.database_size_bytes)}</td>
        <td>${r.note ? `<span class="note-tag">${escapeHtml(r.note)}</span>` : `<span class="muted">—</span>`}</td>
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
    :root { --bg:#0f172a; --card:#1e293b; --border:#334155; --text:#f8fafc; --muted:#94a3b8; }
    * { box-sizing: border-box; }
    body { margin:0; padding:1.5rem; font-family: system-ui, -apple-system, sans-serif; background:var(--bg); color:var(--text); }
    .wrap { max-width: 1100px; margin: 0 auto; }
    h1 { margin: 0 0 0.25rem; font-size: 1.4rem; display:flex; align-items:center; gap:0.6rem; flex-wrap:wrap; }
    .pill { font-size:0.75rem; padding:0.2rem 0.6rem; border-radius:999px; font-weight:600; }
    .pill.active { background:rgba(16,185,129,0.2); color:#34d399; border:1px solid rgba(16,185,129,0.4); }
    .pill.paused { background:rgba(245,158,11,0.2); color:#fbbf24; border:1px solid rgba(245,158,11,0.4); }
    .pill.missing { background:rgba(239,68,68,0.2); color:#f87171; border:1px solid rgba(239,68,68,0.4); }
    .sub { color:var(--muted); font-size:0.88rem; margin-bottom:1.25rem; }
    .card { background:var(--card); border:1px solid var(--border); border-radius:12px; padding:1rem 1.25rem; margin-bottom:1.25rem; }
    .alert { background:rgba(245,158,11,0.12); border:1px solid rgba(245,158,11,0.4); border-radius:10px; padding:0.9rem 1rem; margin-bottom:1.25rem; font-size:0.88rem; line-height:1.5; }
    .alert code { background:rgba(15,23,42,0.7); padding:2px 6px; border-radius:4px; }
    .chart { display:flex; align-items:flex-end; gap:6px; height:160px; padding-top:12px; overflow-x:auto; }
    .bar-col { flex:1; min-width:26px; display:flex; flex-direction:column; align-items:center; height:100%; justify-content:flex-end; }
    .bar-pair { display:flex; align-items:flex-end; gap:2px; width:100%; height:130px; justify-content:center; }
    .bar { width:10px; border-radius:3px 3px 0 0; transition:opacity 0.15s; }
    .bar-col:hover .bar { opacity:0.8; }
    .bar-label { font-size:0.65rem; color:var(--muted); margin-top:4px; white-space:nowrap; }
    .legend { display:flex; gap:1rem; font-size:0.78rem; color:var(--muted); margin-bottom:0.5rem; }
    .dot { display:inline-block; width:10px; height:10px; border-radius:2px; margin-right:5px; vertical-align:middle; }
    table { width:100%; border-collapse:collapse; font-size:0.86rem; }
    th, td { text-align:left; padding:0.55rem 0.65rem; border-bottom:1px solid var(--border); }
    th { color:var(--muted); font-size:0.75rem; text-transform:uppercase; letter-spacing:0.04em; }
    td.num, th.num { text-align:right; font-variant-numeric:tabular-nums; }
    .mono { font-family: ui-monospace, monospace; }
    .pct { color:var(--muted); font-size:0.76rem; }
    .ok { color:#34d399; }
    .warn { color:#fbbf24; }
    .danger { color:#f87171; font-weight:700; }
    .muted { color:var(--muted); }
    .note-tag { background:rgba(56,189,248,0.16); color:#7dd3fc; padding:2px 8px; border-radius:6px; font-size:0.78rem; }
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

    <div class="card">
      <div class="legend">
        <span><span class="dot" style="background:#38bdf8;"></span>Rows Read (normalized to max ${formatNum(maxReads)})</span>
        <span><span class="dot" style="background:#10b981;"></span>Rows Written (normalized to max ${formatNum(maxWrites)})</span>
      </div>
      ${chronological.length > 0 ? `<div class="chart">${barsHtml}</div>` : `<div class="muted" style="padding:1rem 0;">No daily usage rows recorded yet.</div>`}
    </div>

    <div class="card" style="overflow-x:auto;">
      <table>
        <thead>
          <tr>
            <th>UTC Date</th>
            <th class="num">Rows Read (% of 5M)</th>
            <th class="num">Rows Written (% of 100k)</th>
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
    </div>
  </div>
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

      // GET / -> Simple HTML dashboard
      if (path === "/" && request.method === "GET") {
        await ensureTableExists(env);
        const res = await env.DB.prepare(`
          SELECT date, database_id, rows_read, rows_written, read_queries, write_queries, database_size_bytes, note, recorded_at
          FROM d1_usage_daily
          ORDER BY date DESC
          LIMIT 60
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
