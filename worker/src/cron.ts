import { Env } from "./types";

export async function handleScheduledMaintenance(_event: ScheduledEvent, env: Env): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  console.log(`[Cron] Starting daily telemetry maintenance at timestamp ${now}...`);

  // Calculate yesterday's UTC boundaries
  const yesterday = new Date(Date.now() - 86400 * 1000);
  const yYear = yesterday.getUTCFullYear();
  const yMonth = String(yesterday.getUTCMonth() + 1).padStart(2, "0");
  const yDay = String(yesterday.getUTCDate()).padStart(2, "0");
  const yesterdayStr = `${yYear}-${yMonth}-${yDay}`;

  const startOfYesterday = Math.floor(Date.UTC(yYear, yesterday.getUTCMonth(), yesterday.getUTCDate(), 0, 0, 0) / 1000);
  const endOfYesterday = startOfYesterday + 86400;

  console.log(`[Cron] Aggregating daily summaries for date ${yesterdayStr} (${startOfYesterday} to ${endOfYesterday})...`);

  // 1. Aggregate yesterday's measurements into daily_summaries (uses idx_measurements_timestamp)
  try {
    await env.DB.prepare(`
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
      WHERE timestamp >= ? AND timestamp < ?
      GROUP BY station_id, ssid
    `)
    .bind(yesterdayStr, startOfYesterday, endOfYesterday)
    .run();

    console.log(`[Cron] Daily summaries aggregated successfully for ${yesterdayStr}.`);
  } catch (err) {
    console.error("[Cron] Error aggregating daily summaries:", err);
  }

  // Fetch registered stations directly (4 rows read instead of 44,000-row 3-table UNION!)
  let stationList: { station_id: string }[] = [];
  try {
    const stationsResult = await env.DB.prepare("SELECT station_id FROM stations").all<{ station_id: string }>();
    stationList = stationsResult.results || [];
  } catch (err) {
    console.error("[Cron] Error fetching station list:", err);
  }

  // 1b. Aggregate yesterday's 48 30-minute intervals into daily_30min_summaries
  try {
    console.log(`[Cron] Aggregating 48 30-minute intervals for ${yesterdayStr} across ${stationList.length} stations...`);

    for (const st of stationList) {
      const stationId = st.station_id;

      // Read compact channel scans (1 row per scan instead of 13!)
      const chanRes = await env.DB.prepare(`
        SELECT timestamp, channels_json
        FROM station_channel_scans
        WHERE station_id = ? AND timestamp >= ? AND timestamp < ?
      `)
      .bind(stationId, startOfYesterday, endOfYesterday)
      .all<{ timestamp: number; channels_json: string }>();

      const channels5g = [
        36, 40, 44, 48, 52, 56, 60, 64,
        100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 144,
        149, 153, 157, 161, 165
      ];
      const chanBySlot: Record<number, number[]> = {};
      for (const r of (chanRes.results || [])) {
        const slotIdx = Math.min(47, Math.max(0, Math.floor((r.timestamp - startOfYesterday) / 1800)));
        try {
          const arr = JSON.parse(r.channels_json);
          if (Array.isArray(arr)) {
            const rowHas5g = arr.some(item => (item.c ?? item.channel) > 14);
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
        } catch {}
      }

      // Group bluetooth max unique BLE and Classic by 30-minute slot
      const btRes = await env.DB.prepare(`
        SELECT
          CAST((timestamp - ?) / 1800 AS INTEGER) as slot_idx,
          MAX(ble_unique_devices) as max_ble,
          MAX(classic_total) as max_classic
        FROM station_bluetooth_summary
        WHERE station_id = ? AND timestamp >= ? AND timestamp < ?
        GROUP BY slot_idx
      `)
      .bind(startOfYesterday, stationId, startOfYesterday, endOfYesterday)
      .all<{ slot_idx: number; max_ble: number; max_classic: number }>();

      const btBySlot: Record<number, { max_ble: number; max_classic: number }> = {};
      for (const r of (btRes.results || [])) {
        btBySlot[r.slot_idx] = { max_ble: r.max_ble ?? 0, max_classic: r.max_classic ?? 0 };
      }

      // Group battery voltage max by 30-minute slot
      const batRes = await env.DB.prepare(`
        SELECT
          CAST((timestamp - ?) / 1800 AS INTEGER) as slot_idx,
          MAX(battery_mv) as max_bat
        FROM station_battery_history
        WHERE station_id = ? AND timestamp >= ? AND timestamp < ?
        GROUP BY slot_idx
      `)
      .bind(startOfYesterday, stationId, startOfYesterday, endOfYesterday)
      .all<{ slot_idx: number; max_bat: number }>();

      const batBySlot: Record<number, number> = {};
      for (const r of (batRes.results || [])) {
        batBySlot[r.slot_idx] = r.max_bat;
      }

      // Build statements only for active slots and batch upsert
      const stmts: D1PreparedStatement[] = [];
      for (let slot = 0; slot < 48; slot++) {
        const hasData = chanBySlot[slot] || btBySlot[slot] || batBySlot[slot] !== undefined;
        if (!hasData) continue;

        const slotStartTs = startOfYesterday + (slot * 1800);
        const chanArr = chanBySlot[slot] || new Array(13).fill(0);
        const btData = btBySlot[slot] || { max_ble: 0, max_classic: 0 };
        const batMv = batBySlot[slot] ?? null;

        stmts.push(
          env.DB.prepare(`
            INSERT INTO daily_30min_summaries (
              station_id, date, interval_index, start_timestamp,
              channel_max_airtime, ble_max_unique, classic_max, battery_mv
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(station_id, date, interval_index) DO UPDATE SET
              start_timestamp = excluded.start_timestamp,
              channel_max_airtime = excluded.channel_max_airtime,
              ble_max_unique = MAX(daily_30min_summaries.ble_max_unique, excluded.ble_max_unique),
              classic_max = MAX(daily_30min_summaries.classic_max, excluded.classic_max),
              battery_mv = COALESCE(excluded.battery_mv, daily_30min_summaries.battery_mv)
          `).bind(
            stationId,
            yesterdayStr,
            slot,
            slotStartTs,
            JSON.stringify(chanArr),
            btData.max_ble,
            btData.max_classic,
            batMv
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

  // 2. Purge raw records older than 30 days using indexed per-station DELETEs (avoids full table scans!)
  const retentionCutoff = now - (30 * 86400);
  console.log(`[Cron] Purging raw records older than ${retentionCutoff} (30 days retention)...`);

  try {
    // measurements has idx_measurements_timestamp so global DELETE is indexed
    const purgeM = await env.DB.prepare("DELETE FROM measurements WHERE timestamp < ?")
      .bind(retentionCutoff)
      .run();
    console.log(`[Cron] Purged ${purgeM.meta?.changes ?? 0} expired measurements.`);

    // Per-station indexed purges for tables indexed on (station_id, timestamp/last_seen)
    let totalPurgedAps = 0;
    let totalPurgedBat = 0;
    let totalPurgedBt = 0;
    let totalPurgedCh = 0;

    for (const st of stationList) {
      const sid = st.station_id;
      const results = await env.DB.batch([
        env.DB.prepare("DELETE FROM station_discovered_aps WHERE station_id = ? AND last_seen < ?").bind(sid, retentionCutoff),
        env.DB.prepare("DELETE FROM station_battery_history WHERE station_id = ? AND timestamp < ?").bind(sid, retentionCutoff),
        env.DB.prepare("DELETE FROM station_bluetooth_summary WHERE station_id = ? AND timestamp < ?").bind(sid, retentionCutoff),
        env.DB.prepare("DELETE FROM station_channel_scans WHERE station_id = ? AND timestamp < ?").bind(sid, retentionCutoff)
      ]);
      totalPurgedAps += results[0]?.meta?.changes ?? 0;
      totalPurgedBat += results[1]?.meta?.changes ?? 0;
      totalPurgedBt += results[2]?.meta?.changes ?? 0;
      totalPurgedCh += results[3]?.meta?.changes ?? 0;

      try {
        await env.DB.batch([
          env.DB.prepare("DELETE FROM station_ble_sensor_readings WHERE station_id = ? AND timestamp < ?").bind(sid, retentionCutoff),
          env.DB.prepare("DELETE FROM station_802154_scans WHERE station_id = ? AND timestamp < ?").bind(sid, retentionCutoff),
          env.DB.prepare("DELETE FROM station_discovered_154_nodes WHERE station_id = ? AND last_seen < ?").bind(sid, retentionCutoff)
        ]);
      } catch {}
    }

    console.log(
      `[Cron] Purged expired records — APs: ${totalPurgedAps}, Battery: ${totalPurgedBat}, BT: ${totalPurgedBt}, Channel scans: ${totalPurgedCh}.`
    );

    // Purge cached overviews older than 1 day
    const purgeCache = await env.DB.prepare("DELETE FROM station_overview_cache WHERE cached_at < ?")
      .bind(now - 86400)
      .run();
    console.log(`[Cron] Purged ${purgeCache.meta?.changes ?? 0} expired cached overviews.`);
  } catch (err) {
    console.error("[Cron] Error purging old telemetry records:", err);
  }

  console.log("[Cron] Daily maintenance routine completed.");
}
