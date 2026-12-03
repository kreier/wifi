import {
  Env,
  MeasurementRecord,
  ScanSurveyRecord,
  ChannelUtilizationRecord,
  BluetoothRecord,
  BluetoothPayload,
  NetworkDiagnosticsPayload,
  InactiveSurveyRecord,
  InactiveBluetoothRecord
} from "./types";
import { Database } from "./db";

// In-memory cache for ultra-fast isolate hits (< 1ms, 0 D1 reads)
const ISOLATE_CACHE = new Map<string, { cachedAt: number; data: string }>();
const HISTORY_CACHE = new Map<string, { cachedAt: number; data: string }>();
let STATIONS_CACHE: { cachedAt: number; data: string } | null = null;
const CACHE_TTL_SEC = 21600; // 6 hours — kept fresh incrementally on every /data telemetry POST
const HISTORY_CACHE_TTL_SEC = 600; // 10 minutes for lazy 48h/7d chart requests
const STATIONS_CACHE_TTL_SEC = 60; // 1 minute cache for station list

export function invalidateMemoryCache(stationId?: string) {
  if (stationId) {
    ISOLATE_CACHE.delete(stationId);
    for (const key of HISTORY_CACHE.keys()) {
      if (key.startsWith(`${stationId}:`)) {
        HISTORY_CACHE.delete(key);
      }
    }
  } else {
    ISOLATE_CACHE.clear();
    HISTORY_CACHE.clear();
  }
  STATIONS_CACHE = null;
}

export interface TelemetryCachePatch {
  serverNow: number;
  description?: string | null;
  firmware_version?: string;
  board_type?: string;
  battery_mv?: number;
  measurements: MeasurementRecord[];
  surveys: ScanSurveyRecord[];
  latestScanTimestamp: number | null;
  latestScanDuration: number | null;
  batteryRecords: { station_id: string; timestamp: number; battery_mv: number }[];
  channelRecords: ChannelUtilizationRecord[];
  latestChannelTimestamp: number | null;
  bluetoothUpdates: { timestamp: number; payload: BluetoothPayload }[];
  diagnosticsUpdates: { timestamp: number; payload: NetworkDiagnosticsPayload }[];
  daily30MinUpdates: {
    date: string;
    interval_index: number;
    start_timestamp: number;
    channel_max_airtime: string | null;
    ble_max_unique: number;
    classic_max: number;
    battery_mv: number | null;
  }[];
}

/**
 * Incrementally patches the cached station overview JSON on incoming /data telemetry
 * so dashboard refreshes avoid full multi-table D1 rebuilds every 10 minutes.
 * Costs at most 1 row read + 1 row write when a cached overview exists (0 if nobody is viewing).
 */
export async function patchOverviewCacheOnTelemetry(
  env: Env,
  stationId: string,
  patch: TelemetryCachePatch
): Promise<void> {
  // Always clear station list & extended history caches for this station
  STATIONS_CACHE = null;
  for (const key of HISTORY_CACHE.keys()) {
    if (key.startsWith(`${stationId}:`)) {
      HISTORY_CACHE.delete(key);
    }
  }

  const now = patch.serverNow;
  const db = new Database(env);

  // 1. Check L1 isolate memory first, then L2 D1 cache (1 row read)
  let rawJson: string | null = null;
  const mem = ISOLATE_CACHE.get(stationId);
  if (mem && (now - mem.cachedAt) < CACHE_TTL_SEC) {
    rawJson = mem.data;
  } else {
    const d1Cached = await db.getOverviewCacheWithMeta(stationId, CACHE_TTL_SEC);
    if (d1Cached) {
      rawJson = d1Cached.data;
    }
  }

  // If no active cache exists (station hasn't been viewed recently), do nothing (0 extra reads/writes)
  if (!rawJson) {
    return;
  }

  try {
    const overview = JSON.parse(rawJson);

    // Force a clean full rebuild once every 6 hours to prevent any drift
    const rebuiltAt = typeof overview.rebuilt_at === "number" ? overview.rebuilt_at : 0;
    if (!rebuiltAt || (now - rebuiltAt) >= CACHE_TTL_SEC) {
      ISOLATE_CACHE.delete(stationId);
      await db.invalidateOverviewCache(stationId);
      return;
    }

    // 2. Patch station metadata
    if (overview.station) {
      overview.station.last_seen = now;
      if (patch.description) overview.station.description = patch.description;
      if (patch.firmware_version) overview.station.firmware_version = patch.firmware_version;
      if (patch.board_type) overview.station.board_type = patch.board_type;
      if (patch.battery_mv !== undefined) overview.station.battery_mv = patch.battery_mv;
    }

    const cutoff26h = now - 26 * 3600;
    const cutoff24h = now - 24 * 3600;
    const cutoff30d = now - 30 * 86400;

    // 3. Patch measurements (latest_measurements + recent_history)
    if (patch.measurements.length > 0) {
      const latestMap = new Map<string, MeasurementRecord>();
      for (const m of (overview.latest_measurements || []) as MeasurementRecord[]) {
        if (m.ssid) latestMap.set(m.ssid, m);
      }
      const histMap = new Map<string, MeasurementRecord>();
      for (const m of (overview.recent_history || []) as MeasurementRecord[]) {
        if (m.timestamp >= cutoff26h) {
          histMap.set(`${m.ssid}|${m.timestamp}`, m);
        }
      }
      for (const m of patch.measurements) {
        const curLatest = latestMap.get(m.ssid);
        if (!curLatest || m.timestamp >= curLatest.timestamp) {
          latestMap.set(m.ssid, m);
        }
        if (m.timestamp >= cutoff26h) {
          histMap.set(`${m.ssid}|${m.timestamp}`, m);
        }
      }
      overview.latest_measurements = Array.from(latestMap.values()).sort((a, b) =>
        (a.ssid || "").localeCompare(b.ssid || "")
      );
      overview.recent_history = Array.from(histMap.values()).sort((a, b) => a.timestamp - b.timestamp);
    }

    // 4. Patch Wi-Fi survey & discovered APs
    if (patch.surveys.length > 0 && patch.latestScanTimestamp) {
      overview.latest_survey = patch.surveys;
      if (patch.latestScanDuration !== null) {
        overview.latest_scan_duration_ms = patch.latestScanDuration;
      }

      const apMap = new Map<string, InactiveSurveyRecord>();
      for (const ap of (overview.all_discovered_aps || []) as InactiveSurveyRecord[]) {
        const k = (ap.bssid || "").trim().toUpperCase();
        if (k) apMap.set(k, ap);
      }
      for (const s of patch.surveys) {
        const k = (s.bssid || "").trim().toUpperCase();
        if (!k) continue;
        const prev = apMap.get(k);
        apMap.set(k, {
          ssid: s.ssid ?? prev?.ssid ?? null,
          bssid: k,
          channel: s.channel ?? prev?.channel ?? null,
          rssi: prev?.rssi != null && s.rssi != null ? Math.max(prev.rssi, s.rssi) : (s.rssi ?? prev?.rssi ?? null),
          quality: prev?.quality != null && s.quality != null ? Math.max(prev.quality, s.quality) : (s.quality ?? prev?.quality ?? null),
          encryption: s.encryption ?? prev?.encryption ?? null,
          phy_mode: s.phy_mode ?? prev?.phy_mode ?? null,
          band: s.band ?? prev?.band ?? "2.4 GHz",
          last_seen: Math.max(patch.latestScanTimestamp, prev?.last_seen ?? 0)
        });
      }
      const allAps = Array.from(apMap.values())
        .sort((a, b) => b.last_seen - a.last_seen)
        .slice(0, 300);
      overview.all_discovered_aps = allAps;
      overview.inactive_survey = db.deriveInactiveSurveys(patch.latestScanTimestamp, patch.surveys, allAps);
    }

    // 5. Patch battery_history
    if (patch.batteryRecords.length > 0) {
      const batMap = new Map<number, { timestamp: number; battery_mv: number }>();
      for (const b of (overview.battery_history || []) as { timestamp: number; battery_mv: number }[]) {
        if (b.timestamp >= cutoff30d) batMap.set(b.timestamp, b);
      }
      for (const b of patch.batteryRecords) {
        if (b.timestamp >= cutoff30d) {
          batMap.set(b.timestamp, { timestamp: b.timestamp, battery_mv: b.battery_mv });
        }
      }
      overview.battery_history = Array.from(batMap.values()).sort((a, b) => a.timestamp - b.timestamp);
    }

    // 6. Patch channel_utilization & latest_channel_utilization
    if (patch.channelRecords.length > 0) {
      const chMap = new Map<string, ChannelUtilizationRecord>();
      for (const c of (overview.channel_utilization || []) as ChannelUtilizationRecord[]) {
        if (c.timestamp >= cutoff26h) {
          chMap.set(`${c.timestamp}|${c.channel}`, c);
        }
      }
      for (const c of patch.channelRecords) {
        if (c.timestamp >= cutoff26h) {
          chMap.set(`${c.timestamp}|${c.channel}`, c);
        }
      }
      const mergedChannels = Array.from(chMap.values()).sort((a, b) =>
        a.timestamp !== b.timestamp ? a.timestamp - b.timestamp : a.channel - b.channel
      );
      overview.channel_utilization = mergedChannels;

      if (patch.latestChannelTimestamp) {
        const latestSlice = patch.channelRecords
          .filter(c => c.timestamp === patch.latestChannelTimestamp)
          .sort((a, b) => a.channel - b.channel);
        if (latestSlice.length > 0) {
          const curLatestTs = overview.latest_channel_utilization?.[0]?.timestamp ?? 0;
          if (patch.latestChannelTimestamp >= curLatestTs) {
            overview.latest_channel_utilization = latestSlice;
          }
        }
      }
    }

    // 7. Patch Bluetooth telemetry
    if (patch.bluetoothUpdates.length > 0) {
      const btHistMap = new Map<number, BluetoothRecord>();
      for (const b of (overview.bluetooth_history || []) as BluetoothRecord[]) {
        if (b.timestamp >= cutoff26h) btHistMap.set(b.timestamp, b);
      }

      const devMap = new Map<string, InactiveBluetoothRecord>();
      for (const d of (overview.recent_bluetooth_devices || []) as InactiveBluetoothRecord[]) {
        if (d.last_seen >= cutoff24h) {
          const k = (d.address || d.fingerprint || "").trim().toUpperCase();
          if (k) devMap.set(k, { ...d, is_active: false });
        }
      }

      const activeKeys = new Set<string>();
      for (const upd of patch.bluetoothUpdates) {
        const bt = upd.payload;
        const bleUnique = bt.ble_unique_devices ?? 0;
        const blePub = bt.ble_public_macs ?? 0;
        const bleRand = (bt.ble_random_macs !== undefined && bt.ble_random_macs > 0)
          ? bt.ble_random_macs
          : (bleUnique > blePub ? (bleUnique - blePub) : 0);
        const devicesJson = JSON.stringify({
          ble_devices: bt.ble_devices ?? [],
          classic_devices: bt.classic_devices ?? []
        });

        const summaryRow: BluetoothRecord = {
          station_id: stationId,
          timestamp: upd.timestamp,
          ble_total_packets: bt.ble_total_packets ?? 0,
          ble_total_macs: bt.ble_total_macs ?? 0,
          ble_unique_devices: bleUnique,
          ble_random_macs: bleRand,
          ble_public_macs: blePub,
          ble_beacons: bt.ble_categories?.beacons ?? 0,
          ble_smartphones: bt.ble_categories?.smartphones ?? 0,
          ble_wearables: bt.ble_categories?.wearables ?? 0,
          ble_audio: bt.ble_categories?.audio ?? 0,
          ble_other: bt.ble_categories?.other ?? 0,
          classic_total: bt.classic_total ?? 0,
          scan_duration_ms: bt.scan_duration_ms ?? null
        };

        if (upd.timestamp >= cutoff26h) {
          btHistMap.set(upd.timestamp, summaryRow);
        }

        const prevLatest = overview.latest_bluetooth as BluetoothRecord | null;
        if (!prevLatest || upd.timestamp >= prevLatest.timestamp) {
          overview.latest_bluetooth = {
            ...summaryRow,
            devices_json: devicesJson !== '{"ble_devices":[],"classic_devices":[]}'
              ? devicesJson
              : (prevLatest?.devices_json ?? devicesJson)
          };
        }

        for (const d of (bt.ble_devices || [])) {
          const k = (d.address || d.fingerprint || "").trim().toUpperCase();
          if (!k) continue;
          activeKeys.add(k);
          const prev = devMap.get(k);
          devMap.set(k, {
            type: "ble",
            address: d.address,
            addr_type: d.addr_type,
            name: d.name,
            vendor: d.vendor,
            category: d.category,
            rssi: typeof d.rssi === "number"
              ? (prev?.rssi != null ? Math.max(prev.rssi, d.rssi) : d.rssi)
              : (prev?.rssi ?? null),
            fingerprint: d.fingerprint,
            last_seen: Math.max(upd.timestamp, prev?.last_seen ?? 0),
            is_active: true
          });
        }
        for (const cd of (bt.classic_devices || [])) {
          const k = (cd.address || "").trim().toUpperCase();
          if (!k) continue;
          activeKeys.add(k);
          const prev = devMap.get(k);
          devMap.set(k, {
            type: "classic",
            address: cd.address,
            name: cd.name,
            dev_class: cd.dev_class,
            cod: cd.cod,
            rssi: typeof cd.rssi === "number"
              ? (prev?.rssi != null ? Math.max(prev.rssi, cd.rssi) : cd.rssi)
              : (prev?.rssi ?? null),
            last_seen: Math.max(upd.timestamp, prev?.last_seen ?? 0),
            is_active: true
          });
        }
      }

      if (activeKeys.size > 0) {
        for (const [k, v] of devMap) {
          v.is_active = activeKeys.has(k);
        }
      }

      overview.bluetooth_history = Array.from(btHistMap.values()).sort((a, b) => a.timestamp - b.timestamp);
      const recentBtList = Array.from(devMap.values()).sort((a, b) => b.last_seen - a.last_seen);
      overview.recent_bluetooth_devices = recentBtList;
      overview.inactive_bluetooth = recentBtList;
    }

    // 8. Patch daily_30min_summaries
    if (patch.daily30MinUpdates.length > 0) {
      const cutoff28d = now - 28 * 86400;
      const slotMap = new Map<string, any>();
      for (const s of (overview.daily_30min_summaries || [])) {
        if ((s.start_timestamp ?? 0) >= cutoff28d) {
          slotMap.set(`${s.date}|${s.interval_index}`, s);
        }
      }
      for (const u of patch.daily30MinUpdates) {
        const key = `${u.date}|${u.interval_index}`;
        const prev = slotMap.get(key);
        slotMap.set(key, {
          station_id: stationId,
          date: u.date,
          interval_index: u.interval_index,
          start_timestamp: u.start_timestamp,
          channel_max_airtime: u.channel_max_airtime ?? prev?.channel_max_airtime ?? "[]",
          ble_max_unique: Math.max(prev?.ble_max_unique ?? 0, u.ble_max_unique),
          classic_max: Math.max(prev?.classic_max ?? 0, u.classic_max),
          battery_mv: u.battery_mv ?? prev?.battery_mv ?? null
        });
      }
      overview.daily_30min_summaries = Array.from(slotMap.values()).sort(
        (a, b) => (a.start_timestamp ?? 0) - (b.start_timestamp ?? 0)
      );
    }

    // 9. Patch diagnostics if updated
    if (patch.diagnosticsUpdates.length > 0) {
      const diagMap = new Map<string, any>();
      for (const d of (overview.diagnostics || [])) {
        if (d.ssid) diagMap.set(d.ssid, d);
      }
      for (const upd of patch.diagnosticsUpdates) {
        const d = upd.payload;
        const ssid = d.ssid || "primary";
        diagMap.set(ssid, {
          station_id: stationId,
          ssid,
          timestamp: upd.timestamp,
          gateway_ip: d.gateway_ip ?? null,
          gateway_vendor: d.gateway_vendor ?? "Unknown",
          web_exposed: d.web_exposed ? 1 : 0,
          login_url: d.login_url ?? null,
          https_redirect: d.https_redirect ? 1 : 0,
          mtu_1500_ok: d.mtu_1500_ok ? 1 : 0,
          mtu_1492_ok: d.mtu_1492_ok ? 1 : 0,
          mtu_1420_ok: d.mtu_1420_ok ? 1 : 0,
          dns_ipv4_ms: d.dns_ipv4_ms ?? null,
          dns_ipv6_ms: d.dns_ipv6_ms ?? null,
          dns_ipv6_timeout: d.dns_ipv6_timeout ? 1 : 0,
          dns_rebind_blocked: d.dns_rebind_blocked ? 1 : 0,
          captive_portal_detected: d.captive_portal_detected ? 1 : 0,
          open_ports: d.open_ports ?? null,
          details_json: d.details_json ?? null
        });
      }
      overview.diagnostics = Array.from(diagMap.values()).sort((a, b) => b.timestamp - a.timestamp);
    }

    const updatedJson = JSON.stringify(overview);
    ISOLATE_CACHE.set(stationId, { cachedAt: now, data: updatedJson });
    await db.setOverviewCache(stationId, updatedJson);
  } catch (err) {
    console.error("[Cache] Incremental patch failed, falling back to invalidation:", err);
    ISOLATE_CACHE.delete(stationId);
    await db.invalidateOverviewCache(stationId);
  }
}

export async function handleApiStations(_request: Request, env: Env): Promise<Response> {
  const now = Math.floor(Date.now() / 1000);

  if (STATIONS_CACHE && (now - STATIONS_CACHE.cachedAt) < STATIONS_CACHE_TTL_SEC) {
    return new Response(STATIONS_CACHE.data, {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        "X-Cache": "HIT-ISOLATE",
        "Cache-Control": "public, max-age=60"
      }
    });
  }

  const db = new Database(env);
  const stations = await db.listStations();
  const payload = JSON.stringify({ stations });

  STATIONS_CACHE = { cachedAt: now, data: payload };

  return new Response(payload, {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "X-Cache": "MISS",
      "Cache-Control": "public, max-age=60"
    }
  });
}

export async function handleApiStationDetail(stationId: string, _request: Request, env: Env): Promise<Response> {
  const now = Math.floor(Date.now() / 1000);

  // 1. Level 1 Cache: In-memory Map in Worker isolate (0 D1 reads, < 1ms)
  const memCached = ISOLATE_CACHE.get(stationId);
  if (memCached && (now - memCached.cachedAt) < CACHE_TTL_SEC) {
    return new Response(memCached.data, {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        "X-Cache": "HIT-ISOLATE",
        "Cache-Control": "public, max-age=30, must-revalidate"
      }
    });
  }

  const db = new Database(env);

  // 2. Level 2 Cache: D1 temporary dataset table (costs only 1 row read on cold isolate!)
  const d1Cached = await db.getOverviewCache(stationId, CACHE_TTL_SEC);
  if (d1Cached) {
    ISOLATE_CACHE.set(stationId, { cachedAt: now, data: d1Cached });
    return new Response(d1Cached, {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        "X-Cache": "HIT-D1",
        "Cache-Control": "public, max-age=30, must-revalidate"
      }
    });
  }

  // 3. Cache Miss: Query optimized minimal 24h raw window + 28d 30-min summaries
  const station = await db.getStationById(stationId);

  if (!station || station.is_hidden) {
    return new Response(JSON.stringify({ error: "Station not found" }), {
      status: 404,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*"
      }
    });
  }

  // Remove secret token before returning public metadata
  const publicMeta = {
    station_id: station.station_id,
    description: station.description,
    created_at: station.created_at,
    last_seen: station.last_seen,
    firmware_version: station.firmware_version ?? null,
    board_type: station.board_type ?? null,
    battery_mv: station.battery_mv ?? null
  };

  const since24h = now - 86400;
  const since48h = now - 48 * 3600;

  const [
    latestMeasurements,
    latestSurveyMeta,
    allDiscoveredAps,
    recentMeasurements,
    dailySummaries,
    diagnostics,
    channelUtilization,
    rawBattery48h,
    latestBluetooth,
    daily30MinSummaries
  ] = await Promise.all([
    db.getLatestMeasurements(stationId),
    db.getLatestSurveyWithTimestamp(stationId),
    db.getAllDiscoveredAps(stationId),
    db.getRecentMeasurementsSince(stationId, since24h, 1000),
    db.getDailySummaries(stationId, 30),
    db.getLatestDiagnostics(stationId),
    db.getRecentChannelUtilization(stationId, 24),
    db.getBatteryHistory(stationId, since48h),
    db.getLatestBluetooth(stationId),
    db.getDaily30MinSummaries(stationId, 28)
  ]);

  // Derive inactive surveys in memory from allDiscoveredAps + latestSurvey (0 extra D1 reads!)
  const latestSurvey = latestSurveyMeta.surveys;
  const latestScanDuration = latestSurveyMeta.scan_duration_ms;
  const inactiveSurvey = db.deriveInactiveSurveys(latestSurveyMeta.timestamp, latestSurvey, allDiscoveredAps);

  // Derive latestChannelUtilization from 24h slice if available (0 extra D1 reads!)
  let latestChannelUtilization: ChannelUtilizationRecord[] = [];
  if (channelUtilization.length > 0) {
    const maxTs = channelUtilization[channelUtilization.length - 1].timestamp;
    latestChannelUtilization = channelUtilization.filter(c => c.timestamp === maxTs);
  } else {
    latestChannelUtilization = await db.getLatestChannelUtilization(stationId);
  }

  // Combine 28-day 30-min battery summaries (older than 48h) + high-res 48h raw battery history
  const batteryHistory: { timestamp: number; battery_mv: number }[] = [];
  for (const s of daily30MinSummaries) {
    const ts = Number(s.start_timestamp) || 0;
    const mv = Number(s.battery_mv) || 0;
    if (ts > 0 && ts < since48h && mv >= 2500) {
      batteryHistory.push({ timestamp: ts, battery_mv: mv });
    }
  }
  for (const b of rawBattery48h) {
    batteryHistory.push(b);
  }
  batteryHistory.sort((a, b) => a.timestamp - b.timestamp);

  // Single 24h Bluetooth query yields both 24h trend history AND 24h device catalog
  const btBundle = await db.getRecentBluetoothBundle(stationId, 24, latestBluetooth);

  const overviewPayload = JSON.stringify({
    rebuilt_at: now,
    history_window_hours: 24,
    station: publicMeta,
    latest_measurements: latestMeasurements,
    latest_survey: latestSurvey,
    inactive_survey: inactiveSurvey,
    all_discovered_aps: allDiscoveredAps,
    recent_history: recentMeasurements,
    daily_summaries: dailySummaries,
    daily_30min_summaries: daily30MinSummaries,
    diagnostics: diagnostics,
    channel_utilization: channelUtilization,
    latest_channel_utilization: latestChannelUtilization,
    latest_scan_duration_ms: latestScanDuration,
    battery_history: batteryHistory,
    latest_bluetooth: latestBluetooth,
    bluetooth_history: btBundle.history,
    inactive_bluetooth: btBundle.recentDevices,
    recent_bluetooth_devices: btBundle.recentDevices
  });

  // Store in Level 1 & Level 2 cache
  ISOLATE_CACHE.set(stationId, { cachedAt: now, data: overviewPayload });
  await db.setOverviewCache(stationId, overviewPayload);

  return new Response(overviewPayload, {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "X-Cache": "MISS",
      "Cache-Control": "public, max-age=30, must-revalidate"
    }
  });
}

/**
 * Lazy-loaded extended history endpoint for 48h / 7d (168h) toggles on charts.
 * Keeps initial dashboard load fast & low-read while preserving full 48h/7d drill-down.
 */
export async function handleApiStationHistory(stationId: string, request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const type = (url.searchParams.get("type") || "").toLowerCase();
  const rawHours = parseInt(url.searchParams.get("hours") || "168", 10);
  const hours = Math.min(168, Math.max(24, isNaN(rawHours) ? 168 : rawHours));

  if (!["latency", "channel", "bluetooth"].includes(type)) {
    return new Response(JSON.stringify({ error: "Invalid type parameter (expected latency, channel, or bluetooth)" }), {
      status: 400,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });
  }

  const now = Math.floor(Date.now() / 1000);
  const cacheKey = `${stationId}:${type}:${hours}`;
  const cached = HISTORY_CACHE.get(cacheKey);
  if (cached && (now - cached.cachedAt) < HISTORY_CACHE_TTL_SEC) {
    return new Response(cached.data, {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        "X-Cache": "HIT-ISOLATE",
        "Cache-Control": "public, max-age=120"
      }
    });
  }

  const db = new Database(env);
  let payloadObj: Record<string, unknown> = { station_id: stationId, type, hours };

  if (type === "latency") {
    const sinceTs = now - hours * 3600;
    const rows = await db.getRecentMeasurementsSince(stationId, sinceTs, 2500);
    payloadObj.recent_history = rows;
  } else if (type === "channel") {
    const rows = await db.getRecentChannelUtilization(stationId, hours);
    payloadObj.channel_utilization = rows;
  } else if (type === "bluetooth") {
    const rows = await db.getRecentBluetooth(stationId, hours);
    payloadObj.bluetooth_history = rows;
  }

  const payload = JSON.stringify(payloadObj);
  HISTORY_CACHE.set(cacheKey, { cachedAt: now, data: payload });

  return new Response(payload, {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "X-Cache": "MISS",
      "Cache-Control": "public, max-age=120"
    }
  });
}

export async function handleApiExport(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const stationId = url.searchParams.get("station_id");
  const format = url.searchParams.get("format") || "json";

  const db = new Database(env);
  if (!stationId) {
    return new Response(JSON.stringify({ error: "station_id parameter required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" }
    });
  }

  const measurements = await db.getRecentMeasurements(stationId, 1000);

  if (format === "csv") {
    let csv = "timestamp,ssid,assoc_ms,dhcp_ms,cloudflare_ms,google_ms,microsoft_ms,facebook_ms,netflix_ms,status\n";
    for (const m of measurements) {
      csv += `${m.timestamp},"${m.ssid}",${m.assoc_ms ?? ""},${m.dhcp_ms ?? ""},${m.cloudflare_ms ?? ""},${m.google_ms ?? ""},${m.microsoft_ms ?? ""},${m.facebook_ms ?? ""},${m.netflix_ms ?? ""},"${m.status ?? ""}"\n`;
    }
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="${stationId}-telemetry.csv"`
      }
    });
  }

  return new Response(JSON.stringify(measurements, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="${stationId}-telemetry.json"`
    }
  });
}
