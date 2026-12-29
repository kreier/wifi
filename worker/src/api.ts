import {
  Env,
  MeasurementRecord,
  ScanSurveyRecord,
  ChannelUtilizationRecord,
  BluetoothRecord,
  BluetoothPayload,
  NetworkDiagnosticsPayload,
  InactiveSurveyRecord,
  InactiveBluetoothRecord,
  BleSensorReadingRecord,
  I154Payload,
  MatterMdnsPayload,
  I154LatestRecord,
  Discovered154NodeRecord
} from "./types";
import { Database } from "./db";

// In-memory cache for ultra-fast isolate hits (< 1ms, 0 D1 reads)
const ISOLATE_CACHE = new Map<string, { cachedAt: number; data: string }>();
const HISTORY_CACHE = new Map<string, { cachedAt: number; data: string }>();
let STATIONS_CACHE: { cachedAt: number; data: string } | null = null;
let FLEET_CACHE: { cachedAt: number; data: string } | null = null;
const ISOLATE_CACHE_TTL_SEC = 15; // 15 seconds L1 per-isolate cache to avoid stale cross-isolate reads
const CACHE_TTL_SEC = 21600; // 6 hours — L2 D1 cache kept fresh incrementally on every /data telemetry POST
const HISTORY_CACHE_TTL_SEC = 600; // 10 minutes for lazy 48h/7d chart requests
const STATIONS_CACHE_TTL_SEC = 60; // 1 minute cache for station list
const FLEET_CACHE_TTL_SEC = 30; // 30s cache for fleet overview grid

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
  FLEET_CACHE = null;
}

export interface TelemetryCachePatch {
  serverNow: number;
  description?: string | null;
  firmware_version?: string;
  board_type?: string;
  battery_mv?: number;
  reset_reason?: string;
  boot_count?: number;
  free_heap?: number;
  max_alloc_heap?: number;
  spool_pending?: number;
  country_code?: string;
  measurements: MeasurementRecord[];
  surveys: ScanSurveyRecord[];
  latestScanTimestamp: number | null;
  latestScanDuration: number | null;
  batteryRecords: { station_id: string; timestamp: number; battery_mv: number }[];
  channelRecords: ChannelUtilizationRecord[];
  latestChannelTimestamp: number | null;
  bluetoothUpdates: { timestamp: number; payload: BluetoothPayload }[];
  z154Updates?: { timestamp: number; z154?: I154Payload; matter_mdns?: MatterMdnsPayload[] }[];
  diagnosticsUpdates: { timestamp: number; payload: NetworkDiagnosticsPayload }[];
  daily30MinUpdates: {
    date: string;
    interval_index: number;
    start_timestamp: number;
    channel_max_airtime: string | null;
    ble_max_unique: number;
    classic_max: number;
    battery_mv: number | null;
    z154_max_pkts?: number;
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

  // 1. Always read authoritative L2 D1 cache (never L1 isolate RAM) so concurrent isolates cannot clobber newer telemetry
  const d1Cached = await db.getOverviewCacheWithMeta(stationId, CACHE_TTL_SEC);
  const rawJson: string | null = d1Cached?.data ?? null;

  // If no active cache exists (station hasn't been viewed recently), clear local isolate cache & return
  if (!rawJson) {
    ISOLATE_CACHE.delete(stationId);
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

    // 2. Patch station metadata & device health
    if (overview.station) {
      overview.station.last_seen = now;
      if (patch.description) overview.station.description = patch.description;
      if (patch.firmware_version) overview.station.firmware_version = patch.firmware_version;
      if (patch.board_type) overview.station.board_type = patch.board_type;
      if (patch.battery_mv !== undefined) overview.station.battery_mv = patch.battery_mv;
      if (patch.reset_reason) overview.station.reset_reason = patch.reset_reason;
      if (patch.boot_count !== undefined) overview.station.boot_count = patch.boot_count;
      if (patch.free_heap !== undefined) overview.station.free_heap = patch.free_heap;
      if (patch.max_alloc_heap !== undefined) overview.station.max_alloc_heap = patch.max_alloc_heap;
      if (patch.spool_pending !== undefined) overview.station.spool_pending = patch.spool_pending;
      if (patch.country_code) overview.station.country_code = patch.country_code;
    }
    FLEET_CACHE = null;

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
      const prevLatest = overview.latest_bluetooth as BluetoothRecord | null;
      const prevNameMap = new Map<string, any>();
      if (prevLatest?.devices_json) {
        try {
          const parsedPrev = JSON.parse(prevLatest.devices_json);
          for (const pd of (parsedPrev.ble_devices || [])) {
            const pk = (pd.address || pd.fingerprint || "").trim().toUpperCase();
            if (pk) prevNameMap.set(pk, pd);
          }
        } catch {}
      }

      const latestSensMap = new Map<string, BleSensorReadingRecord>();
      for (const s of (overview.latest_ble_sensors || []) as BleSensorReadingRecord[]) {
        if (s.mac) latestSensMap.set(s.mac.toUpperCase(), s);
      }
      const sensHistMap = new Map<string, BleSensorReadingRecord>();
      for (const s of ((overview.ble_sensor_history || []) as BleSensorReadingRecord[])) {
        if (s.timestamp >= cutoff26h && s.mac) {
          sensHistMap.set(`${s.mac.toUpperCase()}|${s.timestamp}`, s);
        }
      }

      for (const upd of patch.bluetoothUpdates) {
        const bt = upd.payload;
        const bleUnique = bt.ble_unique_devices ?? 0;
        const blePub = bt.ble_public_macs ?? 0;
        const bleRand = (bt.ble_random_macs !== undefined && bt.ble_random_macs > 0)
          ? bt.ble_random_macs
          : (bleUnique > blePub ? (bleUnique - blePub) : 0);

        const enrichedBle = (bt.ble_devices ?? []).map(d => {
          const dk = (d.address || d.fingerprint || "").trim().toUpperCase();
          const prev = dk ? prevNameMap.get(dk) : null;
          const copy = { ...d };
          if (prev) {
            if (!copy.name && prev.name) copy.name = prev.name;
            if (copy.tx_power === undefined && prev.tx_power !== undefined) copy.tx_power = prev.tx_power;
            if (!copy.svc && prev.svc) copy.svc = prev.svc;
          }
          return copy;
        });

        const devicesJson = JSON.stringify({
          ble_devices: enrichedBle,
          classic_devices: bt.classic_devices ?? []
        });

        const summaryRow: BluetoothRecord = {
          station_id: stationId,
          timestamp: upd.timestamp,
          scan_mode: bt.scan_mode === "active" ? "active" : "passive",
          ble_total_packets: bt.ble_total_packets ?? 0,
          ble_total_macs: bt.ble_total_macs ?? 0,
          ble_unique_devices: bleUnique,
          ble_random_macs: bleRand,
          ble_public_macs: blePub,
          ble_4_count: bt.ble_4_count ?? 0,
          ble_5_count: bt.ble_5_count ?? 0,
          ble_sensors: bt.ble_sensors ?? 0,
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

        const curLatestBt = overview.latest_bluetooth as BluetoothRecord | null;
        if (!curLatestBt || upd.timestamp >= curLatestBt.timestamp) {
          overview.latest_bluetooth = {
            ...summaryRow,
            devices_json: devicesJson !== '{"ble_devices":[],"classic_devices":[]}'
              ? devicesJson
              : (curLatestBt?.devices_json ?? devicesJson)
          };
        }

        for (const d of enrichedBle) {
          const macUp = (d.address || "").trim().toUpperCase();
          if (macUp && (typeof d.temp_c === "number" || typeof d.humidity === "number" || typeof d.battery === "number")) {
            const prevS = latestSensMap.get(macUp);
            const custName = prevS?.custom_name ?? null;
            const resolvedName = (custName && custName.trim())
              ? custName.trim()
              : ((d.name && d.name.trim()) ? d.name.trim() : (prevS?.name ?? null));
            const rec: BleSensorReadingRecord = {
              station_id: stationId,
              timestamp: upd.timestamp,
              mac: macUp,
              name: resolvedName,
              custom_name: custName,
              vendor: d.vendor ?? prevS?.vendor ?? "Xiaomi/Qingping",
              ble_ver: d.ble_ver ?? prevS?.ble_ver ?? "BLE 4.x",
              temp_c: typeof d.temp_c === "number" ? d.temp_c : (prevS?.temp_c ?? null),
              humidity: typeof d.humidity === "number" ? d.humidity : (prevS?.humidity ?? null),
              battery: typeof d.battery === "number" ? Math.round(d.battery) : (prevS?.battery ?? null),
              rssi: typeof d.rssi === "number" ? d.rssi : (prevS?.rssi ?? null)
            };
            if (!prevS || upd.timestamp >= prevS.timestamp) {
              latestSensMap.set(macUp, rec);
            }
            if (upd.timestamp >= cutoff26h) sensHistMap.set(`${macUp}|${upd.timestamp}`, rec);
          }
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
      overview.latest_ble_sensors = Array.from(latestSensMap.values()).sort((a, b) => b.timestamp - a.timestamp);
      overview.ble_sensor_history = Array.from(sensHistMap.values()).sort((a, b) => a.timestamp - b.timestamp);
    }

    // 7b. Patch IEEE 802.15.4 & Wi-Fi Matter/Thread discovery
    if (patch.z154Updates && patch.z154Updates.length > 0) {
      const hist154: I154LatestRecord[] = ((overview.z154_history || []) as I154LatestRecord[])
        .filter(r => r.timestamp >= cutoff26h);
      const disc154Map = new Map<string, Discovered154NodeRecord>();
      for (const n of ((overview.discovered_154_nodes || []) as Discovered154NodeRecord[])) {
        if (n.node_key) disc154Map.set(n.node_key, n);
      }
      for (const upd of patch.z154Updates) {
        const prev154 = overview.latest_802154 as I154LatestRecord | null;
        if (upd.z154) {
          const rec: I154LatestRecord = {
            station_id: stationId,
            timestamp: upd.timestamp,
            scan_duration_ms: upd.z154.scan_duration_ms ?? null,
            zigbee_count: upd.z154.zigbee_count ?? 0,
            thread_count: upd.z154.thread_count ?? 0,
            total_packets: upd.z154.total_packets ?? 0,
            channels_json: JSON.stringify(upd.z154.channels ?? []),
            nodes_json: JSON.stringify(upd.z154.nodes ?? []),
            matter_mdns_json: (upd.matter_mdns && upd.matter_mdns.length > 0)
              ? JSON.stringify(upd.matter_mdns)
              : (prev154?.matter_mdns_json ?? null)
          };
          if (!prev154 || upd.timestamp >= prev154.timestamp) {
            overview.latest_802154 = rec;
          }
          if (upd.timestamp >= cutoff26h) hist154.push(rec);
          for (const nd of (upd.z154.nodes || [])) {
            const nk = `${nd.proto}|${nd.ch}|${nd.pan}|${nd.src}`.toUpperCase();
            const prevN = disc154Map.get(nk);
            disc154Map.set(nk, {
              station_id: stationId,
              node_key: nk,
              proto: nd.proto,
              channel: nd.ch,
              pan_id: nd.pan,
              src: nd.src,
              dst: nd.dst,
              frame_type: nd.type,
              rssi: prevN?.rssi != null ? Math.max(prevN.rssi, nd.rssi) : nd.rssi,
              lqi: nd.lqi,
              total_packets: (prevN && upd.timestamp <= prevN.last_seen)
                ? prevN.total_packets
                : ((prevN?.total_packets ?? 0) + (nd.pkts || 1)),
              last_seen: Math.max(upd.timestamp, prevN?.last_seen ?? 0)
            });
          }
        }
        if (upd.matter_mdns && upd.matter_mdns.length > 0) {
          overview.matter_mdns = upd.matter_mdns;
          if (!upd.z154 && overview.latest_802154) {
            overview.latest_802154.matter_mdns_json = JSON.stringify(upd.matter_mdns);
          }
        }
      }
      overview.z154_history = hist154.sort((a, b) => a.timestamp - b.timestamp);
      overview.discovered_154_nodes = Array.from(disc154Map.values()).sort((a, b) => b.last_seen - a.last_seen);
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
          battery_mv: u.battery_mv ?? prev?.battery_mv ?? null,
          z154_max_pkts: Math.max(prev?.z154_max_pkts ?? 0, u.z154_max_pkts ?? 0)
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
    const swapped = await db.compareAndSwapOverviewCache(stationId, rawJson, updatedJson);
    if (swapped) {
      ISOLATE_CACHE.set(stationId, { cachedAt: now, data: updatedJson });
    } else {
      // Another isolate updated D1 cache concurrently (e.g. split multi-POST cycle); force clean rebuild on next read
      ISOLATE_CACHE.delete(stationId);
      await db.invalidateOverviewCache(stationId);
    }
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

export async function handleApiFleetOverview(_request: Request, env: Env): Promise<Response> {
  const now = Math.floor(Date.now() / 1000);
  if (FLEET_CACHE && (now - FLEET_CACHE.cachedAt) < FLEET_CACHE_TTL_SEC) {
    return new Response(FLEET_CACHE.data, {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        "X-Cache": "HIT-ISOLATE",
        "Cache-Control": "public, max-age=30"
      }
    });
  }

  const db = new Database(env);
  const stableVersion = env.STABLE_VERSION || "1.4.0";
  const stations = await db.getFleetOverview(stableVersion);
  const payload = JSON.stringify({
    stable_version: stableVersion,
    generated_at: now,
    stations
  });
  FLEET_CACHE = { cachedAt: now, data: payload };

  return new Response(payload, {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "X-Cache": "MISS",
      "Cache-Control": "public, max-age=30"
    }
  });
}

export async function handleApiStationDetail(stationId: string, _request: Request, env: Env): Promise<Response> {
  const now = Math.floor(Date.now() / 1000);

  // 1. Level 1 Cache: In-memory Map in Worker isolate (0 D1 reads, max 15s across isolates)
  const memCached = ISOLATE_CACHE.get(stationId);
  if (memCached && (now - memCached.cachedAt) < ISOLATE_CACHE_TTL_SEC) {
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
    battery_mv: station.battery_mv ?? null,
    is_canary: station.is_canary ? 1 : 0,
    reset_reason: station.reset_reason ?? null,
    boot_count: station.boot_count ?? null,
    free_heap: station.free_heap ?? null,
    max_alloc_heap: station.max_alloc_heap ?? null,
    spool_pending: station.spool_pending ?? null,
    country_code: station.country_code ?? null
  };

  const since24h = now - 86400;
  const since48h = now - 48 * 3600;

  const [
    latestMeasurements,
    latestSurveyMeta,
    recentMeasurements,
    dailySummaries,
    diagnostics,
    channelUtilization,
    rawBattery48h,
    latestBluetooth,
    daily30MinSummaries,
    latestBleSensors,
    bleSensorHistory,
    dailySensorSummaries,
    latest802154Raw,
    z154History,
    btBundle
  ] = await Promise.all([
    db.getLatestMeasurements(stationId),
    db.getLatestSurveyWithTimestamp(stationId),
    db.getRecentMeasurementsSince(stationId, since24h, 1000),
    db.getDailySummaries(stationId, 30),
    db.getLatestDiagnostics(stationId),
    db.getRecentChannelUtilization(stationId, 24),
    db.getBatteryHistory(stationId, since48h),
    db.getLatestBluetooth(stationId),
    db.getDaily30MinSummaries(stationId, 28),
    db.getLatestBleSensors(stationId),
    db.getBleSensorHistory(stationId, 24),
    db.getDailySensorSummaries(stationId, 90),
    db.getLatest802154(stationId),
    db.getRecent802154Scans(stationId, 24),
    db.getRecentBluetoothBundle(stationId, 24)
  ]);

  // Extract discovered APs & 802.15.4 nodes from the single-row JSON columns (0 extra D1 reads!)
  const allDiscoveredAps = latestSurveyMeta.discovered_aps;
  const discovered154Nodes = db.parseDiscovered154NodesJson(stationId, latest802154Raw?.discovered_nodes_json);
  const latest802154 = latest802154Raw
    ? (() => {
        const { discovered_nodes_json: _omit, ...rest } = latest802154Raw;
        return rest;
      })()
    : null;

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

  let matterMdnsParsed: MatterMdnsPayload[] = [];
  if (latest802154?.matter_mdns_json) {
    try {
      const parsed = JSON.parse(latest802154.matter_mdns_json);
      if (Array.isArray(parsed)) matterMdnsParsed = parsed;
    } catch {}
  }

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
    recent_bluetooth_devices: btBundle.recentDevices,
    latest_ble_sensors: latestBleSensors,
    ble_sensor_history: bleSensorHistory,
    daily_sensor_summaries: dailySensorSummaries,
    latest_802154: latest802154,
    z154_history: z154History,
    discovered_154_nodes: discovered154Nodes,
    matter_mdns: matterMdnsParsed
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
  const days = Math.min(365, Math.max(7, parseInt(url.searchParams.get("days") || "90", 10) || 90));

  if (!["latency", "channel", "bluetooth", "sensors", "sensor_daily", "802154"].includes(type)) {
    return new Response(JSON.stringify({ error: "Invalid type parameter (expected latency, channel, bluetooth, sensors, sensor_daily, or 802154)" }), {
      status: 400,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });
  }

  const now = Math.floor(Date.now() / 1000);
  const cacheKey = `${stationId}:${type}:${type === "sensor_daily" ? days : hours}`;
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
  } else if (type === "sensors") {
    const rows = await db.getBleSensorHistory(stationId, hours);
    payloadObj.ble_sensor_history = rows;
  } else if (type === "sensor_daily") {
    const rows = await db.getDailySensorSummaries(stationId, days);
    payloadObj.days = days;
    payloadObj.daily_sensor_summaries = rows;
  } else if (type === "802154") {
    const rows = await db.getRecent802154Scans(stationId, hours);
    payloadObj.z154_history = rows;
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

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function handleApiExport(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const stationId = url.searchParams.get("station_id")?.trim();
  const format = (url.searchParams.get("format") || "json").toLowerCase();
  const dataset = (url.searchParams.get("dataset") || "measurements").toLowerCase();
  const fromRaw = url.searchParams.get("from");
  const toRaw = url.searchParams.get("to");
  const limitRaw = parseInt(url.searchParams.get("limit") || "5000", 10);
  const limit = isNaN(limitRaw) ? 5000 : Math.min(10000, Math.max(1, limitRaw));

  const parseTs = (v: string | null): number | null => {
    if (!v) return null;
    if (/^\d+$/.test(v.trim())) return parseInt(v.trim(), 10);
    const ms = Date.parse(v.trim());
    return isNaN(ms) ? null : Math.floor(ms / 1000);
  };
  const fromTs = parseTs(fromRaw);
  const toTs = parseTs(toRaw);

  const corsHeaders = { "Access-Control-Allow-Origin": "*" };

  if (!stationId) {
    return new Response(JSON.stringify({ error: "station_id parameter required" }), {
      status: 400,
      headers: { "Content-Type": "application/json", ...corsHeaders }
    });
  }

  if (!["measurements", "sensors", "channels", "bluetooth"].includes(dataset)) {
    return new Response(JSON.stringify({ error: "Invalid dataset (expected measurements, sensors, channels, or bluetooth)" }), {
      status: 400,
      headers: { "Content-Type": "application/json", ...corsHeaders }
    });
  }

  const db = new Database(env);
  const station = await db.getStationById(stationId);
  if (!station || station.is_hidden) {
    return new Response(JSON.stringify({ error: "Station not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json", ...corsHeaders }
    });
  }

  const safeFilePrefix = stationId.replace(/[^a-zA-Z0-9._-]/g, "_");
  const buildCsv = (headers: string[], rows: unknown[][]): string => {
    return [headers.join(","), ...rows.map(r => r.map(escapeCsvCell).join(","))].join("\n") + "\n";
  };

  if (dataset === "sensors") {
    const rows = await db.getBleSensorsForExport(stationId, fromTs, toTs, limit);
    if (format === "csv") {
      const csv = buildCsv(
        ["timestamp", "mac", "name", "vendor", "ble_ver", "temp_c", "humidity", "battery", "rssi"],
        rows.map(r => [r.timestamp, r.mac, r.name, r.vendor, r.ble_ver, r.temp_c, r.humidity, r.battery, r.rssi])
      );
      return new Response(csv, {
        status: 200,
        headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${safeFilePrefix}-sensors.csv"`, ...corsHeaders }
      });
    }
    return new Response(JSON.stringify(rows, null, 2), {
      status: 200,
      headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="${safeFilePrefix}-sensors.json"`, ...corsHeaders }
    });
  }

  if (dataset === "channels") {
    const rows = await db.getChannelUtilizationForExport(stationId, fromTs, toTs, Math.min(2000, limit));
    if (format === "csv") {
      const csv = buildCsv(
        ["timestamp", "channel", "airtime_pct", "unique_transmitters", "mgmt_frames", "data_frames", "ctrl_frames", "rssi_hist", "scan_duration_ms"],
        rows.map(r => [r.timestamp, r.channel, r.airtime_pct, r.unique_transmitters, r.mgmt_frames, r.data_frames, r.ctrl_frames, r.rssi_hist, r.scan_duration_ms])
      );
      return new Response(csv, {
        status: 200,
        headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${safeFilePrefix}-channels.csv"`, ...corsHeaders }
      });
    }
    return new Response(JSON.stringify(rows, null, 2), {
      status: 200,
      headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="${safeFilePrefix}-channels.json"`, ...corsHeaders }
    });
  }

  if (dataset === "bluetooth") {
    const rows = await db.getBluetoothForExport(stationId, fromTs, toTs, limit);
    if (format === "csv") {
      const csv = buildCsv(
        ["timestamp", "scan_mode", "ble_total_packets", "ble_total_macs", "ble_unique_devices", "ble_random_macs", "ble_public_macs", "ble_4_count", "ble_5_count", "ble_sensors", "ble_beacons", "ble_smartphones", "ble_wearables", "ble_audio", "ble_other", "classic_total", "scan_duration_ms"],
        rows.map(r => [r.timestamp, r.scan_mode, r.ble_total_packets, r.ble_total_macs, r.ble_unique_devices, r.ble_random_macs, r.ble_public_macs, r.ble_4_count, r.ble_5_count, r.ble_sensors, r.ble_beacons, r.ble_smartphones, r.ble_wearables, r.ble_audio, r.ble_other, r.classic_total, r.scan_duration_ms])
      );
      return new Response(csv, {
        status: 200,
        headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${safeFilePrefix}-bluetooth.csv"`, ...corsHeaders }
      });
    }
    return new Response(JSON.stringify(rows, null, 2), {
      status: 200,
      headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="${safeFilePrefix}-bluetooth.json"`, ...corsHeaders }
    });
  }

  const measurements = await db.getMeasurementsForExport(stationId, fromTs, toTs, limit);

  if (format === "csv") {
    const csv = buildCsv(
      [
        "timestamp", "ssid", "bssid", "channel", "rssi",
        "assoc_ms", "dhcp_ms", "gateway_ms", "dns_ipv4_ms", "dns_ipv6_ms",
        "cloudflare_ms", "google_ms", "microsoft_ms", "facebook_ms", "netflix_ms", "apple_ms",
        "battery_mv", "scan_duration_ms", "status"
      ],
      measurements.map(m => [
        m.timestamp, m.ssid, m.bssid, m.channel, m.rssi,
        m.assoc_ms, m.dhcp_ms, m.gateway_ms, m.dns_ipv4_ms, m.dns_ipv6_ms,
        m.cloudflare_ms, m.google_ms, m.microsoft_ms, m.facebook_ms, m.netflix_ms, m.apple_ms,
        m.battery_mv, m.scan_duration_ms, m.status
      ])
    );
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeFilePrefix}-telemetry.csv"`,
        ...corsHeaders
      }
    });
  }

  return new Response(JSON.stringify(measurements, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="${safeFilePrefix}-telemetry.json"`,
      ...corsHeaders
    }
  });
}
