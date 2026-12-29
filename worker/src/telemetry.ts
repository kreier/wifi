import {
  Env,
  TelemetryCyclePayload,
  MeasurementRecord,
  ScanSurveyRecord,
  ChannelUtilizationRecord,
  BluetoothPayload,
  NetworkDiagnosticsPayload,
  I154Payload,
  MatterMdnsPayload
} from "./types";
import { Database } from "./db";
import { invalidateMemoryCache, patchOverviewCacheOnTelemetry } from "./api";
import { evaluateTelemetryAlerts } from "./alerts";

export async function handleTelemetry(
  request: Request,
  env: Env,
  ctx?: ExecutionContext
): Promise<Response> {
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });
  }

  // 1. Authenticate Bearer <device_token>
  const authHeader = request.headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return new Response(JSON.stringify({ error: "Missing or malformed Authorization header" }), {
      status: 401,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });
  }

  const token = authHeader.substring(7).trim();
  const db = new Database(env);
  const station = await db.getStationByToken(token);

  if (!station) {
    return new Response(JSON.stringify({ error: "Invalid device token" }), {
      status: 401,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });
  }

  // 2. Parse payload: could be a single TelemetryCyclePayload or an array of cycles
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    });
  }

  const cycles: TelemetryCyclePayload[] = Array.isArray(rawBody) ? rawBody : [rawBody as TelemetryCyclePayload];

  // Auto-sync station name & description if changed in captive portal (guard against rename collision)
  let wasRenamed = false;
  const wasHidden = Boolean(station.is_hidden);
  if (!station.pending_config_enc) {
    for (const c of cycles) {
      if (c.station_id && c.station_id.trim() && c.station_id.trim() !== station.station_id) {
        const newStationId = c.station_id.trim().slice(0, 63);
        const existingTarget = await db.getStationById(newStationId);
        if (!existingTarget) {
          console.log(`[Telemetry] Station rename detected from '${station.station_id}' to '${newStationId}'`);
          await db.renameStation(station.station_id, newStationId);
          invalidateMemoryCache(station.station_id);
          station.station_id = newStationId;
          wasRenamed = true;
        } else {
          console.warn(`[Telemetry] Skipping auto-rename '${station.station_id}' -> '${newStationId}' (target already exists)`);
        }
      }
      if (c.description && c.description.trim() && c.description.trim() !== station.description) {
        const newDesc = c.description.trim().slice(0, 127);
        console.log(`[Telemetry] Station description update detected for '${station.station_id}': '${newDesc}'`);
        await db.updateStationDescription(station.station_id, newDesc);
        station.description = newDesc;
      }
    }
  }

  const measurementsToInsert: MeasurementRecord[] = [];
  const surveysToInsert: ScanSurveyRecord[] = [];
  const batteryRecordsToInsert: { station_id: string; timestamp: number; battery_mv: number }[] = [];
  const channelRecordsForCache: ChannelUtilizationRecord[] = [];
  const bluetoothUpdatesForCache: { timestamp: number; payload: BluetoothPayload }[] = [];
  const z154UpdatesForCache: { timestamp: number; z154?: I154Payload; matter_mdns?: MatterMdnsPayload[] }[] = [];
  const diagnosticsUpdatesForCache: { timestamp: number; payload: NetworkDiagnosticsPayload }[] = [];
  const daily30MinUpdatesForCache: {
    date: string;
    interval_index: number;
    start_timestamp: number;
    channel_max_airtime: string | null;
    ble_max_unique: number;
    classic_max: number;
    battery_mv: number | null;
    z154_max_pkts?: number;
  }[] = [];

  const serverNow = Math.floor(Date.now() / 1000);
  let latestTimestamp = station.last_seen || 0;
  let latestScanTimestamp: number | null = null;
  let latestScanDuration: number | null = null;
  let latestChannelTimestamp: number | null = null;
  let insertedChannels = 0;

  for (const cycle of cycles) {
    let cycleTime = cycle.timestamp || serverNow;
    if (cycleTime < 1700000000 || cycleTime > serverNow + 30) {
      cycleTime = serverNow;
    }
    if (cycleTime > latestTimestamp) {
      latestTimestamp = cycleTime;
    }

    const scanDuration = typeof cycle.scan_duration_ms === "number" ? cycle.scan_duration_ms : null;
    if (scanDuration !== null && scanDuration < 30000) {
      latestScanDuration = scanDuration;
    }

    const batMv = typeof cycle.battery_mv === "number" && cycle.battery_mv >= 2500 && cycle.battery_mv <= 5000 ? cycle.battery_mv : null;
    if (batMv !== null) {
      batteryRecordsToInsert.push({
        station_id: station.station_id,
        timestamp: cycleTime,
        battery_mv: batMv
      });
    }

    // Process network latency measurements
    if (Array.isArray(cycle.networks)) {
      for (const net of cycle.networks) {
        if (!net.ssid) continue;
        measurementsToInsert.push({
          station_id: station.station_id,
          timestamp: cycleTime,
          ssid: net.ssid,
          bssid: net.bssid ? net.bssid.trim().toUpperCase() : null,
          channel: typeof net.channel === "number" ? net.channel : null,
          rssi: typeof net.rssi === "number" ? net.rssi : null,
          assoc_ms: typeof net.assoc_ms === "number" ? net.assoc_ms : null,
          dhcp_ms: typeof net.dhcp_ms === "number" ? net.dhcp_ms : null,
          google_ms: typeof net.http_latencies?.google === "number" ? net.http_latencies.google : null,
          cloudflare_ms: typeof net.http_latencies?.cloudflare === "number" ? net.http_latencies.cloudflare : null,
          microsoft_ms: typeof net.http_latencies?.microsoft === "number" ? net.http_latencies.microsoft : null,
          facebook_ms: typeof net.http_latencies?.facebook === "number" ? net.http_latencies.facebook : null,
          netflix_ms: typeof net.http_latencies?.netflix === "number" ? net.http_latencies.netflix : null,
          apple_ms: typeof net.http_latencies?.apple === "number" ? net.http_latencies.apple : null,
          gateway_ms: typeof net.gateway_ms === "number" ? net.gateway_ms : null,
          dns_ipv4_ms: typeof net.dns_ipv4_ms === "number" ? net.dns_ipv4_ms : null,
          dns_ipv6_ms: typeof net.dns_ipv6_ms === "number" ? net.dns_ipv6_ms : null,
          scan_duration_ms: scanDuration,
          battery_mv: batMv,
          status: net.status || "connected"
        });
      }
    }

    // Process daily network diagnostics if present in this cycle
    if (cycle.diagnostics) {
      if (Array.isArray(cycle.diagnostics)) {
        for (const d of cycle.diagnostics) {
          await db.saveNetworkDiagnostics(station.station_id, cycleTime, d);
          diagnosticsUpdatesForCache.push({ timestamp: cycleTime, payload: d });
        }
      } else {
        await db.saveNetworkDiagnostics(station.station_id, cycleTime, cycle.diagnostics);
        diagnosticsUpdatesForCache.push({ timestamp: cycleTime, payload: cycle.diagnostics });
      }
    }

    // Process 30-minute promiscuous channel utilization metrics
    if (Array.isArray(cycle.channel_utilization) && cycle.channel_utilization.length > 0) {
      insertedChannels += await db.saveChannelUtilization(
        station.station_id,
        cycleTime,
        scanDuration,
        cycle.channel_utilization
      );
      if (latestChannelTimestamp === null || cycleTime >= latestChannelTimestamp) {
        latestChannelTimestamp = cycleTime;
      }
      for (const cu of cycle.channel_utilization) {
        channelRecordsForCache.push({
          station_id: station.station_id,
          timestamp: cycleTime,
          channel: cu.channel,
          mgmt_frames: cu.mgmt_frames || 0,
          data_frames: cu.data_frames || 0,
          ctrl_frames: cu.ctrl_frames || 0,
          rssi_hist: Array.isArray(cu.rssi_hist) ? JSON.stringify(cu.rssi_hist) : "[]",
          unique_transmitters: cu.unique_transmitters || 0,
          airtime_pct: cu.airtime_pct || 0,
          scan_duration_ms: scanDuration
        });
      }
    }

    // Process Bluetooth BLE and Classic telemetry
    if (cycle.bluetooth) {
      await db.saveBluetoothTelemetry(station.station_id, cycleTime, cycle.bluetooth);
      bluetoothUpdatesForCache.push({ timestamp: cycleTime, payload: cycle.bluetooth });
    }

    // Process IEEE 802.15.4 & Wi-Fi mDNS Thread/Matter discovery
    if (cycle.ieee802154 || (Array.isArray(cycle.matter_mdns) && cycle.matter_mdns.length > 0)) {
      await db.save802154Telemetry(station.station_id, cycleTime, cycle.ieee802154, cycle.matter_mdns);
      z154UpdatesForCache.push({
        timestamp: cycleTime,
        z154: cycle.ieee802154,
        matter_mdns: cycle.matter_mdns
      });
    }

    // Real-time indexing into daily_30min_summaries
    if ((Array.isArray(cycle.channel_utilization) && cycle.channel_utilization.length > 0) || cycle.bluetooth || cycle.ieee802154) {
      let chanAirtimeArr: number[] | null = null;
      if (Array.isArray(cycle.channel_utilization) && cycle.channel_utilization.length > 0) {
        const channels5g = [
          36, 40, 44, 48, 52, 56, 60, 64,
          100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 144,
          149, 153, 157, 161, 165
        ];
        const has5g = cycle.channel_utilization.some(cu => cu.channel > 14);
        chanAirtimeArr = Array(has5g ? 13 + channels5g.length : 13).fill(0);
        for (const cu of cycle.channel_utilization) {
          if (cu.channel >= 1 && cu.channel <= 13) {
            chanAirtimeArr[cu.channel - 1] = Math.round(cu.airtime_pct);
          } else if (has5g) {
            const idx5 = channels5g.indexOf(cu.channel);
            if (idx5 >= 0) {
              chanAirtimeArr[13 + idx5] = Math.round(cu.airtime_pct);
            }
          }
        }
      }
      const bleMax = cycle.bluetooth?.ble_unique_devices ?? 0;
      const classicMax = cycle.bluetooth?.classic_total ?? 0;
      const z154Pkts = cycle.ieee802154?.total_packets ?? 0;
      const chanJson = chanAirtimeArr ? JSON.stringify(chanAirtimeArr) : null;
      await db.upsertDaily30MinSummary(
        station.station_id,
        cycleTime,
        chanJson,
        bleMax,
        classicMax,
        batMv,
        z154Pkts
      );

      const d = new Date(cycleTime * 1000);
      const dateStr = d.toISOString().split("T")[0];
      const secInDay = (d.getUTCHours() * 3600) + (d.getUTCMinutes() * 60) + d.getUTCSeconds();
      const intervalIndex = Math.min(47, Math.max(0, Math.floor(secInDay / 1800)));
      const startTs = Math.floor(cycleTime / 1800) * 1800;
      daily30MinUpdatesForCache.push({
        date: dateStr,
        interval_index: intervalIndex,
        start_timestamp: startTs,
        channel_max_airtime: chanJson,
        ble_max_unique: bleMax,
        classic_max: classicMax,
        battery_mv: batMv,
        z154_max_pkts: z154Pkts
      });
    }

    // Process scan surveys
    if (Array.isArray(cycle.scan_survey) && cycle.scan_survey.length > 0) {
      latestScanTimestamp = cycleTime;
      for (const item of cycle.scan_survey) {
        surveysToInsert.push({
          station_id: station.station_id,
          timestamp: cycleTime,
          ssid: item.ssid || "<Hidden>",
          bssid: item.bssid ? item.bssid.trim().toUpperCase() : null,
          rssi: typeof item.rssi === "number" ? item.rssi : null,
          quality: typeof item.quality === "number" ? item.quality : null,
          encryption: item.encryption || "Unknown",
          phy_mode: item.phy_mode || "WIFI_4",
          channel: typeof item.channel === "number" ? item.channel : null,
          band: item.band || (typeof item.channel === "number" && item.channel > 14 ? "5 GHz" : "2.4 GHz")
        });
      }
    }
  }

  // 3. Batch insert into D1 with optimized storage
  const insertedM = await db.insertMeasurements(measurementsToInsert);
  const insertedS = await db.saveSurveys(station.station_id, latestScanTimestamp ?? latestTimestamp, surveysToInsert, latestScanDuration);
  if (batteryRecordsToInsert.length > 0) {
    await db.saveBatteryHistory(batteryRecordsToInsert);
  }

  // Extract latest hardware, firmware & device health metadata
  let latestBattery: number | undefined;
  let latestBoard: string | undefined;
  let latestFw: string | undefined;
  let latestResetReason: string | undefined;
  let latestBootCount: number | undefined;
  let latestFreeHeap: number | undefined;
  let latestMaxAllocHeap: number | undefined;
  let latestSpoolPending: number | undefined;
  let latestCountryCode: string | undefined;

  for (const c of cycles) {
    if (typeof c.battery_mv === "number" && c.battery_mv >= 2500 && c.battery_mv <= 5000) {
      latestBattery = c.battery_mv;
    }
    if (c.board_type) latestBoard = c.board_type;
    if (c.firmware_version) latestFw = c.firmware_version;
    if (typeof c.reset_reason === "string" && c.reset_reason.trim()) latestResetReason = c.reset_reason.trim().slice(0, 32);
    if (typeof c.boot_count === "number" && c.boot_count >= 0) latestBootCount = Math.round(c.boot_count);
    if (typeof c.free_heap === "number" && c.free_heap >= 0) latestFreeHeap = Math.round(c.free_heap);
    if (typeof c.max_alloc_heap === "number" && c.max_alloc_heap >= 0) latestMaxAllocHeap = Math.round(c.max_alloc_heap);
    if (typeof c.spool_pending === "number" && c.spool_pending >= 0) latestSpoolPending = Math.round(c.spool_pending);
    if (typeof c.country_code === "string" && /^[A-Z]{2}$/i.test(c.country_code.trim())) latestCountryCode = c.country_code.trim().toUpperCase();
  }

  await db.updateStationLastSeen(station.station_id, serverNow, {
    battery_mv: latestBattery,
    board_type: latestBoard,
    firmware_version: latestFw,
    reset_reason: latestResetReason,
    boot_count: latestBootCount,
    free_heap: latestFreeHeap,
    max_alloc_heap: latestMaxAllocHeap,
    spool_pending: latestSpoolPending,
    country_code: latestCountryCode
  });

  // 4. Incrementally patch overview cache
  if (wasRenamed || wasHidden) {
    invalidateMemoryCache(station.station_id);
    await db.invalidateOverviewCache(station.station_id);
  } else {
    await patchOverviewCacheOnTelemetry(env, station.station_id, {
      serverNow,
      description: station.description,
      firmware_version: latestFw,
      board_type: latestBoard,
      battery_mv: latestBattery,
      reset_reason: latestResetReason,
      boot_count: latestBootCount,
      free_heap: latestFreeHeap,
      max_alloc_heap: latestMaxAllocHeap,
      spool_pending: latestSpoolPending,
      country_code: latestCountryCode,
      measurements: measurementsToInsert,
      surveys: surveysToInsert,
      latestScanTimestamp: latestScanTimestamp ?? (surveysToInsert.length > 0 ? latestTimestamp : null),
      latestScanDuration,
      batteryRecords: batteryRecordsToInsert,
      channelRecords: channelRecordsForCache,
      latestChannelTimestamp,
      bluetoothUpdates: bluetoothUpdatesForCache,
      z154Updates: z154UpdatesForCache,
      diagnosticsUpdates: diagnosticsUpdatesForCache,
      daily30MinUpdates: daily30MinUpdatesForCache
    });
  }

  // 5. Non-blocking alert evaluation
  if (ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(
      evaluateTelemetryAlerts(env, station.station_id, cycles).catch(err =>
        console.warn("[Alerts] Telemetry alert evaluation error:", err)
      )
    );
  }

  return new Response(
    JSON.stringify({
      success: true,
      station_id: station.station_id,
      inserted_measurements: insertedM,
      inserted_surveys: insertedS,
      inserted_channels: insertedChannels,
      cycles_processed: cycles.length,
      config_changed: Boolean(station.pending_config_enc),
      config_version: station.config_version || 0,
      config_report_needed: !station.config_enc
    }),
    {
      status: 200,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    }
  );
}
