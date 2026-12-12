import { Env, MonitoredNetworkItem } from "./types";
import { Database } from "./db";
import { invalidateMemoryCache } from "./api";
import { encryptStationConfig, decryptStationConfig } from "./crypto";

// Helper for constant-time or secure string comparison
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

// Convert ArrayBuffer to URL-safe Base64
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

// Convert URL-safe Base64 to ArrayBuffer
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
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function generateAdminToken(username: string, env: Env): Promise<string> {
  const secret = env.ADMIN_PASSWORD || env.MASTER_PHRASE || "wifi-admin-fallback-secret";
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

  const parts = token.split(".");
  if (parts.length !== 3) return { valid: false };

  const [username, expiryStr, sigB64] = parts;
  const expiry = parseInt(expiryStr, 10);
  if (isNaN(expiry) || Date.now() > expiry) {
    return { valid: false };
  }

  // Verify username matches configured admin
  const configuredUser = env.ADMIN_USERNAME || "admin";
  if (!timingSafeEqual(username, configuredUser)) {
    return { valid: false };
  }

  const secret = env.ADMIN_PASSWORD || env.MASTER_PHRASE || "wifi-admin-fallback-secret";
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

function jsonResponse(data: any, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Admin-Token"
    }
  });
}

export async function handleAdminApi(subPath: string, request: Request, env: Env): Promise<Response> {
  const db = new Database(env);

  // 1. Admin Login Endpoint (Unauthenticated)
  if (subPath === "login" && request.method === "POST") {
    try {
      const body = await request.json() as any;
      const username = (body.username || "").trim();
      const password = (body.password || "").trim();

      const expectedUser = (env.ADMIN_USERNAME || "admin").trim();
      const expectedPass = (env.ADMIN_PASSWORD || "change_me_in_production").trim();

      if (!timingSafeEqual(username, expectedUser) || !timingSafeEqual(password, expectedPass)) {
        return jsonResponse({ error: "Invalid username or password" }, 401);
      }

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
  let authHeader = request.headers.get("Authorization");
  let token = authHeader?.startsWith("Bearer ") ? authHeader.substring(7) : request.headers.get("X-Admin-Token");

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

      // Calculate database totals
      const totalBytes = tableStats.reduce((acc, t) => acc + t.bytes_estimate, 0);
      const totalRows = tableStats.reduce((acc, t) => acc + t.count, 0);

      // Calculate fleet collection timeframes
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
    } catch (e: any) {
      console.error("[Admin Overview Error]:", e);
      return jsonResponse({ error: e.message || "Failed to load database overview" }, 500);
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

      const rawEnc = station.pending_config_enc || station.config_enc || null;
      const decrypted = rawEnc ? await decryptStationConfig(rawEnc, station.device_token) : null;

      return jsonResponse({
        success: true,
        station_id: station.station_id,
        description: station.description || "",
        firmware_version: station.firmware_version || null,
        board_type: station.board_type || null,
        is_canary: !!station.is_canary,
        target_version: station.target_version || null,
        has_config: !!rawEnc,
        has_pending_config: !!station.pending_config_enc,
        config_version: station.config_version || 0,
        config_synced_at: station.config_synced_at || null,
        power_mode: typeof decrypted?.power_mode === "number" ? decrypted.power_mode : 0,
        networks: decrypted?.networks || []
      });
    } catch (e: any) {
      return jsonResponse({ error: e.message || "Failed to load station config" }, 500);
    }
  }

  // 5. Update Station Configuration
  if (subPath === "station/update" && request.method === "POST") {
    try {
      const body = await request.json() as any;
      const stationId = (body.station_id || "").trim();
      const newStationIdRaw = typeof body.new_station_id === "string" ? body.new_station_id.trim() : "";
      const description = (body.description || "").trim();
      const isCanary = body.is_canary ? 1 : 0;
      const targetVersion = body.target_version ? String(body.target_version).trim() : null;

      if (!stationId) {
        return jsonResponse({ error: "Missing required station_id" }, 400);
      }

      const existing = await db.getStationById(stationId);
      if (!existing) {
        return jsonResponse({ error: `Station '${stationId}' not found` }, 404);
      }

      let effectiveStationId = stationId;
      let renamed = false;

      if (newStationIdRaw && newStationIdRaw !== stationId) {
        if (newStationIdRaw.length > 63) {
          return jsonResponse({ error: "Station name must be 63 characters or fewer" }, 400);
        }
        const conflict = await db.getStationById(newStationIdRaw);
        if (conflict) {
          return jsonResponse({ error: `Station '${newStationIdRaw}' already exists` }, 409);
        }
        await db.renameStation(stationId, newStationIdRaw);
        effectiveStationId = newStationIdRaw;
        renamed = true;
      }

      await db.updateStationSettings(effectiveStationId, description, isCanary, targetVersion);

      let configQueued = false;
      const hasNetworksInput = Array.isArray(body.networks);
      const hasPowerModeInput = typeof body.power_mode === "number" && Number.isInteger(body.power_mode) && body.power_mode >= 0 && body.power_mode <= 3;
      const descriptionChanged = description !== (existing.description || "");

      if (hasNetworksInput || hasPowerModeInput || renamed || descriptionChanged) {
        let effectiveNetworks: MonitoredNetworkItem[] = [];
        const rawEnc = existing.pending_config_enc || existing.config_enc || null;
        const prevDecrypted = rawEnc ? await decryptStationConfig(rawEnc, existing.device_token) : null;
        const effectivePowerMode = hasPowerModeInput
          ? body.power_mode
          : (typeof prevDecrypted?.power_mode === "number" ? prevDecrypted.power_mode : 0);
        const powerModeChanged = hasPowerModeInput && (!prevDecrypted || prevDecrypted.power_mode !== effectivePowerMode);

        if (hasNetworksInput) {
          const rawNets = body.networks as any[];
          if (rawNets.length > 5) {
            return jsonResponse({ error: "Maximum 5 monitored Wi-Fi networks allowed" }, 400);
          }
          for (const item of rawNets) {
            const ssid = typeof item?.ssid === "string" ? item.ssid.trim() : "";
            const password = typeof item?.password === "string" ? item.password : "";
            if (!ssid) {
              return jsonResponse({ error: "Wi-Fi SSID cannot be empty" }, 400);
            }
            if (ssid.length > 32) {
              return jsonResponse({ error: `SSID '${ssid}' exceeds 32 characters` }, 400);
            }
            if (password.length > 64) {
              return jsonResponse({ error: `Password for '${ssid}' exceeds 64 characters` }, 400);
            }
            effectiveNetworks.push({ ssid, password });
          }
          if (effectiveNetworks.length === 0) {
            return jsonResponse({ error: "At least one monitored Wi-Fi network is required" }, 400);
          }
        } else if (prevDecrypted && Array.isArray(prevDecrypted.networks) && prevDecrypted.networks.length > 0) {
          effectiveNetworks = prevDecrypted.networks;
        }

        if (effectiveNetworks.length > 0 || renamed || descriptionChanged || powerModeChanged) {
          const nextVer = (existing.config_version || 0) + 1;
          const envelope = await encryptStationConfig(
            {
              config_version: nextVer,
              station_id: effectiveStationId,
              description,
              power_mode: effectivePowerMode,
              networks: effectiveNetworks
            },
            existing.device_token
          );
          await db.queuePendingStationConfig(effectiveStationId, JSON.stringify(envelope), nextVer);
          configQueued = true;
        }
      }

      invalidateMemoryCache(stationId);
      if (renamed) {
        invalidateMemoryCache(effectiveStationId);
      }

      return jsonResponse({
        success: true,
        station_id: effectiveStationId,
        renamed,
        config_queued: configQueued,
        message: `Station '${effectiveStationId}' settings updated successfully`
      });
    } catch (e: any) {
      return jsonResponse({ error: e.message || "Failed to update station" }, 500);
    }
  }

  // 6. Delete / Remove Station
  if (subPath === "station/delete" && request.method === "POST") {
    try {
      const body = await request.json() as any;
      const stationId = (body.station_id || "").trim();
      const mode = typeof body.mode === "string" ? body.mode.trim().toLowerCase() : "";

      if (!stationId) {
        return jsonResponse({ error: "Missing required station_id" }, 400);
      }

      let purgeData = body.purge_data !== false;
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
    } catch (e: any) {
      return jsonResponse({ error: e.message || "Failed to delete station" }, 500);
    }
  }

  // 6b. Restore Hidden / Archived Station
  if (subPath === "station/restore" && request.method === "POST") {
    try {
      const body = await request.json() as any;
      const stationId = (body.station_id || "").trim();
      if (!stationId) {
        return jsonResponse({ error: "Missing required station_id" }, 400);
      }
      await db.setStationHidden(stationId, false);
      invalidateMemoryCache(stationId);
      return jsonResponse({
        success: true,
        message: `Station '${stationId}' restored to dashboard`
      });
    } catch (e: any) {
      return jsonResponse({ error: e.message || "Failed to restore station" }, 500);
    }
  }

  // 6c. Remove Monitored Network (SSID) from Station Dashboard / Database
  if (subPath === "station/network/delete" && request.method === "POST") {
    try {
      const body = await request.json() as any;
      const stationId = (body.station_id || "").trim();
      const ssid = (body.ssid || "").trim();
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
    } catch (e: any) {
      return jsonResponse({ error: e.message || "Failed to remove monitored network" }, 500);
    }
  }

  // 7. Delete Measurements by Timeframe
  if (subPath === "data/delete" && request.method === "POST") {
    try {
      const body = await request.json() as any;
      const stationId = body.station_id && body.station_id !== "all" ? String(body.station_id).trim() : null;
      const fromTs = parseInt(body.from_timestamp, 10);
      const toTs = parseInt(body.to_timestamp, 10);

      if (isNaN(fromTs) || isNaN(toTs) || fromTs < 0 || toTs < fromTs) {
        return jsonResponse({ error: "Invalid timestamp range provided" }, 400);
      }

      const result = await db.deleteMeasurementsByTimeframe(stationId, fromTs, toTs);
      invalidateMemoryCache(stationId || undefined);
      return jsonResponse({
        success: true,
        message: `Deleted ${result.deletedMeasurements} measurements, ${result.deletedChannels} channel records, ${result.deletedAps} AP scans, ${result.deletedBt} Bluetooth summaries, and ${result.deletedBattery} battery entries`,
        details: result
      });
    } catch (e: any) {
      return jsonResponse({ error: e.message || "Failed to delete data" }, 500);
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
    } catch (e: any) {
      return jsonResponse({ error: e.message || "Failed to scan outliers" }, 500);
    }
  }

  // 9. Delete Telemetry Outliers
  if (subPath === "outliers/delete" && request.method === "POST") {
    try {
      const body = await request.json() as any;
      if (body.purge_all) {
        const stationId = body.station_id || "all";
        const count = await db.purgeAllOutliers(stationId);
        invalidateMemoryCache(stationId !== "all" ? stationId : undefined);
        return jsonResponse({
          success: true,
          deleted_count: count,
          message: `Successfully purged ${count} outlier records fleet-wide`
        });
      }

      const items = Array.isArray(body.items) ? body.items : [];
      if (items.length === 0) {
        return jsonResponse({ error: "No outlier items specified for deletion" }, 400);
      }

      const count = await db.deleteOutlierItems(items);
      const affectedStations = new Set(items.map((i: any) => i.station_id).filter(Boolean));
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
    } catch (e: any) {
      return jsonResponse({ error: e.message || "Failed to delete outliers" }, 500);
    }
  }

  // 10. Rename Environmental BLE Sensor per Station
  if (subPath === "sensor/rename" && request.method === "POST") {
    try {
      const body = await request.json() as any;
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
    } catch (e: any) {
      return jsonResponse({ error: e.message || "Failed to update sensor name" }, 500);
    }
  }

  return jsonResponse({ error: "Unknown admin endpoint" }, 404);
}
