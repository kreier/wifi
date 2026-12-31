import { Env, MonitoredNetworkItem } from "./types";
import { Database } from "./db";
import { invalidateMemoryCache } from "./api";
import {
  encryptStationConfig,
  decryptStationConfig,
  wrapConfigForStorage,
  unwrapConfigFromStorage,
  timingSafeEqual
} from "./crypto";
import { isSafeOtaUrl } from "./ota";
import { isValidWebhookUrl, maskWebhookUrl, sendAlertNotification } from "./alerts";

const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_SEC = 15 * 60;
const LOGIN_LOCK_SEC = 15 * 60;
const VALID_COUNTRY_RE = /^[A-Z]{2}$/;
const ISOLATE_LOGIN_MAP = new Map<string, { attempts: number; windowStart: number; lockedUntil: number }>();

function bufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function base64UrlToBuffer(base64url: string): ArrayBuffer {
  let base64 = base64url.replace(/-/g, "+").replace(/_/g, "/");
  while (base64.length % 4) {
    base64 += "=";
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function getHmacKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  return await crypto.subtle.importKey(
    "raw",
    enc.encode(`kreier-wifi-admin-v1:${secret}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function generateAdminToken(username: string, env: Env): Promise<string> {
  const secret = env.ADMIN_PASSWORD?.trim();
  if (!secret) {
    throw new Error("ADMIN_PASSWORD secret is not configured");
  }
  const key = await getHmacKey(secret);
  const expiry = Date.now() + 7 * 24 * 60 * 60 * 1000; // 7 days valid
  const payload = `${username}:${expiry}`;

  const enc = new TextEncoder();
  const signature = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  const sigB64 = bufferToBase64Url(signature);

  return `${username}.${expiry}.${sigB64}`;
}

export async function verifyAdminToken(token: string | null, env: Env): Promise<{ valid: boolean; username?: string }> {
  if (!token) return { valid: false };
  const secret = env.ADMIN_PASSWORD?.trim();
  if (!secret) return { valid: false };

  const parts = token.split(".");
  if (parts.length !== 3) return { valid: false };

  const [username, expiryStr, sigB64] = parts;
  const expiry = parseInt(expiryStr, 10);
  if (isNaN(expiry) || Date.now() > expiry) {
    return { valid: false };
  }

  const configuredUser = (env.ADMIN_USERNAME || "admin").trim();
  if (!timingSafeEqual(username, configuredUser)) {
    return { valid: false };
  }

  const key = await getHmacKey(secret);
  const payload = `${username}:${expiry}`;
  const enc = new TextEncoder();
  try {
    const sigBuffer = base64UrlToBuffer(sigB64);
    const isValid = await crypto.subtle.verify("HMAC", key, sigBuffer, enc.encode(payload));
    return { valid: isValid, username };
  } catch {
    return { valid: false };
  }
}

function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Admin-Token",
      "Cache-Control": "no-store",
      ...(extraHeaders || {})
    }
  });
}

function getClientIp(request: Request): string {
  return request.headers.get("CF-Connecting-IP")
    || request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim()
    || "unknown";
}

async function checkLoginLocked(db: Database, ip: string, nowSec: number): Promise<number> {
  const mem = ISOLATE_LOGIN_MAP.get(ip);
  if (mem && mem.lockedUntil > nowSec) {
    return mem.lockedUntil - nowSec;
  }
  const rec = await db.getLoginAttempt(ip);
  if (rec && rec.locked_until > nowSec) {
    ISOLATE_LOGIN_MAP.set(ip, { attempts: rec.attempts, windowStart: rec.window_start, lockedUntil: rec.locked_until });
    return rec.locked_until - nowSec;
  }
  return 0;
}

async function recordLoginFailure(db: Database, ip: string, nowSec: number): Promise<void> {
  const prev = (await db.getLoginAttempt(ip)) || { attempts: 0, window_start: nowSec, locked_until: 0 };
  const inWindow = (nowSec - prev.window_start) < LOGIN_WINDOW_SEC;
  const attempts = inWindow ? prev.attempts + 1 : 1;
  const windowStart = inWindow ? prev.window_start : nowSec;
  const lockedUntil = attempts >= LOGIN_MAX_ATTEMPTS ? nowSec + LOGIN_LOCK_SEC : 0;
  ISOLATE_LOGIN_MAP.set(ip, { attempts, windowStart, lockedUntil });
  await db.saveLoginAttempt(ip, attempts, windowStart, lockedUntil);
}

async function clearLoginFailures(db: Database, ip: string): Promise<void> {
  ISOLATE_LOGIN_MAP.delete(ip);
  await db.clearLoginAttempt(ip);
}

export async function handleAdminApi(subPath: string, request: Request, env: Env): Promise<Response> {
  const db = new Database(env);

  // 1. Admin Login Endpoint (Unauthenticated, fail-closed, rate-limited)
  if (subPath === "login" && request.method === "POST") {
    const expectedUser = (env.ADMIN_USERNAME || "admin").trim();
    const expectedPass = (env.ADMIN_PASSWORD || "").trim();
    if (!expectedPass) {
      return jsonResponse({ error: "Admin login disabled: ADMIN_PASSWORD secret is not configured" }, 503);
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const ip = getClientIp(request);
    const retryAfter = await checkLoginLocked(db, ip, nowSec);
    if (retryAfter > 0) {
      return jsonResponse(
        { error: `Too many failed login attempts. Try again in ${retryAfter}s.` },
        429,
        { "Retry-After": String(retryAfter) }
      );
    }

    try {
      const body = await request.json() as Record<string, unknown>;
      const username = typeof body.username === "string" ? body.username.trim() : "";
      const password = typeof body.password === "string" ? body.password.trim() : "";

      if (!timingSafeEqual(username, expectedUser) || !timingSafeEqual(password, expectedPass)) {
        await recordLoginFailure(db, ip, nowSec);
        return jsonResponse({ error: "Invalid username or password" }, 401);
      }

      await clearLoginFailures(db, ip);
      const token = await generateAdminToken(username, env);
      return jsonResponse({
        success: true,
        token,
        username,
        message: "Authentication successful"
      });
    } catch {
      return jsonResponse({ error: "Malformed login request body" }, 400);
    }
  }

  // 2. Token Extraction & Verification for Protected Admin Routes
  const authHeader = request.headers.get("Authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.substring(7).trim() : request.headers.get("X-Admin-Token");

  const authResult = await verifyAdminToken(token, env);
  if (!authResult.valid) {
    return jsonResponse({ error: "Unauthorized access or expired admin token" }, 401);
  }

  // 3. Verify Token Endpoint
  if (subPath === "verify" && request.method === "GET") {
    return jsonResponse({
      valid: true,
      username: authResult.username,
      message: "Admin session is valid"
    });
  }

  // 4. Database & Fleet Overview Endpoint
  if (subPath === "overview" && request.method === "GET") {
    try {
      const url = new URL(request.url);
      const currentYear = new Date().getUTCFullYear();
      const year = parseInt(url.searchParams.get("year") || `${currentYear}`, 10) || currentYear;
      const stationId = url.searchParams.get("station_id") || "all";

      const [tableStats, stationStats, yearlyActivity] = await Promise.all([
        db.getTableStats(),
        db.getStationStats(),
        db.getYearlyActivity(year, stationId)
      ]);

      const totalBytes = tableStats.reduce((acc, t) => acc + t.bytes_estimate, 0);
      const totalRows = tableStats.reduce((acc, t) => acc + t.count, 0);

      let fleetMinTs: number | null = null;
      let fleetMaxTs: number | null = null;
      let totalMeasurements = 0;

      stationStats.forEach(st => {
        if (st.min_timestamp && (fleetMinTs === null || st.min_timestamp < fleetMinTs)) {
          fleetMinTs = st.min_timestamp;
        }
        if (st.max_timestamp && (fleetMaxTs === null || st.max_timestamp > fleetMaxTs)) {
          fleetMaxTs = st.max_timestamp;
        }
        totalMeasurements += st.measurement_count || 0;
      });

      return jsonResponse({
        success: true,
        year,
        selected_station: stationId,
        database: {
          name: "wifi-mon-db",
          total_estimated_bytes: totalBytes,
          total_estimated_formatted: totalBytes >= 1048576
            ? (totalBytes / 1048576).toFixed(2) + " MB"
            : (totalBytes / 1024).toFixed(1) + " KB",
          total_rows: totalRows,
          tables: tableStats.map(t => ({
            ...t,
            size_formatted: t.bytes_estimate >= 1048576
              ? (t.bytes_estimate / 1048576).toFixed(2) + " MB"
              : (t.bytes_estimate / 1024).toFixed(1) + " KB",
            percent_of_total: totalBytes > 0 ? ((t.bytes_estimate / totalBytes) * 100).toFixed(1) : "0.0"
          }))
        },
        fleet_summary: {
          total_stations: stationStats.filter(st => !st.is_hidden).length,
          archived_stations: stationStats.filter(st => !!st.is_hidden).length,
          total_measurements: totalMeasurements,
          earliest_timestamp: fleetMinTs,
          latest_timestamp: fleetMaxTs,
          operating_days: fleetMinTs && fleetMaxTs ? Math.ceil((fleetMaxTs - fleetMinTs) / 86400) : 0
        },
        stations: stationStats,
        yearly_activity: yearlyActivity
      });
    } catch (e: unknown) {
      console.error("[Admin Overview Error]:", e);
      return jsonResponse({ error: e instanceof Error ? e.message : "Failed to load database overview" }, 500);
    }
  }

  // 5a. Get Station Encrypted Config (Decrypted for authenticated admin)
  if (subPath === "station/config" && request.method === "GET") {
    try {
      const url = new URL(request.url);
      const stationId = (url.searchParams.get("station_id") || "").trim();
      if (!stationId) {
        return jsonResponse({ error: "Missing required station_id" }, 400);
      }

      const station = await db.getStationById(stationId);
      if (!station) {
        return jsonResponse({ error: `Station '${stationId}' not found` }, 404);
      }

      const storedEnc = station.pending_config_enc || station.config_enc || null;
      const wireEnc = await unwrapConfigFromStorage(storedEnc, env.CONFIG_KEK);
      const decrypted = wireEnc ? await decryptStationConfig(wireEnc, station.device_token) : null;

      return jsonResponse({
        success: true,
        station_id: station.station_id,
        description: station.description || "",
        firmware_version: station.firmware_version || null,
        board_type: station.board_type || null,
        is_canary: !!station.is_canary,
        target_version: station.target_version || null,
        has_config: !!storedEnc,
        has_pending_config: !!station.pending_config_enc,
        config_version: station.config_version || 0,
        config_synced_at: station.config_synced_at || null,
        power_mode: typeof decrypted?.power_mode === "number" ? decrypted.power_mode : 0,
        powerbank_keepalive: Boolean(decrypted?.powerbank_keepalive),
        light_sleep_enabled: decrypted?.light_sleep_enabled !== false,
        backup_enabled: Boolean(decrypted?.backup_enabled),
        backup_ssid: decrypted?.backup_ssid || "",
        backup_pass: decrypted?.backup_pass || "",
        country_code: decrypted?.country_code || station.country_code || "VN",
        dwell_ms_2g: typeof decrypted?.dwell_ms_2g === "number" ? decrypted.dwell_ms_2g : 0,
        dwell_ms_5g: typeof decrypted?.dwell_ms_5g === "number" ? decrypted.dwell_ms_5g : 0,
        networks: decrypted?.networks || []
      });
    } catch (e: unknown) {
      return jsonResponse({ error: e instanceof Error ? e.message : "Failed to load station config" }, 500);
    }
  }

  // 5b. Update Station Configuration (validate EVERYTHING before mutating D1)
  if (subPath === "station/update" && request.method === "POST") {
    try {
      const body = await request.json() as Record<string, unknown>;
      const stationId = typeof body.station_id === "string" ? body.station_id.trim() : "";
      const newStationIdRaw = typeof body.new_station_id === "string" ? body.new_station_id.trim() : "";
      const isCanary = body.is_canary ? 1 : 0;
      const targetVersion = body.target_version ? String(body.target_version).trim() : null;
      const otaUrl = typeof body.ota_url === "string" && body.ota_url.trim() ? body.ota_url.trim() : undefined;

      if (!stationId) {
        return jsonResponse({ error: "Missing required station_id" }, 400);
      }
      if (otaUrl && !isSafeOtaUrl(otaUrl)) {
        return jsonResponse({ error: "ota_url must be a valid https:// URL" }, 400);
      }

      const existing = await db.getStationById(stationId);
      if (!existing) {
        return jsonResponse({ error: `Station '${stationId}' not found` }, 404);
      }

      // Preserve existing description when omitted in partial updates
      const description = typeof body.description === "string"
        ? body.description.trim()
        : (existing.description || "");

      // Validate rename target before any writes
      const willRename = Boolean(newStationIdRaw && newStationIdRaw !== stationId);
      if (willRename) {
        if (newStationIdRaw.length > 63) {
          return jsonResponse({ error: "Station name must be 63 characters or fewer" }, 400);
        }
        const conflict = await db.getStationById(newStationIdRaw);
        if (conflict) {
          return jsonResponse({ error: `Station '${newStationIdRaw}' already exists` }, 409);
        }
      }

      // Validate monitored Wi-Fi networks before any writes
      const hasNetworksInput = Array.isArray(body.networks);
      const validatedNetworks: MonitoredNetworkItem[] = [];
      if (hasNetworksInput) {
        const rawNets = body.networks as Array<Record<string, unknown>>;
        if (rawNets.length > 5) {
          return jsonResponse({ error: "Maximum 5 monitored Wi-Fi networks allowed" }, 400);
        }
        for (const item of rawNets) {
          const ssid = typeof item?.ssid === "string" ? item.ssid.trim() : "";
          const password = typeof item?.password === "string" ? item.password : "";
          if (!ssid) return jsonResponse({ error: "Wi-Fi SSID cannot be empty" }, 400);
          if (ssid.length > 32) return jsonResponse({ error: `SSID '${ssid}' exceeds 32 characters` }, 400);
          if (password.length > 64) return jsonResponse({ error: `Password for '${ssid}' exceeds 64 characters` }, 400);
          validatedNetworks.push({ ssid, password });
        }
        if (validatedNetworks.length === 0) {
          return jsonResponse({ error: "At least one monitored Wi-Fi network is required" }, 400);
        }
      }

      // Validate extended remote config fields before any writes
      const hasPowerModeInput = typeof body.power_mode === "number" && Number.isInteger(body.power_mode) && body.power_mode >= 0 && body.power_mode <= 3;
      const hasCountryInput = typeof body.country_code === "string" && body.country_code.trim().length > 0;
      const countryCode = hasCountryInput ? (body.country_code as string).trim().toUpperCase() : undefined;
      if (countryCode && !VALID_COUNTRY_RE.test(countryCode)) {
        return jsonResponse({ error: "country_code must be a 2-letter ISO code (e.g. VN, US, DE, JP)" }, 400);
      }

      const backupSsid = typeof body.backup_ssid === "string" ? body.backup_ssid.trim() : undefined;
      const backupPass = typeof body.backup_pass === "string" ? body.backup_pass : undefined;
      if (backupSsid && backupSsid.length > 32) {
        return jsonResponse({ error: "backup_ssid exceeds 32 characters" }, 400);
      }
      if (backupPass && backupPass.length > 64) {
        return jsonResponse({ error: "backup_pass exceeds 64 characters" }, 400);
      }

      const dwell2g = typeof body.dwell_ms_2g === "number" && Number.isFinite(body.dwell_ms_2g)
        ? Math.max(0, Math.min(5000, Math.round(body.dwell_ms_2g)))
        : undefined;
      const dwell5g = typeof body.dwell_ms_5g === "number" && Number.isFinite(body.dwell_ms_5g)
        ? Math.max(0, Math.min(3000, Math.round(body.dwell_ms_5g)))
        : undefined;

      // Decrypt previous config (if any) before mutating
      const rawStored = existing.pending_config_enc || existing.config_enc || null;
      const rawWire = await unwrapConfigFromStorage(rawStored, env.CONFIG_KEK);
      const prevDecrypted = rawWire ? await decryptStationConfig(rawWire, existing.device_token) : null;

      // All validation passed — perform mutations now
      let effectiveStationId = stationId;
      if (willRename) {
        await db.renameStation(stationId, newStationIdRaw);
        effectiveStationId = newStationIdRaw;
      }

      await db.updateStationSettings(effectiveStationId, description, isCanary, targetVersion);
      if (otaUrl !== undefined) {
        await env.DB.prepare("UPDATE stations SET ota_url = ? WHERE station_id = ?").bind(otaUrl, effectiveStationId).run();
      }

      const descriptionChanged = description !== (existing.description || "");
      const hasExtendedConfig =
        hasPowerModeInput ||
        typeof body.powerbank_keepalive === "boolean" ||
        typeof body.light_sleep_enabled === "boolean" ||
        typeof body.backup_enabled === "boolean" ||
        backupSsid !== undefined ||
        backupPass !== undefined ||
        countryCode !== undefined ||
        dwell2g !== undefined ||
        dwell5g !== undefined;

      let configQueued = false;
      if (hasNetworksInput || hasExtendedConfig || willRename || descriptionChanged) {
        const effectiveNetworks = hasNetworksInput
          ? validatedNetworks
          : (prevDecrypted?.networks || []);

        const nextVer = (existing.config_version || 0) + 1;
        const envelope = await encryptStationConfig(
          {
            config_version: nextVer,
            station_id: effectiveStationId,
            description,
            power_mode: hasPowerModeInput
              ? (body.power_mode as number)
              : (typeof prevDecrypted?.power_mode === "number" ? prevDecrypted.power_mode : 0),
            powerbank_keepalive: typeof body.powerbank_keepalive === "boolean"
              ? body.powerbank_keepalive
              : Boolean(prevDecrypted?.powerbank_keepalive),
            light_sleep_enabled: typeof body.light_sleep_enabled === "boolean"
              ? body.light_sleep_enabled
              : (prevDecrypted?.light_sleep_enabled !== false),
            backup_enabled: typeof body.backup_enabled === "boolean"
              ? body.backup_enabled
              : Boolean(prevDecrypted?.backup_enabled),
            backup_ssid: backupSsid !== undefined ? backupSsid : (prevDecrypted?.backup_ssid || ""),
            backup_pass: backupPass !== undefined ? backupPass : (prevDecrypted?.backup_pass || ""),
            country_code: countryCode !== undefined ? countryCode : (prevDecrypted?.country_code || existing.country_code || "VN"),
            dwell_ms_2g: dwell2g !== undefined ? dwell2g : (typeof prevDecrypted?.dwell_ms_2g === "number" ? prevDecrypted.dwell_ms_2g : 0),
            dwell_ms_5g: dwell5g !== undefined ? dwell5g : (typeof prevDecrypted?.dwell_ms_5g === "number" ? prevDecrypted.dwell_ms_5g : 0),
            networks: effectiveNetworks
          },
          existing.device_token
        );
        const storedEnc = await wrapConfigForStorage(JSON.stringify(envelope), env.CONFIG_KEK);
        await db.queuePendingStationConfig(effectiveStationId, storedEnc, nextVer);
        configQueued = true;
      }

      invalidateMemoryCache(stationId);
      if (willRename) {
        invalidateMemoryCache(effectiveStationId);
      }

      return jsonResponse({
        success: true,
        station_id: effectiveStationId,
        renamed: willRename,
        config_queued: configQueued,
        message: `Station '${effectiveStationId}' settings updated successfully`
      });
    } catch (e: unknown) {
      return jsonResponse({ error: e instanceof Error ? e.message : "Failed to update station" }, 500);
    }
  }

  // 6. Delete / Remove Station (reject unknown mode strings instead of silently purging)
  if (subPath === "station/delete" && request.method === "POST") {
    try {
      const body = await request.json() as Record<string, unknown>;
      const stationId = typeof body.station_id === "string" ? body.station_id.trim() : "";
      const mode = typeof body.mode === "string" ? body.mode.trim().toLowerCase() : "";

      if (!stationId) {
        return jsonResponse({ error: "Missing required station_id" }, 400);
      }

      if (mode && !["hide", "purge", "permanent"].includes(mode)) {
        return jsonResponse({ error: `Unknown removal mode '${mode}' (expected hide, purge, or permanent)` }, 400);
      }

      let purgeData = body.purge_data === true;
      let keepToken = true;
      if (mode === "hide") {
        purgeData = false;
        keepToken = true;
      } else if (mode === "purge") {
        purgeData = true;
        keepToken = true;
      } else if (mode === "permanent" || body.permanent === true) {
        purgeData = body.purge_data !== false;
        keepToken = false;
      }

      await db.deleteStation(stationId, { purgeData, keepToken });
      invalidateMemoryCache(stationId);

      let msg = `Station '${stationId}' removed from dashboard`;
      if (!keepToken) {
        msg = `Station '${stationId}' permanently deleted${purgeData ? " along with all telemetry data" : ""}`;
      } else if (purgeData) {
        msg = `Station '${stationId}' removed from dashboard and all telemetry data purged (will auto-rejoin if it transmits again)`;
      } else {
        msg = `Station '${stationId}' removed from dashboard (historical data kept; will auto-rejoin if it transmits again)`;
      }

      return jsonResponse({
        success: true,
        mode: mode || (keepToken ? (purgeData ? "purge" : "hide") : "permanent"),
        message: msg
      });
    } catch (e: unknown) {
      return jsonResponse({ error: e instanceof Error ? e.message : "Failed to delete station" }, 500);
    }
  }

  // 6b. Restore Hidden / Archived Station
  if (subPath === "station/restore" && request.method === "POST") {
    try {
      const body = await request.json() as Record<string, unknown>;
      const stationId = typeof body.station_id === "string" ? body.station_id.trim() : "";
      if (!stationId) {
        return jsonResponse({ error: "Missing required station_id" }, 400);
      }
      await db.setStationHidden(stationId, false);
      invalidateMemoryCache(stationId);
      return jsonResponse({
        success: true,
        message: `Station '${stationId}' restored to dashboard`
      });
    } catch (e: unknown) {
      return jsonResponse({ error: e instanceof Error ? e.message : "Failed to restore station" }, 500);
    }
  }

  // 6c. Remove Monitored Network (SSID)
  if (subPath === "station/network/delete" && request.method === "POST") {
    try {
      const body = await request.json() as Record<string, unknown>;
      const stationId = typeof body.station_id === "string" ? body.station_id.trim() : "";
      const ssid = typeof body.ssid === "string" ? body.ssid.trim() : "";
      const purgeData = body.purge_data === true;

      if (!stationId || !ssid) {
        return jsonResponse({ error: "Missing required station_id or ssid" }, 400);
      }

      await db.deleteStationNetwork(stationId, ssid, purgeData);
      invalidateMemoryCache(stationId);
      return jsonResponse({
        success: true,
        message: purgeData
          ? `Network '${ssid}' removed from '${stationId}' and purged from database`
          : `Network '${ssid}' removed from '${stationId}' dashboard (historical data kept)`
      });
    } catch (e: unknown) {
      return jsonResponse({ error: e instanceof Error ? e.message : "Failed to remove monitored network" }, 500);
    }
  }

  // 7. Delete Measurements by Timeframe
  if (subPath === "data/delete" && request.method === "POST") {
    try {
      const body = await request.json() as Record<string, unknown>;
      const stationId = body.station_id && body.station_id !== "all" ? String(body.station_id).trim() : null;
      const fromTs = parseInt(String(body.from_timestamp), 10);
      const toTs = parseInt(String(body.to_timestamp), 10);
      const includeDiagnosticsHistory = body.include_diagnostics_history === true;

      if (isNaN(fromTs) || isNaN(toTs) || fromTs < 0 || toTs < fromTs) {
        return jsonResponse({ error: "Invalid timestamp range provided" }, 400);
      }

      const result = await db.deleteMeasurementsByTimeframe(stationId, fromTs, toTs, includeDiagnosticsHistory);
      invalidateMemoryCache(stationId || undefined);
      return jsonResponse({
        success: true,
        message: `Deleted ${result.deletedMeasurements} measurements, ${result.deletedChannels} channel scans, ${result.deletedAps} APs, ${result.deletedBt} BT summaries, ${result.deletedSensors} sensor readings, ${result.deleted802154} 802.15.4 scans, and ${result.deletedBattery} battery entries`,
        details: result
      });
    } catch (e: unknown) {
      return jsonResponse({ error: e instanceof Error ? e.message : "Failed to delete data" }, 500);
    }
  }

  // 8. Scan for Telemetry Outliers
  if (subPath === "outliers" && request.method === "GET") {
    try {
      const url = new URL(request.url);
      const stationId = url.searchParams.get("station_id") || "all";
      const outliers = await db.scanOutliers(stationId);
      return jsonResponse({
        success: true,
        station_id: stationId,
        count: outliers.length,
        outliers
      });
    } catch (e: unknown) {
      return jsonResponse({ error: e instanceof Error ? e.message : "Failed to scan outliers" }, 500);
    }
  }

  // 9. Delete Telemetry Outliers
  if (subPath === "outliers/delete" && request.method === "POST") {
    try {
      const body = await request.json() as Record<string, unknown>;
      if (body.purge_all) {
        const stationId = typeof body.station_id === "string" ? body.station_id : "all";
        const count = await db.purgeAllOutliers(stationId);
        invalidateMemoryCache(stationId !== "all" ? stationId : undefined);
        return jsonResponse({
          success: true,
          deleted_count: count,
          message: `Successfully purged ${count} outlier records`
        });
      }

      const items = Array.isArray(body.items) ? body.items : [];
      if (items.length === 0) {
        return jsonResponse({ error: "No outlier items specified for deletion" }, 400);
      }

      const count = await db.deleteOutlierItems(items as Array<{ table: string; id: number | string; station_id?: string; timestamp?: number }>);
      const affectedStations = new Set(items.map((i: { station_id?: string }) => i.station_id).filter(Boolean));
      if (affectedStations.size === 1) {
        invalidateMemoryCache(Array.from(affectedStations)[0] as string);
      } else {
        invalidateMemoryCache();
      }

      return jsonResponse({
        success: true,
        deleted_count: count,
        message: `Successfully deleted ${count} outlier records`
      });
    } catch (e: unknown) {
      return jsonResponse({ error: e instanceof Error ? e.message : "Failed to delete outliers" }, 500);
    }
  }

  // 10. Rename Environmental BLE Sensor per Station
  if (subPath === "sensor/rename" && request.method === "POST") {
    try {
      const body = await request.json() as Record<string, unknown>;
      const stationId = String(body.station_id || "").trim();
      const mac = String(body.mac || "").trim().toUpperCase();
      const customName = String(body.name ?? "").trim().slice(0, 64);

      if (!stationId || !mac) {
        return jsonResponse({ error: "Missing required station_id or mac" }, 400);
      }

      await db.setBleSensorName(stationId, mac, customName);
      invalidateMemoryCache(stationId);
      await db.invalidateOverviewCache(stationId);

      return jsonResponse({
        success: true,
        station_id: stationId,
        mac,
        name: customName,
        message: customName
          ? `Sensor '${mac}' renamed to '${customName}'`
          : `Custom name cleared for '${mac}'`
      });
    } catch (e: unknown) {
      return jsonResponse({ error: e instanceof Error ? e.message : "Failed to update sensor name" }, 500);
    }
  }

  // 10b. Enable/Disable Public API Sharing for an Environmental BLE Sensor
  if (subPath === "sensor/api-access" && request.method === "POST") {
    try {
      const body = await request.json() as Record<string, unknown>;
      const stationId = String(body.station_id || "").trim();
      const mac = String(body.mac || "").trim().toUpperCase();
      const apiEnabled = Boolean(body.api_enabled);

      if (!stationId || !mac) {
        return jsonResponse({ error: "Missing required station_id or mac" }, 400);
      }

      await db.setBleSensorApiEnabled(stationId, mac, apiEnabled);
      invalidateMemoryCache(stationId);
      await db.invalidateOverviewCache(stationId);

      return jsonResponse({
        success: true,
        station_id: stationId,
        mac,
        api_enabled: apiEnabled,
        message: apiEnabled
          ? `Public sensor API enabled for '${mac}'`
          : `Public sensor API disabled for '${mac}'`
      });
    } catch (e: unknown) {
      return jsonResponse({ error: e instanceof Error ? e.message : "Failed to update sensor API access" }, 500);
    }
  }

  // 11. Alerting & Webhook Configuration
  if (subPath === "alerts/config" && request.method === "GET") {
    const cfg = await db.getAlertConfig();
    return jsonResponse({
      success: true,
      config: cfg
        ? {
            ...cfg,
            enabled: !!cfg.enabled,
            alert_captive_portal: !!cfg.alert_captive_portal,
            alert_outage: !!cfg.alert_outage,
            webhook_url_masked: maskWebhookUrl(cfg.webhook_url),
            has_webhook_url: Boolean(cfg.webhook_url || env.ALERT_WEBHOOK_URL),
            has_telegram_secret: Boolean(env.TELEGRAM_BOT_TOKEN),
            webhook_url: undefined // Never echo raw webhook secret back
          }
        : {
            enabled: false,
            webhook_type: "discord",
            webhook_url_masked: "",
            has_webhook_url: Boolean(env.ALERT_WEBHOOK_URL),
            has_telegram_secret: Boolean(env.TELEGRAM_BOT_TOKEN),
            telegram_chat_id: env.TELEGRAM_CHAT_ID || "",
            offline_minutes: 45,
            battery_low_mv: 3450,
            airtime_high_pct: 75,
            sensor_batt_low_pct: 15,
            sensor_temp_min: null,
            sensor_temp_max: null,
            alert_captive_portal: true,
            alert_outage: true,
            cooldown_minutes: 60
          }
    });
  }

  if (subPath === "alerts/config" && request.method === "POST") {
    try {
      const body = await request.json() as Record<string, unknown>;
      const existing = await db.getAlertConfig();
      const webhookType = body.webhook_type === "discord" || body.webhook_type === "telegram" ? body.webhook_type : "generic";

      // Preserve existing webhook URL when field left blank unless clear_webhook is explicitly requested
      let webhookUrl: string | null = existing?.webhook_url ?? null;
      if (body.clear_webhook === true) {
        webhookUrl = null;
      } else if (typeof body.webhook_url === "string" && body.webhook_url.trim()) {
        const candidate = body.webhook_url.trim();
        if (webhookType !== "telegram" && !isValidWebhookUrl(candidate)) {
          return jsonResponse({ error: "webhook_url must be a valid https:// URL" }, 400);
        }
        webhookUrl = candidate;
      }

      const toNum = (v: unknown, fallback: number, min: number, max: number) => {
        const n = Number(v);
        return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
      };
      const toOptNum = (v: unknown): number | null => {
        if (v === null || v === "" || v === undefined) return null;
        const n = Number(v);
        return Number.isFinite(n) ? n : null;
      };

      await db.saveAlertConfig({
        enabled: body.enabled ? 1 : 0,
        webhook_type: webhookType,
        webhook_url: webhookUrl,
        telegram_chat_id: typeof body.telegram_chat_id === "string" ? body.telegram_chat_id.trim() || null : (existing?.telegram_chat_id ?? null),
        offline_minutes: Math.round(toNum(body.offline_minutes, 45, 15, 1440)),
        battery_low_mv: Math.round(toNum(body.battery_low_mv, 3450, 2800, 4150)),
        airtime_high_pct: toNum(body.airtime_high_pct, 75, 10, 100),
        sensor_batt_low_pct: Math.round(toNum(body.sensor_batt_low_pct, 15, 0, 100)),
        sensor_temp_min: toOptNum(body.sensor_temp_min),
        sensor_temp_max: toOptNum(body.sensor_temp_max),
        alert_captive_portal: body.alert_captive_portal === false ? 0 : 1,
        alert_outage: body.alert_outage === false ? 0 : 1,
        cooldown_minutes: Math.round(toNum(body.cooldown_minutes, 60, 5, 1440)),
        updated_at: Math.floor(Date.now() / 1000)
      });

      return jsonResponse({ success: true, message: "Alert configuration saved" });
    } catch (e: unknown) {
      return jsonResponse({ error: e instanceof Error ? e.message : "Failed to save alert configuration" }, 500);
    }
  }

  if (subPath === "alerts/test" && request.method === "POST") {
    const cfg = await db.getAlertConfig();
    if (!cfg) {
      return jsonResponse({ error: "Save alert settings before sending a test notification" }, 400);
    }
    const result = await sendAlertNotification(
      cfg,
      env,
      "kreier/wifi Test Alert",
      "Webhook notification channel is configured and working.",
      "resolved"
    );
    return result.ok
      ? jsonResponse({ success: true, message: "Test alert sent successfully" })
      : jsonResponse({ error: result.error || "Failed to send test alert" }, 502);
  }

  if (subPath === "alerts/history" && request.method === "GET") {
    const history = await db.listAlertStates(50);
    return jsonResponse({ success: true, alerts: history });
  }

  return jsonResponse({ error: "Unknown admin endpoint" }, 404);
}
