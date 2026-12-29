import { Env } from "./types";
import { evaluateOfflineAlerts } from "./alerts";

export async function handleScheduledMaintenance(event: ScheduledEvent, env: Env): Promise<void> {
  const cronExpr = event?.cron || "15 0 * * *";

  // Lightweight 15-minute offline fleet alert check (skips heavy daily rollups & pruning)
  if (cronExpr === "*/15 * * * *") {
    try {
      const checked = await evaluateOfflineAlerts(env);
      console.log(`[Cron] Offline alert check evaluated ${checked} stations.`);
    } catch (err) {
      console.error("[Cron] Offline alert check failed:", err);
    }
    return;
  }

  const now = Math.floor(Date.now() / 1000);
  console.log(`[Cron] Starting daily telemetry maintenance at timestamp ${now}...`);

  const yesterday = new Date(Date.now() - 86400 * 1000);
  const yYear = yesterday.getUTCFullYear();
  const yMonth = String(yesterday.getUTCMonth() + 1).padStart(2, "0");
  const yDay = String(yesterday.getUTCDate()).padStart(2, "0");
  const yesterdayStr = `${yYear}-${yMonth}-${yDay}`;

  const startOfYesterday = Math.floor(Date.UTC(yYear, yesterday.getUTCMonth(), yesterday.getUTCDate(), 0, 0, 0) / 1000);
  const endOfYesterday = startOfYesterday + 86400;

  let stationList: { station_id: string }[] = [];
  try {
    const stationsResult = await env.DB.prepare("SELECT station_id FROM stations").all<{ station_id: string }>();
    stationList = stationsResult.results || [];
  } catch (err) {
    console.error("[Cron] Error fetching station list:", err);
  }

  // 1. Aggregate yesterday's measurements into daily_summaries
  try {
    if (stationList.length > 0) {
      const summaryStmts = stationList.map(st =>
        env.DB.prepare(`
          INSERT OR REPLACE INTO daily_summaries (
            station_id, date, ssid, sample_count,
            assoc_min, assoc_avg, assoc_max,
            dhcp_min, dhcp_avg, dhcp_max,
            cf_min, cf_avg, cf_max,
            google_min, google_avg, google_max
          )
          SELECT
            station_id,
            ? as date,
            ssid,
            COUNT(*) as sample_count,
            MIN(CASE WHEN assoc_ms >= 0 THEN assoc_ms END) as assoc_min,
            ROUND(AVG(CASE WHEN assoc_ms >= 0 THEN assoc_ms END), 1) as assoc_avg,
            MAX(CASE WHEN assoc_ms >= 0 THEN assoc_ms END) as assoc_max,
            MIN(CASE WHEN dhcp_ms >= 0 THEN dhcp_ms END) as dhcp_min,
            ROUND(AVG(CASE WHEN dhcp_ms >= 0 THEN dhcp_ms END), 1) as dhcp_avg,
            MAX(CASE WHEN dhcp_ms >= 0 THEN dhcp_ms END) as dhcp_max,
            MIN(CASE WHEN cloudflare_ms >= 0 THEN cloudflare_ms END) as cf_min,
            ROUND(AVG(CASE WHEN cloudflare_ms >= 0 THEN cloudflare_ms END), 1) as cf_avg,
            MAX(CASE WHEN cloudflare_ms >= 0 THEN cloudflare_ms END) as cf_max,
            MIN(CASE WHEN google_ms >= 0 THEN google_ms END) as google_min,
            ROUND(AVG(CASE WHEN google_ms >= 0 THEN google_ms END), 1) as google_avg,
            MAX(CASE WHEN google_ms >= 0 THEN google_ms END) as google_max
          FROM measurements
          WHERE station_id = ? AND timestamp >= ? AND timestamp < ?
          GROUP BY station_id, ssid
        `)
        .bind(yesterdayStr, st.station_id, startOfYesterday, endOfYesterday)
      );
      await env.DB.batch(summaryStmts);
    }
    console.log(`[Cron] Daily summaries aggregated successfully for ${yesterdayStr}.`);
  } catch (err) {
    console.error("[Cron] Error aggregating daily summaries:", err);
  }

  // 1b. Aggregate yesterday's BLE environmental sensor readings into daily_sensor_summaries (long-term retention)
  try {
    if (stationList.length > 0) {
      const sensorStmts = stationList.map(st =>
        env.DB.prepare(`
          INSERT OR REPLACE INTO daily_sensor_summaries (
            station_id, date, mac, name, vendor, sample_count,
            temp_min, temp_avg, temp_max,
            hum_min, hum_avg, hum_max,
            batt_min, batt_avg, rssi_avg
          )
          SELECT
            station_id,
            ? as date,
            UPPER(mac) as mac,
            MAX(name) as name,
            MAX(vendor) as vendor,
            COUNT(*) as sample_count,
            MIN(temp_c) as temp_min,
            ROUND(AVG(temp_c), 2) as temp_avg,
            MAX(temp_c) as temp_max,
            MIN(humidity) as hum_min,
            ROUND(AVG(humidity), 1) as hum_avg,
            MAX(humidity) as hum_max,
            MIN(battery) as batt_min,
            ROUND(AVG(battery), 1) as batt_avg,
            ROUND(AVG(rssi), 1) as rssi_avg
          FROM station_ble_sensor_readings
          WHERE station_id = ? AND timestamp >= ? AND timestamp < ?
          GROUP BY station_id, UPPER(mac)
        `).bind(yesterdayStr, st.station_id, startOfYesterday, endOfYesterday)
      );
      await env.DB.batch(sensorStmts);
    }
    console.log(`[Cron] Daily BLE sensor rollups aggregated for ${yesterdayStr}.`);
  } catch (err) {
    console.warn("[Cron] Skipping daily_sensor_summaries rollup (check migration 0018):", err);
  }

  // 1c. Aggregate yesterday's 48 30-minute intervals into daily_30min_summaries
  //     (never overwrite existing real-time channel_max_airtime when a slot had no channel scan!)
  try {
    const channels5g = [
      36, 40, 44, 48, 52, 56, 60, 64,
      100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 144,
      149, 153, 157, 161, 165
    ];

    for (const st of stationList) {
      const stationId = st.station_id;

      const chanRes = await env.DB.prepare(`
        SELECT timestamp, channels_json
        FROM station_channel_scans
        WHERE station_id = ? AND timestamp >= ? AND timestamp < ?
      `).bind(stationId, startOfYesterday, endOfYesterday)
        .all<{ timestamp: number; channels_json: string }>();

      const chanBySlot: Record<number, number[]> = {};
      for (const r of (chanRes.results || [])) {
        const slotIdx = Math.min(47, Math.max(0, Math.floor((r.timestamp - startOfYesterday) / 1800)));
        try {
          const arr = JSON.parse(r.channels_json);
          if (Array.isArray(arr) && arr.length > 0) {
            const rowHas5g = arr.some((item: { c?: number; channel?: number }) => (item.c ?? item.channel ?? 0) > 14);
            if (!chanBySlot[slotIdx]) {
              chanBySlot[slotIdx] = new Array(rowHas5g ? 13 + channels5g.length : 13).fill(0);
            } else if (rowHas5g && chanBySlot[slotIdx].length === 13) {
              chanBySlot[slotIdx] = chanBySlot[slotIdx].concat(new Array(channels5g.length).fill(0));
            }
            for (const item of arr) {
              const ch = item.c ?? item.channel;
              const air = Number(item.a ?? item.airtime_pct ?? 0);
              if (ch >= 1 && ch <= 13 && air > chanBySlot[slotIdx][ch - 1]) {
                chanBySlot[slotIdx][ch - 1] = air;
              } else if (ch > 14) {
                const idx5 = channels5g.indexOf(ch);
                if (idx5 >= 0 && air > chanBySlot[slotIdx][13 + idx5]) {
                  chanBySlot[slotIdx][13 + idx5] = air;
                }
              }
            }
          }
        } catch {
          console.warn(`[Cron] Malformed channels_json for ${stationId} @ ${r.timestamp}`);
        }
      }

      const btRes = await env.DB.prepare(`
        SELECT
          CAST((timestamp - ?) / 1800 AS INTEGER) as slot_idx,
          MAX(ble_unique_devices) as max_ble,
          MAX(classic_total) as max_classic
        FROM station_bluetooth_summary
        WHERE station_id = ? AND timestamp >= ? AND timestamp < ?
        GROUP BY slot_idx
      `).bind(startOfYesterday, stationId, startOfYesterday, endOfYesterday)
        .all<{ slot_idx: number; max_ble: number; max_classic: number }>();

      const btBySlot: Record<number, { max_ble: number; max_classic: number }> = {};
      for (const r of (btRes.results || [])) {
        btBySlot[r.slot_idx] = { max_ble: r.max_ble ?? 0, max_classic: r.max_classic ?? 0 };
      }

      const batRes = await env.DB.prepare(`
        SELECT
          CAST((timestamp - ?) / 1800 AS INTEGER) as slot_idx,
          MAX(battery_mv) as max_bat
        FROM station_battery_history
        WHERE station_id = ? AND timestamp >= ? AND timestamp < ?
        GROUP BY slot_idx
      `).bind(startOfYesterday, stationId, startOfYesterday, endOfYesterday)
        .all<{ slot_idx: number; max_bat: number }>();

      const batBySlot: Record<number, number> = {};
      for (const r of (batRes.results || [])) {
        batBySlot[r.slot_idx] = r.max_bat;
      }

      // Aggregate IEEE 802.15.4 peak packet activity per 30-min slot
      const z154BySlot: Record<number, number> = {};
      try {
        const zRes = await env.DB.prepare(`
          SELECT
            CAST((timestamp - ?) / 1800 AS INTEGER) as slot_idx,
            MAX(total_packets) as max_pkts
          FROM station_802154_scans
          WHERE station_id = ? AND timestamp >= ? AND timestamp < ?
          GROUP BY slot_idx
        `).bind(startOfYesterday, stationId, startOfYesterday, endOfYesterday)
          .all<{ slot_idx: number; max_pkts: number }>();
        for (const r of (zRes.results || [])) {
          z154BySlot[r.slot_idx] = r.max_pkts ?? 0;
        }
      } catch {}

      const stmts: D1PreparedStatement[] = [];
      for (let slot = 0; slot < 48; slot++) {
        const hasChan = Boolean(chanBySlot[slot]);
        const hasData = hasChan || btBySlot[slot] || batBySlot[slot] !== undefined || z154BySlot[slot] !== undefined;
        if (!hasData) continue;

        const slotStartTs = startOfYesterday + (slot * 1800);
        const chanJson = hasChan ? JSON.stringify(chanBySlot[slot]) : null;
        const btData = btBySlot[slot] || { max_ble: 0, max_classic: 0 };
        const batMv = batBySlot[slot] ?? null;
        const z154Pkts = z154BySlot[slot] ?? 0;

        stmts.push(
          env.DB.prepare(`
            INSERT INTO daily_30min_summaries (
              station_id, date, interval_index, start_timestamp,
              channel_max_airtime, ble_max_unique, classic_max, battery_mv, z154_max_pkts
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(station_id, start_timestamp) DO UPDATE SET
              date = excluded.date,
              interval_index = excluded.interval_index,
              channel_max_airtime = CASE
                WHEN ? AND (
                  LENGTH(excluded.channel_max_airtime) >= LENGTH(COALESCE(daily_30min_summaries.channel_max_airtime, '[]'))
                  OR COALESCE(daily_30min_summaries.channel_max_airtime, '[]') = '[]'
                ) THEN excluded.channel_max_airtime
                ELSE daily_30min_summaries.channel_max_airtime
              END,
              ble_max_unique = MAX(daily_30min_summaries.ble_max_unique, excluded.ble_max_unique),
              classic_max = MAX(daily_30min_summaries.classic_max, excluded.classic_max),
              battery_mv = COALESCE(excluded.battery_mv, daily_30min_summaries.battery_mv),
              z154_max_pkts = MAX(COALESCE(daily_30min_summaries.z154_max_pkts, 0), excluded.z154_max_pkts)
          `).bind(
            stationId, yesterdayStr, slot, slotStartTs,
            chanJson ?? "[]", btData.max_ble, btData.max_classic, batMv, z154Pkts,
            hasChan ? 1 : 0
          )
        );
      }

      if (stmts.length > 0) {
        await env.DB.batch(stmts);
      }
    }
    console.log(`[Cron] 48 30-minute intervals aggregated successfully for ${yesterdayStr}.`);
  } catch (err) {
    console.error("[Cron] Error aggregating 48 30-minute summaries:", err);
  }

  // 2. Purge raw records older than 30 days using indexed per-station DELETEs
  const retentionCutoff = now - (30 * 86400);
  try {
    let totalPurgedM = 0;
    let totalPurgedBat = 0;
    let totalPurgedBt = 0;
    let totalPurgedCh = 0;

    for (const st of stationList) {
      const sid = st.station_id;
      const results = await env.DB.batch([
        env.DB.prepare("DELETE FROM measurements WHERE station_id = ? AND timestamp < ?").bind(sid, retentionCutoff),
        env.DB.prepare("DELETE FROM station_battery_history WHERE station_id = ? AND timestamp < ?").bind(sid, retentionCutoff),
        env.DB.prepare("DELETE FROM station_bluetooth_summary WHERE station_id = ? AND timestamp < ?").bind(sid, retentionCutoff),
        env.DB.prepare("DELETE FROM station_channel_scans WHERE station_id = ? AND timestamp < ?").bind(sid, retentionCutoff)
      ]);
      totalPurgedM += results[0]?.meta?.changes ?? 0;
      totalPurgedBat += results[1]?.meta?.changes ?? 0;
      totalPurgedBt += results[2]?.meta?.changes ?? 0;
      totalPurgedCh += results[3]?.meta?.changes ?? 0;

      try {
        await env.DB.batch([
          env.DB.prepare("DELETE FROM station_ble_sensor_readings WHERE station_id = ? AND timestamp < ?").bind(sid, retentionCutoff),
          env.DB.prepare("DELETE FROM station_802154_scans WHERE station_id = ? AND timestamp < ?").bind(sid, retentionCutoff)
        ]);
      } catch {}
    }

    console.log(
      `[Cron] Purged expired records — Measurements: ${totalPurgedM}, Battery: ${totalPurgedBat}, BT: ${totalPurgedBt}, Channel scans: ${totalPurgedCh}.`
    );

    // Strip historical BLE devices_json older than 24h (keeps 24h "Recently Seen" view intact while preventing DB bloat)
    const btJsonCutoff = now - 86400;
    let totalPrunedBtJson = 0;
    for (const st of stationList) {
      try {
        const res = await env.DB.prepare(
          "UPDATE station_bluetooth_summary SET devices_json = NULL WHERE station_id = ? AND timestamp < ? AND devices_json IS NOT NULL"
        ).bind(st.station_id, btJsonCutoff).run();
        totalPrunedBtJson += res.meta?.changes ?? 0;
      } catch {}
    }
    console.log(`[Cron] Cleared devices_json from ${totalPrunedBtJson} historical BT summary rows (>24h).`);

    const purgeCache = await env.DB.prepare("DELETE FROM station_overview_cache WHERE cached_at < ?")
      .bind(now - 86400)
      .run();
    console.log(`[Cron] Purged ${purgeCache.meta?.changes ?? 0} expired cached overviews.`);

    try {
      await env.DB.prepare("DELETE FROM admin_login_attempts WHERE window_start < ? AND locked_until < ?")
        .bind(now - 86400, now)
        .run();
    } catch {}
  } catch (err) {
    console.error("[Cron] Error purging old telemetry records:", err);
  }

  console.log("[Cron] Daily maintenance routine completed.");
}
