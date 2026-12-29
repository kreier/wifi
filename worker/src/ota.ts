import { Env, StationRecord } from "./types";
import { verifyAdminToken } from "./admin";
import { invalidateMemoryCache } from "./api";

const DEFAULT_STABLE_VERSION = "1.4.0";
const CHECKSUM_CACHE = new Map<string, { fetchedAt: number; map: Record<string, string> }>();
const CHECKSUM_CACHE_TTL_MS = 3600 * 1000;
const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+$/;

function parseSemVerFull(v: string): { major: number; minor: number; patch: number; pre: string[] } {
  const clean = v.replace(/^[vV]/, "").trim().split("+")[0];
  const dashIdx = clean.indexOf("-");
  const base = dashIdx >= 0 ? clean.slice(0, dashIdx) : clean;
  const preStr = dashIdx >= 0 ? clean.slice(dashIdx + 1) : "";
  const parts = base.split(".").map(p => parseInt(p, 10) || 0);
  return {
    major: parts[0] || 0,
    minor: parts[1] || 0,
    patch: parts[2] || 0,
    pre: preStr ? preStr.split(".").filter(Boolean) : []
  };
}

export function compareSemVer(v1: string, v2: string): number {
  const a = parseSemVerFull(v1);
  const b = parseSemVerFull(v2);
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;

  // Release > pre-release with same major.minor.patch
  if (a.pre.length === 0 && b.pre.length === 0) return 0;
  if (a.pre.length === 0) return 1;
  if (b.pre.length === 0) return -1;

  // SemVer 2.0.0 pre-release identifier comparison (numeric < alphanumeric)
  const len = Math.max(a.pre.length, b.pre.length);
  for (let i = 0; i < len; i++) {
    if (i >= a.pre.length) return -1;
    if (i >= b.pre.length) return 1;
    const ai = a.pre[i];
    const bi = b.pre[i];
    if (ai === bi) continue;
    const aNum = /^\d+$/.test(ai);
    const bNum = /^\d+$/.test(bi);
    if (aNum && bNum) return parseInt(ai, 10) - parseInt(bi, 10);
    if (aNum) return -1;
    if (bNum) return 1;
    return ai < bi ? -1 : 1;
  }
  return 0;
}

export function isSafeOtaUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && u.hostname.length > 0;
  } catch {
    return false;
  }
}

export function isSafeFirmwareFilename(filename: string): boolean {
  return Boolean(
    filename &&
    SAFE_FILENAME_RE.test(filename) &&
    !filename.includes("..") &&
    filename.endsWith(".bin")
  );
}

async function getReleaseSha256(tag: string, releaseFilename: string, env: Env): Promise<string | null> {
  const now = Date.now();
  let cached = CHECKSUM_CACHE.get(tag);
  if (!cached || now - cached.fetchedAt > CHECKSUM_CACHE_TTL_MS) {
    const map: Record<string, string> = {};
    const trySources: Array<() => Promise<string | null>> = [];

    if (env.OTA_BUCKET) {
      trySources.push(async () => {
        const obj = await env.OTA_BUCKET!.get(`checksums-${tag}.txt`) || await env.OTA_BUCKET!.get("checksums.txt");
        return obj ? await obj.text() : null;
      });
    }
    trySources.push(async () => {
      const resp = await fetch(`https://github.com/kreier/wifi/releases/download/${encodeURIComponent(tag)}/checksums.txt`, {
        redirect: "follow",
        headers: { "User-Agent": "kreier-wifi-worker" }
      });
      return resp.ok ? await resp.text() : null;
    });

    for (const loader of trySources) {
      try {
        const text = await loader();
        if (text) {
          for (const line of text.split(/\r?\n/)) {
            const m = line.trim().match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/);
            if (m) map[m[2].trim()] = m[1].toLowerCase();
          }
          if (Object.keys(map).length > 0) break;
        }
      } catch {
        // Best-effort checksum lookup
      }
    }
    cached = { fetchedAt: now, map };
    CHECKSUM_CACHE.set(tag, cached);
  }
  return cached.map[releaseFilename] || null;
}

export async function handleOta(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);

  // 1. Firmware Binary Download Endpoint: /api/ota/download/:filename
  if (url.pathname.startsWith("/api/ota/download/")) {
    const filename = decodeURIComponent(url.pathname.substring("/api/ota/download/".length));
    return await handleFirmwareDownload(filename, request, env);
  }

  // 2. OTA Check Endpoint: GET /api/ota?station_id=...&version=...&board=...
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ error: "Method Not Allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });
  }

  const stationId = url.searchParams.get("station_id")?.trim();
  const currentVersion = url.searchParams.get("version")?.trim() || "0.0.0";
  const board = url.searchParams.get("board")?.trim() || "esp32dev";
  const clientCanary = url.searchParams.get("canary") === "1" || url.searchParams.get("track") === "canary";

  if (!stationId) {
    return new Response(JSON.stringify({ error: "Missing required query parameter: station_id" }), {
      status: 400,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });
  }

  const station = (await env.DB
    .prepare("SELECT station_id, firmware_version, target_version, ota_url, is_canary FROM stations WHERE station_id = ? LIMIT 1")
    .bind(stationId)
    .first()) as (StationRecord & { is_canary?: number; ota_url?: string }) | null;

  // The database is the primary source of truth for canary entitlement
  const isCanary = station ? (station.is_canary === 1) : clientCanary;

  let targetVersion = station?.target_version?.trim();
  let track = isCanary ? "canary" : "stable";
  let allowDowngrade = false;

  if (targetVersion) {
    allowDowngrade = true;
    if (targetVersion.includes("canary") || targetVersion.includes("beta")) {
      track = "canary";
    }
  } else if (isCanary) {
    if (env.CANARY_VERSION && env.CANARY_VERSION.trim()) {
      targetVersion = env.CANARY_VERSION.trim();
      track = "canary";
    } else {
      targetVersion = env.STABLE_VERSION || DEFAULT_STABLE_VERSION;
      track = "stable";
    }
  } else {
    targetVersion = env.STABLE_VERSION || DEFAULT_STABLE_VERSION;
    track = "stable";
  }

  // Version check
  if (currentVersion === targetVersion || (!allowDowngrade && compareSemVer(targetVersion, currentVersion) <= 0)) {
    return new Response(
      JSON.stringify({
        update_available: false,
        station_id: stationId,
        current_version: currentVersion,
        target_version: targetVersion,
        track,
        is_canary: isCanary,
        message: "Firmware is already up to date"
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      }
    );
  }

  let archPrefix = "esp32";
  const bLow = board.toLowerCase();
  if (bLow.includes("c3")) archPrefix = "esp32c3";
  else if (bLow.includes("s3")) archPrefix = "esp32s3";
  else if (bLow.includes("c5")) archPrefix = "esp32c5";
  else if (bLow.includes("c6")) archPrefix = "esp32c6";
  const filename = `firmware-${archPrefix}-v${targetVersion}.bin`;

  let downloadUrl = station?.ota_url?.trim();
  if (downloadUrl && !isSafeOtaUrl(downloadUrl)) {
    console.warn(`[OTA] Ignoring unsafe ota_url for station '${stationId}'`);
    downloadUrl = undefined;
  }
  if (!downloadUrl) {
    downloadUrl = `${url.origin}/api/ota/download/${filename}`;
  }

  const sha256 = await getReleaseSha256(`v${targetVersion}`, filename, env);

  return new Response(
    JSON.stringify({
      update_available: true,
      station_id: stationId,
      current_version: currentVersion,
      target_version: targetVersion,
      track,
      is_canary: isCanary,
      board,
      allow_downgrade: allowDowngrade,
      url: downloadUrl,
      ...(sha256 ? { sha256 } : {})
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-cache, no-store, must-revalidate"
      }
    }
  );
}

// Handles binary delivery with Cloudflare R2 as primary and GitHub Releases / Pages as backup
export async function handleFirmwareDownload(filename: string, request: Request, env: Env): Promise<Response> {
  if (!isSafeFirmwareFilename(filename)) {
    return new Response("Invalid firmware filename.", {
      status: 400,
      headers: { "Content-Type": "text/plain" }
    });
  }

  const stableTag = `v${env.STABLE_VERSION || DEFAULT_STABLE_VERSION}`;
  const reqUrl = new URL(request.url);
  const isVersionedUrl = /v\d+\.\d+\.\d+/.test(filename) || reqUrl.searchParams.has("v");
  const primaryCacheControl = isVersionedUrl ? "public, max-age=86400" : "no-cache, must-revalidate";

  // 1. Try Cloudflare R2 Storage (Zero egress fees, high speed)
  if (env.OTA_BUCKET) {
    try {
      const r2Object = await env.OTA_BUCKET.get(filename);
      if (r2Object) {
        console.log(`[OTA] Serving ${filename} directly from Cloudflare R2 bucket`);
        const headers = new Headers();
        r2Object.writeHttpMetadata(headers);
        headers.set("Content-Type", "application/octet-stream");
        headers.set("ETag", r2Object.httpEtag);
        headers.set("Content-Disposition", `attachment; filename="${filename}"`);
        headers.set("Access-Control-Allow-Origin", "*");
        headers.set("Cache-Control", primaryCacheControl);

        return new Response(r2Object.body, {
          status: 200,
          headers
        });
      }
    } catch (err) {
      console.warn("[OTA] R2 bucket lookup failed, falling back to GitHub Releases:", err);
    }
  }

  // 2. Resolve target tag and canonical GitHub release asset name
  const match = filename.match(/v(\d+\.\d+\.\d+(?:-[a-zA-Z0-9.]+)?)/);
  const tag = match ? `v${match[1]}` : stableTag;

  const releaseNameMap: Record<string, string> = {
    "firmware.bin": `firmware-esp32-${tag}.bin`,
    "firmware-c3.bin": `firmware-esp32c3-${tag}.bin`,
    "firmware-esp32c3.bin": `firmware-esp32c3-${tag}.bin`,
    "firmware-s3.bin": `firmware-esp32s3-${tag}.bin`,
    "firmware-esp32s3.bin": `firmware-esp32s3-${tag}.bin`,
    "firmware-c5.bin": `firmware-esp32c5-${tag}.bin`,
    "firmware-esp32c5.bin": `firmware-esp32c5-${tag}.bin`,
    "firmware-c6.bin": `firmware-esp32c6-${tag}.bin`,
    "firmware-esp32c6.bin": `firmware-esp32c6-${tag}.bin`,
    "partitions.bin": `partitions-esp32-${tag}.bin`,
    "partitions-c3.bin": `partitions-esp32c3-${tag}.bin`,
    "partitions-esp32c3.bin": `partitions-esp32c3-${tag}.bin`,
    "partitions-s3.bin": `partitions-esp32s3-${tag}.bin`,
    "partitions-esp32s3.bin": `partitions-esp32s3-${tag}.bin`,
    "partitions-c5.bin": `partitions-esp32c5-${tag}.bin`,
    "partitions-esp32c5.bin": `partitions-esp32c5-${tag}.bin`,
    "partitions-c6.bin": `partitions-esp32c6-${tag}.bin`,
    "partitions-esp32c6.bin": `partitions-esp32c6-${tag}.bin`,
    "bootloader.bin": `bootloader-esp32-${tag}.bin`,
    "bootloader-c3.bin": `bootloader-esp32c3-${tag}.bin`,
    "bootloader-esp32c3.bin": `bootloader-esp32c3-${tag}.bin`,
    "bootloader-s3.bin": `bootloader-esp32s3-${tag}.bin`,
    "bootloader-esp32s3.bin": `bootloader-esp32s3-${tag}.bin`,
    "bootloader-c5.bin": `bootloader-esp32c5-${tag}.bin`,
    "bootloader-esp32c5.bin": `bootloader-esp32c5-${tag}.bin`,
    "bootloader-c6.bin": `bootloader-esp32c6-${tag}.bin`,
    "bootloader-esp32c6.bin": `bootloader-esp32c6-${tag}.bin`,
    "firmware-esp32-merged.bin": `firmware-esp32-merged-${tag}.bin`,
    "firmware-esp32c3-merged.bin": `firmware-esp32c3-merged-${tag}.bin`,
    "firmware-esp32s3-merged.bin": `firmware-esp32s3-merged-${tag}.bin`,
    "firmware-esp32c5-merged.bin": `firmware-esp32c5-merged-${tag}.bin`,
    "firmware-esp32c6-merged.bin": `firmware-esp32c6-merged-${tag}.bin`
  };
  const releaseFilename = releaseNameMap[filename] || filename;

  const githubUrl = `https://github.com/kreier/wifi/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(releaseFilename)}`;
  console.log(`[OTA] Fetching firmware binary for ${filename} (${releaseFilename}) from GitHub Releases: ${githubUrl}`);

  try {
    const ghResponse = await fetch(githubUrl, {
      redirect: "follow",
      headers: { "User-Agent": "kreier-wifi-worker" }
    });

    if (ghResponse.ok && ghResponse.body) {
      const headers = new Headers();
      headers.set("Content-Type", "application/octet-stream");
      const len = ghResponse.headers.get("Content-Length");
      if (len) headers.set("Content-Length", len);
      headers.set("Content-Disposition", `attachment; filename="${filename}"`);
      headers.set("Access-Control-Allow-Origin", "*");
      headers.set("Cache-Control", primaryCacheControl);

      return new Response(ghResponse.body, {
        status: 200,
        headers
      });
    }

    console.warn(`[OTA] GitHub Releases returned status ${ghResponse.status} for ${githubUrl}, trying GitHub Pages static fallback...`);
  } catch (fetchErr) {
    console.warn("[OTA] Error fetching from GitHub Releases, trying GitHub Pages static fallback:", fetchErr);
  }

  // 3. GitHub Pages static fallback (serves docs/firmware/ mirror)
  let pagesFilename = filename;
  const pagesRules: Array<[RegExp, string]> = [
    [/^firmware-esp32(-v\d.*)?\.bin$/, "firmware.bin"],
    [/^firmware-(esp32)?c3(-v\d.*)?\.bin$/, "firmware-c3.bin"],
    [/^firmware-(esp32)?s3(-v\d.*)?\.bin$/, "firmware-s3.bin"],
    [/^firmware-(esp32)?c5(-v\d.*)?\.bin$/, "firmware-c5.bin"],
    [/^firmware-(esp32)?c6(-v\d.*)?\.bin$/, "firmware-c6.bin"],
    [/^partitions-esp32(-v\d.*)?\.bin$/, "partitions.bin"],
    [/^partitions-(esp32)?c3(-v\d.*)?\.bin$/, "partitions-c3.bin"],
    [/^partitions-(esp32)?s3(-v\d.*)?\.bin$/, "partitions-s3.bin"],
    [/^partitions-(esp32)?c5(-v\d.*)?\.bin$/, "partitions-c5.bin"],
    [/^partitions-(esp32)?c6(-v\d.*)?\.bin$/, "partitions-c6.bin"],
    [/^bootloader-esp32(-v\d.*)?\.bin$/, "bootloader.bin"],
    [/^bootloader-(esp32)?c3(-v\d.*)?\.bin$/, "bootloader-c3.bin"],
    [/^bootloader-(esp32)?s3(-v\d.*)?\.bin$/, "bootloader-s3.bin"],
    [/^bootloader-(esp32)?c5(-v\d.*)?\.bin$/, "bootloader-c5.bin"],
    [/^bootloader-(esp32)?c6(-v\d.*)?\.bin$/, "bootloader-c6.bin"]
  ];
  for (const [re, mapped] of pagesRules) {
    if (re.test(filename)) {
      pagesFilename = mapped;
      break;
    }
  }

  const pagesUrl = `https://kreier.github.io/wifi/firmware/${encodeURIComponent(pagesFilename)}`;
  try {
    const pagesResponse = await fetch(pagesUrl, {
      redirect: "follow",
      headers: { "User-Agent": "kreier-wifi-worker" }
    });

    if (pagesResponse.ok && pagesResponse.body) {
      console.log(`[OTA] Serving ${filename} via GitHub Pages mirror (${pagesFilename})`);
      const headers = new Headers();
      headers.set("Content-Type", "application/octet-stream");
      const len = pagesResponse.headers.get("Content-Length");
      if (len) headers.set("Content-Length", len);
      headers.set("Content-Disposition", `attachment; filename="${filename}"`);
      headers.set("Access-Control-Allow-Origin", "*");
      headers.set("Cache-Control", "no-cache, no-store, must-revalidate");

      return new Response(pagesResponse.body, {
        status: 200,
        headers
      });
    }
  } catch (pagesErr) {
    console.error("[OTA] GitHub Pages fallback also failed:", pagesErr);
  }

  return new Response(`Firmware binary '${filename}' not found on R2, GitHub Releases, or GitHub Pages.`, {
    status: 404,
    headers: { "Content-Type": "text/plain" }
  });
}

// Protected Admin / Canary API: Set or clear canary target version for a station
export async function handleSetStationTargetVersion(stationId: string, request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method Not Allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });
  }

  // Require valid admin Bearer token (or X-Admin-Token)
  const authHeader = request.headers.get("Authorization");
  const token = authHeader?.startsWith("Bearer ")
    ? authHeader.substring(7).trim()
    : request.headers.get("X-Admin-Token");
  const authResult = await verifyAdminToken(token, env);
  if (!authResult.valid) {
    return new Response(JSON.stringify({ error: "Unauthorized: admin token required" }), {
      status: 401,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });
  }

  try {
    const body = (await request.json()) as {
      target_version?: string | null;
      is_canary?: boolean | number;
      ota_url?: string | null;
    };

    const targetVersion = body.target_version?.trim() || null;
    const isCanary = body.is_canary ? 1 : 0;
    const otaUrl = body.ota_url?.trim() || null;

    if (otaUrl && !isSafeOtaUrl(otaUrl)) {
      return new Response(JSON.stringify({ error: "ota_url must be a valid https:// URL" }), {
        status: 400,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      });
    }

    await env.DB
      .prepare(`
        UPDATE stations SET
          target_version = ?,
          is_canary = ?,
          ota_url = ?
        WHERE station_id = ?
      `)
      .bind(targetVersion, isCanary, otaUrl, stationId)
      .run();

    invalidateMemoryCache(stationId);

    return new Response(
      JSON.stringify({
        success: true,
        station_id: stationId,
        target_version: targetVersion,
        is_canary: isCanary,
        ota_url: otaUrl
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      }
    );
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: "Failed to update target version", message: errMsg }), {
      status: 500,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });
  }
}
