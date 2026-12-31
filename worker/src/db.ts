import {
  Env,
  StationRecord,
  StationPublicRecord,
  MeasurementRecord,
  ScanSurveyRecord,
  InactiveSurveyRecord,
  NetworkDiagnosticsPayload,
  NetworkDiagnosticsRecord,
  ChannelUtilizationPayload,
  ChannelUtilizationRecord,
  BluetoothPayload,
  BluetoothRecord,
  InactiveBluetoothRecord,
  OutlierRecord,
  BleSensorReadingRecord,
  I154Payload,
  MatterMdnsPayload,
  I154LatestRecord,
  Discovered154NodeRecord,
  DailySensorSummaryRecord,
  AlertConfigRecord,
  AlertStateRecord,
  FleetStationOverview,
  SensorApiDirectoryRow
} from "./types";
import { compareSemVer } from "./ota";

export class Database {
  private db: D1Database;

  constructor(env: Env) {
    this.db = env.DB;
  }

  async getStationByToken(deviceToken: string): Promise<StationRecord | null> {
    const result = await this.db
      .prepare("SELECT * FROM stations WHERE device_token = ? LIMIT 1")
      .bind(deviceToken)
      .first<StationRecord>();
    return result;
  }

  async getStationById(stationId: string): Promise<StationRecord | null> {
    const result = await this.db
      .prepare("SELECT * FROM stations WHERE station_id = ? LIMIT 1")
      .bind(stationId)
      .first<StationRecord>();
    return result;
  }

  private async ensureVisibilityColumn(): Promise<void> {
    try {
      await this.db.prepare("ALTER TABLE stations ADD COLUMN is_hidden INTEGER DEFAULT 0").run();
    } catch (e: any) {
      const msg = String(e?.message || e || "");
      if (!msg.toLowerCase().includes("duplicate column")) {
        throw e;
      }
    }
  }

  private async ensureSensorApiColumn(): Promise<void> {
    try {
      await this.db.prepare("ALTER TABLE station_ble_sensor_names ADD COLUMN api_enabled INTEGER NOT NULL DEFAULT 0").run();
    } catch (e: any) {
      const msg = String(e?.message || e || "").toLowerCase();
      if (!msg.includes("duplicate column")) {
        if (msg.includes("no such table")) {
          await this.ensureC6Schema();
          try {
            await this.db.prepare("ALTER TABLE station_ble_sensor_names ADD COLUMN api_enabled INTEGER NOT NULL DEFAULT 0").run();
          } catch (e2: any) {
            if (!String(e2?.message || e2 || "").toLowerCase().includes("duplicate column")) {
              throw e2;
            }
          }
        } else {
          throw e;
        }
      }
    }
  }

  private async ensureC6Schema(): Promise<void> {
    const stmts = [
      "ALTER TABLE station_bluetooth_summary ADD COLUMN scan_mode TEXT DEFAULT 'passive'",
      "ALTER TABLE station_bluetooth_summary ADD COLUMN ble_4_count INTEGER DEFAULT 0",
      "ALTER TABLE station_bluetooth_summary ADD COLUMN ble_5_count INTEGER DEFAULT 0",
      "ALTER TABLE station_bluetooth_summary ADD COLUMN ble_sensors INTEGER DEFAULT 0",
      "ALTER TABLE station_latest_bluetooth ADD COLUMN scan_mode TEXT DEFAULT 'passive'",
      "ALTER TABLE station_latest_bluetooth ADD COLUMN ble_4_count INTEGER DEFAULT 0",
      "ALTER TABLE station_latest_bluetooth ADD COLUMN ble_5_count INTEGER DEFAULT 0",
      "ALTER TABLE station_latest_bluetooth ADD COLUMN ble_sensors INTEGER DEFAULT 0",
      "ALTER TABLE daily_30min_summaries ADD COLUMN z154_max_pkts INTEGER DEFAULT 0",
      "ALTER TABLE station_latest_scan ADD COLUMN discovered_aps_json TEXT",
      "ALTER TABLE station_latest_802154 ADD COLUMN discovered_nodes_json TEXT",
      `CREATE TABLE IF NOT EXISTS station_ble_sensor_readings (
        station_id TEXT NOT NULL, timestamp INTEGER NOT NULL, mac TEXT NOT NULL,
        name TEXT, vendor TEXT, ble_ver TEXT, temp_c REAL, humidity REAL,
        battery INTEGER, rssi INTEGER, PRIMARY KEY (station_id, timestamp, mac)
      ) WITHOUT ROWID`,
      `CREATE TABLE IF NOT EXISTS station_latest_ble_sensors (
        station_id TEXT NOT NULL, mac TEXT NOT NULL, timestamp INTEGER NOT NULL,
        name TEXT, vendor TEXT, ble_ver TEXT, temp_c REAL, humidity REAL,
        battery INTEGER, rssi INTEGER, PRIMARY KEY (station_id, mac)
      )`,
      `CREATE TABLE IF NOT EXISTS station_802154_scans (
        station_id TEXT NOT NULL, timestamp INTEGER NOT NULL, scan_duration_ms INTEGER,
        zigbee_count INTEGER NOT NULL DEFAULT 0, thread_count INTEGER NOT NULL DEFAULT 0,
        total_packets INTEGER NOT NULL DEFAULT 0, channels_json TEXT NOT NULL, nodes_json TEXT,
        PRIMARY KEY (station_id, timestamp)
      )`,
      `CREATE TABLE IF NOT EXISTS station_latest_802154 (
        station_id TEXT PRIMARY KEY, timestamp INTEGER NOT NULL, scan_duration_ms INTEGER,
        zigbee_count INTEGER NOT NULL DEFAULT 0, thread_count INTEGER NOT NULL DEFAULT 0,
        total_packets INTEGER NOT NULL DEFAULT 0, channels_json TEXT NOT NULL, nodes_json TEXT,
        matter_mdns_json TEXT, discovered_nodes_json TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS station_ble_sensor_names (
        station_id TEXT NOT NULL, mac TEXT NOT NULL, custom_name TEXT NOT NULL, updated_at INTEGER NOT NULL,
        api_enabled INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (station_id, mac)
      )`
    ];
    for (const sql of stmts) {
      try { await this.db.prepare(sql).run(); } catch {}
    }
  }

  private async ensureV140Schema(): Promise<void> {
    const stmts = [
      "ALTER TABLE stations ADD COLUMN reset_reason TEXT",
      "ALTER TABLE stations ADD COLUMN boot_count INTEGER DEFAULT 0",
      "ALTER TABLE stations ADD COLUMN free_heap INTEGER",
      "ALTER TABLE stations ADD COLUMN max_alloc_heap INTEGER",
      "ALTER TABLE stations ADD COLUMN spool_pending INTEGER DEFAULT 0",
      "ALTER TABLE stations ADD COLUMN country_code TEXT",
      "ALTER TABLE measurements ADD COLUMN rssi INTEGER",
      "ALTER TABLE station_latest_measurements ADD COLUMN rssi INTEGER",
      `CREATE TABLE IF NOT EXISTS daily_sensor_summaries (
        station_id TEXT NOT NULL, date TEXT NOT NULL, mac TEXT NOT NULL, name TEXT, vendor TEXT,
        sample_count INTEGER NOT NULL DEFAULT 0, temp_min REAL, temp_avg REAL, temp_max REAL,
        hum_min REAL, hum_avg REAL, hum_max REAL, batt_min INTEGER, batt_avg REAL, rssi_avg REAL,
        PRIMARY KEY (station_id, date, mac)
      )`,
      `CREATE TABLE IF NOT EXISTS alert_config (
        id INTEGER PRIMARY KEY CHECK (id = 1), enabled INTEGER NOT NULL DEFAULT 0,
        webhook_type TEXT NOT NULL DEFAULT 'generic', webhook_url TEXT, telegram_chat_id TEXT,
        offline_minutes INTEGER NOT NULL DEFAULT 45, battery_low_mv INTEGER NOT NULL DEFAULT 3450,
        airtime_high_pct REAL NOT NULL DEFAULT 75, sensor_batt_low_pct INTEGER NOT NULL DEFAULT 15,
        sensor_temp_min REAL, sensor_temp_max REAL, alert_captive_portal INTEGER NOT NULL DEFAULT 1,
        alert_outage INTEGER NOT NULL DEFAULT 1, cooldown_minutes INTEGER NOT NULL DEFAULT 60,
        updated_at INTEGER NOT NULL DEFAULT 0
      )`,
      `CREATE TABLE IF NOT EXISTS alert_state (
        alert_key TEXT PRIMARY KEY, station_id TEXT NOT NULL, rule_type TEXT NOT NULL,
        status TEXT NOT NULL, last_triggered INTEGER NOT NULL DEFAULT 0, last_resolved INTEGER, last_message TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS admin_login_attempts (
        ip TEXT PRIMARY KEY, attempts INTEGER NOT NULL DEFAULT 0,
        window_start INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0
      )`
    ];
    for (const sql of stmts) {
      try {
        await this.db.prepare(sql).run();
      } catch (e: any) {
        const msg = String(e?.message || e || "").toLowerCase();
        if (!msg.includes("duplicate column") && !msg.includes("already exists")) {
          console.warn("[DB ensureV140Schema]", msg);
        }
      }
    }
  }

  private async runWithVisibilityColumn<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e: any) {
      const msg = String(e?.message || e || "").toLowerCase();
      if (msg.includes("no such column") && msg.includes("is_hidden")) {
        await this.ensureVisibilityColumn();
        return await fn();
      }
      throw e;
    }
  }

  async upsertStation(stationId: string, description: string, deviceToken: string): Promise<void> {
    const now = Math.floor(Date.now() / 1000);
    await this.runWithVisibilityColumn(async () => {
      await this.db
        .prepare(`
          INSERT INTO stations (station_id, description, device_token, created_at, last_seen, is_hidden)
          VALUES (?, ?, ?, ?, ?, 0)
          ON CONFLICT(station_id) DO UPDATE SET
            description = excluded.description,
            device_token = excluded.device_token,
            last_seen = excluded.last_seen,
            is_hidden = 0
        `)
        .bind(stationId, description, deviceToken, now, now)
        .run();
    });
  }

  async renameStation(oldId: string, newId: string): Promise<void> {
    if (!oldId || !newId || oldId === newId) return;
    const statements = [
      this.db.prepare("UPDATE stations SET station_id = ? WHERE station_id = ?").bind(newId, oldId),
      this.db.prepare("UPDATE measurements SET station_id = ? WHERE station_id = ?").bind(newId, oldId),
      this.db.prepare("UPDATE station_latest_measurements SET station_id = ? WHERE station_id = ?").bind(newId, oldId),
      this.db.prepare("UPDATE station_latest_scan SET station_id = ? WHERE station_id = ?").bind(newId, oldId),
      this.db.prepare("UPDATE station_channel_scans SET station_id = ? WHERE station_id = ?").bind(newId, oldId),
      this.db.prepare("UPDATE station_network_diagnostics SET station_id = ? WHERE station_id = ?").bind(newId, oldId),
      this.db.prepare("UPDATE daily_summaries SET station_id = ? WHERE station_id = ?").bind(newId, oldId),
      this.db.prepare("UPDATE station_overview_cache SET station_id = ? WHERE station_id = ?").bind(newId, oldId),
      this.db.prepare("UPDATE station_bluetooth_summary SET station_id = ? WHERE station_id = ?").bind(newId, oldId),
      this.db.prepare("UPDATE station_latest_bluetooth SET station_id = ? WHERE station_id = ?").bind(newId, oldId),
      this.db.prepare("UPDATE station_battery_history SET station_id = ? WHERE station_id = ?").bind(newId, oldId),
      this.db.prepare("UPDATE station_network_diagnostics_history SET station_id = ? WHERE station_id = ?").bind(newId, oldId),
      this.db.prepare("UPDATE daily_30min_summaries SET station_id = ? WHERE station_id = ?").bind(newId, oldId),
      this.db.prepare("UPDATE station_ble_sensor_readings SET station_id = ? WHERE station_id = ?").bind(newId, oldId),
      this.db.prepare("UPDATE station_latest_ble_sensors SET station_id = ? WHERE station_id = ?").bind(newId, oldId),
      this.db.prepare("UPDATE station_802154_scans SET station_id = ? WHERE station_id = ?").bind(newId, oldId),
      this.db.prepare("UPDATE station_latest_802154 SET station_id = ? WHERE station_id = ?").bind(newId, oldId),
      this.db.prepare("UPDATE station_ble_sensor_names SET station_id = ? WHERE station_id = ?").bind(newId, oldId)
    ];
    try {
      await this.db.batch(statements);
    } catch {
      await this.ensureC6Schema();
      await this.db.batch(statements);
    }
  }

  async updateStationDescription(stationId: string, description: string): Promise<void> {
    await this.db
      .prepare("UPDATE stations SET description = ? WHERE station_id = ?")
      .bind(description, stationId)
      .run();
  }

  async updateStationLastSeen(
    stationId: string,
    timestamp: number,
    meta?: {
      firmware_version?: string;
      board_type?: string;
      battery_mv?: number;
      reset_reason?: string;
      boot_count?: number;
      free_heap?: number;
      max_alloc_heap?: number;
      spool_pending?: number;
      country_code?: string;
    }
  ): Promise<void> {
    const runUpdate = async () => {
      await this.runWithVisibilityColumn(async () => {
        if (meta && (
          meta.firmware_version || meta.board_type || meta.battery_mv !== undefined ||
          meta.reset_reason || meta.boot_count !== undefined || meta.free_heap !== undefined ||
          meta.max_alloc_heap !== undefined || meta.spool_pending !== undefined || meta.country_code
        )) {
          await this.db
            .prepare(`
              UPDATE stations SET
                last_seen = ?,
                is_hidden = 0,
                firmware_version = COALESCE(?, firmware_version),
                board_type = COALESCE(?, board_type),
                battery_mv = COALESCE(?, battery_mv),
                reset_reason = COALESCE(?, reset_reason),
                boot_count = COALESCE(?, boot_count),
                free_heap = COALESCE(?, free_heap),
                max_alloc_heap = COALESCE(?, max_alloc_heap),
                spool_pending = COALESCE(?, spool_pending),
                country_code = COALESCE(?, country_code)
              WHERE station_id = ?
            `)
            .bind(
              timestamp,
              meta.firmware_version ?? null,
              meta.board_type ?? null,
              meta.battery_mv ?? null,
              meta.reset_reason ?? null,
              meta.boot_count ?? null,
              meta.free_heap ?? null,
              meta.max_alloc_heap ?? null,
              meta.spool_pending ?? null,
              meta.country_code ?? null,
              stationId
            )
            .run();
        } else {
          await this.db
            .prepare("UPDATE stations SET last_seen = ?, is_hidden = 0 WHERE station_id = ?")
            .bind(timestamp, stationId)
            .run();
        }
      });
    };

    try {
      await runUpdate();
    } catch (e: any) {
      if (String(e?.message || e || "").toLowerCase().includes("no such column")) {
        await this.ensureV140Schema();
        await runUpdate();
      } else {
        throw e;
      }
    }
  }

  async insertMeasurements(measurements: MeasurementRecord[]): Promise<number> {
    if (measurements.length === 0) return 0;
    
    const buildStatements = () => {
      const stmts: D1PreparedStatement[] = [];
      for (const m of measurements) {
        stmts.push(
          this.db
            .prepare(`
              INSERT INTO measurements (
                station_id, timestamp, ssid, bssid, channel, rssi,
                assoc_ms, dhcp_ms, google_ms, cloudflare_ms,
                microsoft_ms, facebook_ms, netflix_ms, apple_ms,
                gateway_ms, dns_ipv4_ms, dns_ipv6_ms, scan_duration_ms, battery_mv, status
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(station_id, timestamp, ssid) DO UPDATE SET
                bssid = excluded.bssid,
                channel = excluded.channel,
                rssi = excluded.rssi,
                assoc_ms = excluded.assoc_ms,
                dhcp_ms = excluded.dhcp_ms,
                google_ms = excluded.google_ms,
                cloudflare_ms = excluded.cloudflare_ms,
                microsoft_ms = excluded.microsoft_ms,
                facebook_ms = excluded.facebook_ms,
                netflix_ms = excluded.netflix_ms,
                apple_ms = excluded.apple_ms,
                gateway_ms = excluded.gateway_ms,
                dns_ipv4_ms = excluded.dns_ipv4_ms,
                dns_ipv6_ms = excluded.dns_ipv6_ms,
                scan_duration_ms = excluded.scan_duration_ms,
                battery_mv = excluded.battery_mv,
                status = excluded.status
            `)
            .bind(
              m.station_id, m.timestamp, m.ssid, m.bssid ?? null, m.channel ?? null, m.rssi ?? null,
              m.assoc_ms ?? null, m.dhcp_ms ?? null, m.google_ms ?? null, m.cloudflare_ms ?? null,
              m.microsoft_ms ?? null, m.facebook_ms ?? null, m.netflix_ms ?? null, m.apple_ms ?? null,
              m.gateway_ms ?? null, m.dns_ipv4_ms ?? null, m.dns_ipv6_ms ?? null,
              m.scan_duration_ms ?? null, m.battery_mv ?? null, m.status ?? "unknown"
            )
        );

        // Guard monotonicity so older offline spool records never overwrite a fresher snapshot
        stmts.push(
          this.db
            .prepare(`
              INSERT INTO station_latest_measurements (
                station_id, ssid, timestamp, bssid, channel, rssi,
                assoc_ms, dhcp_ms, google_ms, cloudflare_ms,
                microsoft_ms, facebook_ms, netflix_ms, apple_ms,
                gateway_ms, dns_ipv4_ms, dns_ipv6_ms, scan_duration_ms, battery_mv, status
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(station_id, ssid) DO UPDATE SET
                timestamp = excluded.timestamp,
                bssid = excluded.bssid,
                channel = excluded.channel,
                rssi = excluded.rssi,
                assoc_ms = excluded.assoc_ms,
                dhcp_ms = excluded.dhcp_ms,
                google_ms = excluded.google_ms,
                cloudflare_ms = excluded.cloudflare_ms,
                microsoft_ms = excluded.microsoft_ms,
                facebook_ms = excluded.facebook_ms,
                netflix_ms = excluded.netflix_ms,
                apple_ms = excluded.apple_ms,
                gateway_ms = excluded.gateway_ms,
                dns_ipv4_ms = excluded.dns_ipv4_ms,
                dns_ipv6_ms = excluded.dns_ipv6_ms,
                scan_duration_ms = excluded.scan_duration_ms,
                battery_mv = excluded.battery_mv,
                status = excluded.status
              WHERE excluded.timestamp >= station_latest_measurements.timestamp
            `)
            .bind(
              m.station_id, m.ssid, m.timestamp, m.bssid ?? null, m.channel ?? null, m.rssi ?? null,
              m.assoc_ms ?? null, m.dhcp_ms ?? null, m.google_ms ?? null, m.cloudflare_ms ?? null,
              m.microsoft_ms ?? null, m.facebook_ms ?? null, m.netflix_ms ?? null, m.apple_ms ?? null,
              m.gateway_ms ?? null, m.dns_ipv4_ms ?? null, m.dns_ipv6_ms ?? null,
              m.scan_duration_ms ?? null, m.battery_mv ?? null, m.status ?? "unknown"
            )
        );
      }
      return stmts;
    };

    try {
      await this.db.batch(buildStatements());
    } catch (e: any) {
      if (String(e?.message || e || "").toLowerCase().includes("no such column")) {
        await this.ensureV140Schema();
        await this.db.batch(buildStatements());
      } else {
        throw e;
      }
    }
    return measurements.length;
  }

  parseDiscoveredApsJson(raw?: string | null): InactiveSurveyRecord[] {
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const list: InactiveSurveyRecord[] = [];
      for (const ap of parsed) {
        const bssid = typeof ap?.bssid === "string" ? ap.bssid.trim().toUpperCase() : "";
        if (!bssid) continue;
        list.push({
          ssid: ap.ssid ?? null,
          bssid,
          channel: typeof ap.channel === "number" ? ap.channel : null,
          rssi: typeof ap.rssi === "number" ? ap.rssi : null,
          quality: typeof ap.quality === "number" ? ap.quality : null,
          encryption: ap.encryption ?? null,
          phy_mode: ap.phy_mode ?? null,
          band: ap.band ?? (typeof ap.channel === "number" && ap.channel > 14 ? "5 GHz" : "2.4 GHz"),
          last_seen: Number(ap.last_seen) || 0
        });
      }
      list.sort((a, b) => b.last_seen - a.last_seen);
      return list;
    } catch {
      return [];
    }
  }

  async saveSurveys(stationId: string, timestamp: number, surveys: ScanSurveyRecord[], scanDurationMs?: number | null): Promise<number> {
    if (surveys.length === 0) return 0;

    const normalizedSurveys = surveys.map(s => ({
      ...s,
      bssid: s.bssid ? s.bssid.trim().toUpperCase() : null
    }));

    // 1. Read existing discovered AP catalog from station_latest_scan (1 row read)
    let existingAps: InactiveSurveyRecord[] = [];
    try {
      const row = await this.db
        .prepare("SELECT discovered_aps_json FROM station_latest_scan WHERE station_id = ?")
        .bind(stationId)
        .first<{ discovered_aps_json?: string | null }>();
      existingAps = this.parseDiscoveredApsJson(row?.discovered_aps_json);
    } catch (err: any) {
      if (String(err?.message || err || "").toLowerCase().includes("no such column")) {
        await this.ensureC6Schema();
      }
    }

    // 2. Merge incoming APs in memory, prune >30d entries, cap at 300 (1 single row write instead of 100-300+!)
    const cutoff30d = timestamp - (30 * 86400);
    const apMap = new Map<string, InactiveSurveyRecord>();
    for (const ap of existingAps) {
      if (ap.last_seen >= cutoff30d && ap.bssid) {
        apMap.set(ap.bssid, ap);
      }
    }
    for (const s of normalizedSurveys) {
      if (!s.bssid) continue;
      const prev = apMap.get(s.bssid);
      const rssi = (prev?.rssi != null && s.rssi != null)
        ? Math.max(prev.rssi, s.rssi)
        : (s.rssi ?? prev?.rssi ?? null);
      const quality = (prev?.quality != null && s.quality != null)
        ? Math.max(prev.quality, s.quality)
        : (s.quality ?? prev?.quality ?? null);
      apMap.set(s.bssid, {
        ssid: s.ssid ?? prev?.ssid ?? null,
        bssid: s.bssid,
        channel: s.channel ?? prev?.channel ?? null,
        rssi,
        quality,
        encryption: s.encryption ?? prev?.encryption ?? null,
        phy_mode: s.phy_mode ?? prev?.phy_mode ?? null,
        band: s.band ?? prev?.band ?? (s.channel && s.channel > 14 ? "5 GHz" : "2.4 GHz"),
        last_seen: Math.max(timestamp, prev?.last_seen ?? 0)
      });
    }
    const mergedAps = Array.from(apMap.values())
      .sort((a, b) => b.last_seen - a.last_seen)
      .slice(0, 300);

    const runUpsert = async () => {
      await this.db
        .prepare(`
          INSERT INTO station_latest_scan (station_id, timestamp, scan_json, scan_duration_ms, discovered_aps_json)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(station_id) DO UPDATE SET
            timestamp = CASE WHEN excluded.timestamp >= station_latest_scan.timestamp THEN excluded.timestamp ELSE station_latest_scan.timestamp END,
            scan_json = CASE WHEN excluded.timestamp >= station_latest_scan.timestamp THEN excluded.scan_json ELSE station_latest_scan.scan_json END,
            scan_duration_ms = CASE WHEN excluded.timestamp >= station_latest_scan.timestamp THEN excluded.scan_duration_ms ELSE station_latest_scan.scan_duration_ms END,
            discovered_aps_json = excluded.discovered_aps_json
        `)
        .bind(
          stationId,
          timestamp,
          JSON.stringify(normalizedSurveys),
          scanDurationMs ?? null,
          JSON.stringify(mergedAps)
        )
        .run();
    };

    try {
      await runUpsert();
    } catch (err: any) {
      if (String(err?.message || err || "").toLowerCase().includes("no such column")) {
        await this.ensureC6Schema();
        await runUpsert();
      } else {
        throw err;
      }
    }

    return surveys.length;
  }

  // Deprecated legacy insertSurveys kept for backward compatibility
  async insertSurveys(surveys: ScanSurveyRecord[]): Promise<number> {
    if (surveys.length === 0) return 0;
    const first = surveys[0];
    return await this.saveSurveys(first.station_id, first.timestamp, surveys);
  }

  async listStations(): Promise<StationPublicRecord[]> {
    const runQuery = async () => await this.runWithVisibilityColumn(async () => {
      const result = await this.db
        .prepare(`
          SELECT station_id, description, created_at, last_seen, firmware_version, board_type,
                 battery_mv, is_canary, target_version, reset_reason, boot_count, free_heap,
                 max_alloc_heap, spool_pending, country_code
          FROM stations
          WHERE COALESCE(is_hidden, 0) = 0
          ORDER BY last_seen DESC
        `)
        .all<StationPublicRecord>();
      return result.results;
    });
    try {
      return await runQuery();
    } catch (e: any) {
      if (String(e?.message || e || "").toLowerCase().includes("no such column")) {
        await this.ensureV140Schema();
        return await runQuery();
      }
      throw e;
    }
  }

  async getLatestMeasurements(stationId: string): Promise<MeasurementRecord[]> {
    const fastResult = await this.db
      .prepare("SELECT * FROM station_latest_measurements WHERE station_id = ? ORDER BY ssid ASC")
      .bind(stationId)
      .all<MeasurementRecord>();

    return fastResult.results || [];
  }

  async getLatestSurveyWithTimestamp(stationId: string): Promise<{
    timestamp: number | null;
    scan_duration_ms: number | null;
    surveys: ScanSurveyRecord[];
    discovered_aps: InactiveSurveyRecord[];
  }> {
    let cached: { timestamp: number; scan_duration_ms: number | null; scan_json: string; discovered_aps_json?: string | null } | null = null;
    try {
      cached = await this.db
        .prepare("SELECT timestamp, scan_duration_ms, scan_json, discovered_aps_json FROM station_latest_scan WHERE station_id = ?")
        .bind(stationId)
        .first<{ timestamp: number; scan_duration_ms: number | null; scan_json: string; discovered_aps_json?: string | null }>();
    } catch {
      cached = await this.db
        .prepare("SELECT timestamp, scan_duration_ms, scan_json FROM station_latest_scan WHERE station_id = ?")
        .bind(stationId)
        .first<{ timestamp: number; scan_duration_ms: number | null; scan_json: string }>();
    }

    const discoveredAps = this.parseDiscoveredApsJson(cached?.discovered_aps_json);

    if (cached && cached.scan_json) {
      try {
        const list = JSON.parse(cached.scan_json) as ScanSurveyRecord[];
        return {
          timestamp: cached.timestamp ?? null,
          scan_duration_ms: cached.scan_duration_ms ?? null,
          surveys: list.map(item => ({
            ...item,
            bssid: item.bssid ? item.bssid.trim().toUpperCase() : item.bssid
          })),
          discovered_aps: discoveredAps
        };
      } catch {}
    }

    return {
      timestamp: cached?.timestamp ?? null,
      scan_duration_ms: cached?.scan_duration_ms ?? null,
      surveys: [],
      discovered_aps: discoveredAps
    };
  }

  async getLatestSurvey(stationId: string): Promise<ScanSurveyRecord[]> {
    const res = await this.getLatestSurveyWithTimestamp(stationId);
    return res.surveys;
  }

  deriveInactiveSurveys(
    latestScanTs: number | null,
    latestSurvey: ScanSurveyRecord[],
    allDiscoveredAps: InactiveSurveyRecord[]
  ): InactiveSurveyRecord[] {
    if (!latestScanTs) return [];
    const activeBssids = new Set<string>();
    for (const item of latestSurvey) {
      if (item.bssid) activeBssids.add(item.bssid.trim().toUpperCase());
    }
    const since24h = latestScanTs - 86400;
    const seenInactive = new Set<string>();
    const filtered: InactiveSurveyRecord[] = [];
    for (const row of allDiscoveredAps) {
      if (row.last_seen < since24h || row.last_seen >= latestScanTs) continue;
      const upBssid = (row.bssid || "").trim().toUpperCase();
      if (!upBssid || activeBssids.has(upBssid) || seenInactive.has(upBssid)) continue;
      seenInactive.add(upBssid);
      filtered.push({ ...row, bssid: upBssid });
    }
    return filtered;
  }

  async getInactiveSurveys(stationId: string): Promise<InactiveSurveyRecord[]> {
    const latest = await this.getLatestSurveyWithTimestamp(stationId);
    return this.deriveInactiveSurveys(latest.timestamp, latest.surveys, latest.discovered_aps);
  }

  async getRecentMeasurements(stationId: string, limit: number = 2500): Promise<MeasurementRecord[]> {
    const result = await this.db
      .prepare(`
        SELECT * FROM measurements
        WHERE station_id = ?
        ORDER BY timestamp DESC
        LIMIT ?
      `)
      .bind(stationId, limit)
      .all<MeasurementRecord>();
    return result.results.reverse(); // Chronological order
  }

  async getRecentMeasurementsSince(stationId: string, sinceTimestamp: number, limit: number = 2500): Promise<MeasurementRecord[]> {
    const result = await this.db
      .prepare(`
        SELECT * FROM measurements
        WHERE station_id = ? AND timestamp >= ?
        ORDER BY timestamp DESC
        LIMIT ?
      `)
      .bind(stationId, sinceTimestamp, limit)
      .all<MeasurementRecord>();
    return result.results.reverse(); // Chronological order
  }

  async getDailySummaries(stationId: string, limitDays: number = 30) {
    const result = await this.db
      .prepare(`
        SELECT * FROM daily_summaries
        WHERE station_id = ?
        ORDER BY date DESC
        LIMIT ?
      `)
      .bind(stationId, limitDays * 5)
      .all();
    return result.results;
  }

  // Overview Temporary Dataset Cache
  async getOverviewCacheWithMeta(stationId: string, maxAgeSec: number = 21600): Promise<{ cached_at: number; data: string } | null> {
    const minCachedAt = Math.floor(Date.now() / 1000) - maxAgeSec;
    const result = await this.db
      .prepare("SELECT cached_at, data FROM station_overview_cache WHERE station_id = ? AND cached_at >= ?")
      .bind(stationId, minCachedAt)
      .first<{ cached_at: number; data: string }>();
    return result ?? null;
  }

  async getOverviewCache(stationId: string, maxAgeSec: number = 21600): Promise<string | null> {
    const res = await this.getOverviewCacheWithMeta(stationId, maxAgeSec);
    return res?.data ?? null;
  }

  async setOverviewCache(stationId: string, data: string): Promise<void> {
    const now = Math.floor(Date.now() / 1000);
    await this.db
      .prepare(`
        INSERT INTO station_overview_cache (station_id, cached_at, data)
        VALUES (?, ?, ?)
        ON CONFLICT(station_id) DO UPDATE SET
          cached_at = excluded.cached_at,
          data = excluded.data
      `)
      .bind(stationId, now, data)
      .run();
  }

  async compareAndSwapOverviewCache(stationId: string, expectedPrevData: string, newData: string): Promise<boolean> {
    const now = Math.floor(Date.now() / 1000);
    const res = await this.db
      .prepare(`
        UPDATE station_overview_cache
        SET cached_at = ?, data = ?
        WHERE station_id = ? AND data = ?
      `)
      .bind(now, newData, stationId, expectedPrevData)
      .run();
    return (res.meta?.changes ?? 0) > 0;
  }

  async invalidateOverviewCache(stationId: string): Promise<void> {
    await this.db
      .prepare("DELETE FROM station_overview_cache WHERE station_id = ?")
      .bind(stationId)
      .run();
  }

  async saveNetworkDiagnostics(stationId: string, timestamp: number, diag: NetworkDiagnosticsPayload): Promise<void> {
    const ssid = diag.ssid || "primary";

    // 1. Fetch current diagnostics for change detection (ignoring DNS response times)
    const existing = await this.db
      .prepare("SELECT * FROM station_network_diagnostics WHERE station_id = ? AND ssid = ?")
      .bind(stationId, ssid)
      .first<NetworkDiagnosticsRecord>();

    const gwIp = diag.gateway_ip ?? null;
    const gwVendor = diag.gateway_vendor ?? "Unknown";
    const webExposed = diag.web_exposed ? 1 : 0;
    const loginUrl = diag.login_url ?? null;
    const httpsRedirect = diag.https_redirect ? 1 : 0;
    const mtu1500 = diag.mtu_1500_ok ? 1 : 0;
    const mtu1492 = diag.mtu_1492_ok ? 1 : 0;
    const mtu1420 = diag.mtu_1420_ok ? 1 : 0;
    const dnsIpv6Timeout = diag.dns_ipv6_timeout ? 1 : 0;
    const dnsRebindBlocked = diag.dns_rebind_blocked ? 1 : 0;
    const captiveDetected = diag.captive_portal_detected ? 1 : 0;
    const openPorts = diag.open_ports ?? null;
    const detailsJson = diag.details_json ?? null;

    let isChanged = false;
    if (!existing) {
      isChanged = true; // Initial observation recorded long-term once
    } else {
      isChanged = (
        existing.gateway_ip !== gwIp ||
        existing.gateway_vendor !== gwVendor ||
        (existing.web_exposed ? 1 : 0) !== webExposed ||
        existing.login_url !== loginUrl ||
        (existing.https_redirect ? 1 : 0) !== httpsRedirect ||
        (existing.mtu_1500_ok ? 1 : 0) !== mtu1500 ||
        (existing.mtu_1492_ok ? 1 : 0) !== mtu1492 ||
        (existing.mtu_1420_ok ? 1 : 0) !== mtu1420 ||
        (existing.dns_ipv6_timeout ? 1 : 0) !== dnsIpv6Timeout ||
        (existing.dns_rebind_blocked ? 1 : 0) !== dnsRebindBlocked ||
        (existing.captive_portal_detected ? 1 : 0) !== captiveDetected ||
        existing.open_ports !== openPorts ||
        existing.details_json !== detailsJson
      );
    }

    // 2. If initial record or configuration/firewall changed, insert into long-term history
    if (isChanged) {
      try {
        await this.db
          .prepare(`
            INSERT INTO station_network_diagnostics_history (
              station_id, ssid, timestamp, gateway_ip, gateway_vendor,
              web_exposed, login_url, https_redirect,
              mtu_1500_ok, mtu_1492_ok, mtu_1420_ok,
              dns_ipv6_timeout, dns_rebind_blocked, captive_portal_detected,
              open_ports, details_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `)
          .bind(
            stationId,
            ssid,
            timestamp,
            gwIp,
            gwVendor,
            webExposed,
            loginUrl,
            httpsRedirect,
            mtu1500,
            mtu1492,
            mtu1420,
            dnsIpv6Timeout,
            dnsRebindBlocked,
            captiveDetected,
            openPorts,
            detailsJson
          )
          .run();
      } catch (err) {
        console.error("[DB] Error recording diagnostics history:", err);
      }
    }

    // 3. Upsert latest diagnostics record for real-time dashboard display
    await this.db
      .prepare(`
        INSERT INTO station_network_diagnostics (
          station_id, ssid, timestamp, gateway_ip, gateway_vendor,
          web_exposed, login_url, https_redirect,
          mtu_1500_ok, mtu_1492_ok, mtu_1420_ok,
          dns_ipv4_ms, dns_ipv6_ms, dns_ipv6_timeout,
          dns_rebind_blocked, captive_portal_detected, open_ports, details_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(station_id, ssid) DO UPDATE SET
          timestamp = excluded.timestamp,
          gateway_ip = excluded.gateway_ip,
          gateway_vendor = excluded.gateway_vendor,
          web_exposed = excluded.web_exposed,
          login_url = excluded.login_url,
          https_redirect = excluded.https_redirect,
          mtu_1500_ok = excluded.mtu_1500_ok,
          mtu_1492_ok = excluded.mtu_1492_ok,
          mtu_1420_ok = excluded.mtu_1420_ok,
          dns_ipv4_ms = excluded.dns_ipv4_ms,
          dns_ipv6_ms = excluded.dns_ipv6_ms,
          dns_ipv6_timeout = excluded.dns_ipv6_timeout,
          dns_rebind_blocked = excluded.dns_rebind_blocked,
          captive_portal_detected = excluded.captive_portal_detected,
          open_ports = excluded.open_ports,
          details_json = excluded.details_json
      `)
      .bind(
        stationId,
        ssid,
        timestamp,
        gwIp,
        gwVendor,
        webExposed,
        loginUrl,
        httpsRedirect,
        mtu1500,
        mtu1492,
        mtu1420,
        diag.dns_ipv4_ms ?? null,
        diag.dns_ipv6_ms ?? null,
        dnsIpv6Timeout,
        dnsRebindBlocked,
        captiveDetected,
        openPorts,
        detailsJson
      )
      .run();
  }

  async getLatestDiagnostics(stationId: string): Promise<NetworkDiagnosticsRecord[]> {
    const result = await this.db
      .prepare("SELECT * FROM station_network_diagnostics WHERE station_id = ? ORDER BY timestamp DESC")
      .bind(stationId)
      .all<NetworkDiagnosticsRecord>();
    return result.results || [];
  }

  private expandChannelScanRow(
    stationId: string,
    timestamp: number,
    scanDurationMs: number | null,
    channelsJson: string
  ): ChannelUtilizationRecord[] {
    try {
      const arr = JSON.parse(channelsJson);
      if (!Array.isArray(arr)) return [];
      const records: ChannelUtilizationRecord[] = [];
      for (const item of arr) {
        const ch = item.c ?? item.channel;
        if (typeof ch !== "number") continue;
        const hist = item.h ?? item.rssi_hist;
        records.push({
          station_id: stationId,
          timestamp,
          channel: ch,
          mgmt_frames: item.m ?? item.mgmt_frames ?? 0,
          data_frames: item.d ?? item.data_frames ?? 0,
          ctrl_frames: item.r ?? item.ctrl_frames ?? 0,
          rssi_hist: typeof hist === "string" ? hist : JSON.stringify(Array.isArray(hist) ? hist : []),
          unique_transmitters: item.u ?? item.unique_transmitters ?? 0,
          airtime_pct: item.a ?? item.airtime_pct ?? 0,
          scan_duration_ms: scanDurationMs ?? null
        });
      }
      records.sort((a, b) => a.channel - b.channel);
      return records;
    } catch {
      return [];
    }
  }

  async saveChannelUtilization(
    stationId: string,
    timestamp: number,
    scanDurationMs: number | null,
    metrics: ChannelUtilizationPayload[]
  ): Promise<number> {
    if (!metrics || metrics.length === 0) return 0;

    // Pack all 13 channels into a single compact JSON row (13x fewer rows written & read!)
    const compact = metrics.map(m => ({
      c: m.channel,
      m: m.mgmt_frames || 0,
      d: m.data_frames || 0,
      r: m.ctrl_frames || 0,
      h: Array.isArray(m.rssi_hist) ? m.rssi_hist : [],
      u: m.unique_transmitters || 0,
      a: m.airtime_pct || 0
    }));

    await this.db
      .prepare(`
        INSERT INTO station_channel_scans (station_id, timestamp, scan_duration_ms, channels_json)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(station_id, timestamp) DO UPDATE SET
          scan_duration_ms = excluded.scan_duration_ms,
          channels_json = excluded.channels_json
      `)
      .bind(stationId, timestamp, scanDurationMs ?? null, JSON.stringify(compact))
      .run();

    return metrics.length;
  }

  async getRecentChannelUtilization(stationId: string, hours: number = 24): Promise<ChannelUtilizationRecord[]> {
    const sinceTime = Math.floor(Date.now() / 1000) - (hours * 3600);
    const result = await this.db
      .prepare(`
        SELECT timestamp, scan_duration_ms, channels_json
        FROM station_channel_scans
        WHERE station_id = ? AND timestamp >= ?
        ORDER BY timestamp ASC
      `)
      .bind(stationId, sinceTime)
      .all<{ timestamp: number; scan_duration_ms: number | null; channels_json: string }>();

    const expanded: ChannelUtilizationRecord[] = [];
    for (const row of (result.results || [])) {
      const items = this.expandChannelScanRow(stationId, row.timestamp, row.scan_duration_ms, row.channels_json);
      for (const item of items) expanded.push(item);
    }
    return expanded;
  }

  async getLatestChannelUtilization(stationId: string): Promise<ChannelUtilizationRecord[]> {
    const latest = await this.db
      .prepare(`
        SELECT timestamp, scan_duration_ms, channels_json
        FROM station_channel_scans
        WHERE station_id = ?
        ORDER BY timestamp DESC
        LIMIT 1
      `)
      .bind(stationId)
      .first<{ timestamp: number; scan_duration_ms: number | null; channels_json: string }>();

    if (!latest || !latest.channels_json) return [];
    return this.expandChannelScanRow(stationId, latest.timestamp, latest.scan_duration_ms, latest.channels_json);
  }

  async getLatestScanDuration(stationId: string): Promise<number | null> {
    const row = await this.db
      .prepare(`
        SELECT scan_duration_ms FROM station_latest_scan
        WHERE station_id = ?
      `)
      .bind(stationId)
      .first<{ scan_duration_ms: number | null }>();
    return row?.scan_duration_ms ?? null;
  }

  async saveBatteryHistory(
    records: { station_id: string; timestamp: number; battery_mv: number }[]
  ): Promise<number> {
    if (!records || records.length === 0) return 0;

    const statements: D1PreparedStatement[] = [];
    for (const r of records) {
      statements.push(
        this.db
          .prepare(`
            INSERT INTO station_battery_history (station_id, timestamp, battery_mv)
            VALUES (?, ?, ?)
            ON CONFLICT(station_id, timestamp) DO UPDATE SET
              battery_mv = excluded.battery_mv
          `)
          .bind(r.station_id, r.timestamp, r.battery_mv)
      );
    }

    const CHUNK_SIZE = 50;
    for (let i = 0; i < statements.length; i += CHUNK_SIZE) {
      await this.db.batch(statements.slice(i, i + CHUNK_SIZE));
    }
    return records.length;
  }

  async getBatteryHistory(
    stationId: string,
    sinceTimestamp: number
  ): Promise<{ timestamp: number; battery_mv: number }[]> {
    try {
      const result = await this.db
        .prepare(`
          SELECT timestamp, battery_mv FROM station_battery_history
          WHERE station_id = ? AND timestamp >= ?
          ORDER BY timestamp ASC
        `)
        .bind(stationId, sinceTimestamp)
        .all<{ timestamp: number; battery_mv: number }>();
      return result.results || [];
    } catch {
      return [];
    }
  }

  async saveBluetoothTelemetry(
    stationId: string,
    timestamp: number,
    bt: BluetoothPayload
  ): Promise<void> {
    const scanMode = bt.scan_mode === "active" ? "active" : "passive";
    const bleTotalPackets = bt.ble_total_packets ?? 0;
    const bleTotalMacs = bt.ble_total_macs ?? 0;
    const bleUniqueDevices = bt.ble_unique_devices ?? 0;
    const blePublicMacs = bt.ble_public_macs ?? 0;
    const bleRandomMacs = (bt.ble_random_macs !== undefined && bt.ble_random_macs > 0)
      ? bt.ble_random_macs
      : (bleUniqueDevices > blePublicMacs ? (bleUniqueDevices - blePublicMacs) : 0);
    const ble4Count = bt.ble_4_count ?? 0;
    const ble5Count = bt.ble_5_count ?? 0;
    const bleSensors = bt.ble_sensors ?? 0;
    const bleBeacons = bt.ble_categories?.beacons ?? 0;
    const bleSmartphones = bt.ble_categories?.smartphones ?? 0;
    const bleWearables = bt.ble_categories?.wearables ?? 0;
    const bleAudio = bt.ble_categories?.audio ?? 0;
    const bleOther = bt.ble_categories?.other ?? 0;
    const classicTotal = bt.classic_total ?? 0;
    const scanDurationMs = bt.scan_duration_ms ?? null;

    // Preserve device names / TX power / service UUID learned during hourly active BLE scans
    const incomingBle = (bt.ble_devices ?? []).map(d => ({ ...d }));
    try {
      const prevLatest = await this.getLatestBluetooth(stationId);
      if (prevLatest && prevLatest.devices_json) {
        const parsedPrev = JSON.parse(prevLatest.devices_json);
        const prevMap = new Map<string, any>();
        for (const pd of (parsedPrev.ble_devices || [])) {
          const pk = (pd.address || pd.fingerprint || "").trim().toUpperCase();
          if (pk) prevMap.set(pk, pd);
        }
        for (const d of incomingBle) {
          const dk = (d.address || d.fingerprint || "").trim().toUpperCase();
          const prev = dk ? prevMap.get(dk) : null;
          if (prev) {
            if (!d.name && prev.name) d.name = prev.name;
            if (d.tx_power === undefined && prev.tx_power !== undefined) d.tx_power = prev.tx_power;
            if (!d.svc && prev.svc) d.svc = prev.svc;
          }
        }
      }
    } catch {}

    const devicesJson = JSON.stringify({
      ble_devices: incomingBle,
      classic_devices: bt.classic_devices ?? []
    });

    const execBatch = async () => {
      await this.db.batch([
        this.db.prepare(`
          INSERT INTO station_bluetooth_summary (
            station_id, timestamp, ble_total_packets, ble_total_macs, ble_unique_devices,
            ble_random_macs, ble_public_macs, ble_beacons, ble_smartphones, ble_wearables,
            ble_audio, ble_other, classic_total, scan_duration_ms, devices_json,
            scan_mode, ble_4_count, ble_5_count, ble_sensors
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(station_id, timestamp) DO UPDATE SET
            ble_total_packets = excluded.ble_total_packets,
            ble_total_macs = excluded.ble_total_macs,
            ble_unique_devices = CASE WHEN excluded.ble_unique_devices > 0 THEN excluded.ble_unique_devices ELSE station_bluetooth_summary.ble_unique_devices END,
            ble_random_macs = CASE WHEN excluded.ble_random_macs > 0 THEN excluded.ble_random_macs ELSE station_bluetooth_summary.ble_random_macs END,
            ble_public_macs = CASE WHEN excluded.ble_public_macs > 0 THEN excluded.ble_public_macs ELSE station_bluetooth_summary.ble_public_macs END,
            ble_beacons = excluded.ble_beacons,
            ble_smartphones = excluded.ble_smartphones,
            ble_wearables = excluded.ble_wearables,
            ble_audio = excluded.ble_audio,
            ble_other = excluded.ble_other,
            classic_total = excluded.classic_total,
            scan_duration_ms = excluded.scan_duration_ms,
            scan_mode = excluded.scan_mode,
            ble_4_count = excluded.ble_4_count,
            ble_5_count = excluded.ble_5_count,
            ble_sensors = excluded.ble_sensors,
            devices_json = CASE
              WHEN excluded.devices_json != '{"ble_devices":[],"classic_devices":[]}' THEN excluded.devices_json
              ELSE COALESCE(station_bluetooth_summary.devices_json, excluded.devices_json)
            END
        `).bind(
          stationId, timestamp, bleTotalPackets, bleTotalMacs, bleUniqueDevices,
          bleRandomMacs, blePublicMacs, bleBeacons, bleSmartphones, bleWearables,
          bleAudio, bleOther, classicTotal, scanDurationMs, devicesJson,
          scanMode, ble4Count, ble5Count, bleSensors
        ),
        this.db.prepare(`
          INSERT INTO station_latest_bluetooth (
            station_id, timestamp, ble_total_packets, ble_total_macs, ble_unique_devices,
            ble_random_macs, ble_public_macs, ble_beacons, ble_smartphones, ble_wearables,
            ble_audio, ble_other, classic_total, scan_duration_ms, devices_json,
            scan_mode, ble_4_count, ble_5_count, ble_sensors
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(station_id) DO UPDATE SET
            timestamp = excluded.timestamp,
            ble_total_packets = excluded.ble_total_packets,
            ble_total_macs = excluded.ble_total_macs,
            ble_unique_devices = excluded.ble_unique_devices,
            ble_random_macs = excluded.ble_random_macs,
            ble_public_macs = excluded.ble_public_macs,
            ble_beacons = excluded.ble_beacons,
            ble_smartphones = excluded.ble_smartphones,
            ble_wearables = excluded.ble_wearables,
            ble_audio = excluded.ble_audio,
            ble_other = excluded.ble_other,
            classic_total = excluded.classic_total,
            scan_duration_ms = COALESCE(excluded.scan_duration_ms, station_latest_bluetooth.scan_duration_ms),
            scan_mode = excluded.scan_mode,
            ble_4_count = excluded.ble_4_count,
            ble_5_count = excluded.ble_5_count,
            ble_sensors = excluded.ble_sensors,
            devices_json = CASE
              WHEN excluded.devices_json != '{"ble_devices":[],"classic_devices":[]}' THEN excluded.devices_json
              ELSE COALESCE(station_latest_bluetooth.devices_json, excluded.devices_json)
            END
          WHERE excluded.timestamp >= station_latest_bluetooth.timestamp
        `).bind(
          stationId, timestamp, bleTotalPackets, bleTotalMacs, bleUniqueDevices,
          bleRandomMacs, blePublicMacs, bleBeacons, bleSmartphones, bleWearables,
          bleAudio, bleOther, classicTotal, scanDurationMs, devicesJson,
          scanMode, ble4Count, ble5Count, bleSensors
        )
      ]);
    };

    try {
      await execBatch();
    } catch (err: any) {
      const msg = String(err?.message || err || "").toLowerCase();
      if (msg.includes("no such column")) {
        await this.ensureC6Schema();
        await execBatch();
      } else {
        console.error("[Database] Error saving Bluetooth telemetry:", err);
      }
    }

    // Persist decoded environmental BLE sensor readings (Xiaomi MiBeacon, Qingping, PVVX/ATC, BTHome)
    const sensorDevs = incomingBle.filter(d =>
      typeof d.temp_c === "number" || typeof d.humidity === "number" || typeof d.battery === "number"
    );
    if (sensorDevs.length > 0) {
      await this.saveBleSensors(stationId, timestamp, sensorDevs);
    }
  }

  async saveBleSensors(
    stationId: string,
    timestamp: number,
    devices: Array<{ address: string; name?: string; vendor?: string; ble_ver?: string; temp_c?: number; humidity?: number; battery?: number; rssi: number }>
  ): Promise<void> {
    if (devices.length === 0) return;
    const stmts: D1PreparedStatement[] = [];
    for (const d of devices) {
      const mac = (d.address || "").trim().toUpperCase();
      if (!mac) continue;
      const nameVal = d.name && d.name.trim() ? d.name.trim() : null;
      const vendorVal = d.vendor || "Xiaomi/Qingping";
      const bleVer = d.ble_ver || "BLE 4.x";
      const tempC = typeof d.temp_c === "number" ? d.temp_c : null;
      const hum = typeof d.humidity === "number" ? d.humidity : null;
      const batt = typeof d.battery === "number" ? Math.round(d.battery) : null;
      const rssi = typeof d.rssi === "number" ? d.rssi : null;

      stmts.push(
        this.db.prepare(`
          INSERT INTO station_ble_sensor_readings (
            station_id, timestamp, mac, name, vendor, ble_ver, temp_c, humidity, battery, rssi
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(station_id, timestamp, mac) DO UPDATE SET
            name = COALESCE(NULLIF(excluded.name, ''), station_ble_sensor_readings.name),
            temp_c = COALESCE(excluded.temp_c, station_ble_sensor_readings.temp_c),
            humidity = COALESCE(excluded.humidity, station_ble_sensor_readings.humidity),
            battery = COALESCE(excluded.battery, station_ble_sensor_readings.battery),
            rssi = COALESCE(excluded.rssi, station_ble_sensor_readings.rssi)
        `).bind(stationId, timestamp, mac, nameVal, vendorVal, bleVer, tempC, hum, batt, rssi),
        this.db.prepare(`
          INSERT INTO station_latest_ble_sensors (
            station_id, mac, timestamp, name, vendor, ble_ver, temp_c, humidity, battery, rssi
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(station_id, mac) DO UPDATE SET
            timestamp = excluded.timestamp,
            name = COALESCE(NULLIF(excluded.name, ''), station_latest_ble_sensors.name),
            vendor = COALESCE(excluded.vendor, station_latest_ble_sensors.vendor),
            ble_ver = COALESCE(excluded.ble_ver, station_latest_ble_sensors.ble_ver),
            temp_c = COALESCE(excluded.temp_c, station_latest_ble_sensors.temp_c),
            humidity = COALESCE(excluded.humidity, station_latest_ble_sensors.humidity),
            battery = COALESCE(excluded.battery, station_latest_ble_sensors.battery),
            rssi = COALESCE(excluded.rssi, station_latest_ble_sensors.rssi)
          WHERE excluded.timestamp >= station_latest_ble_sensors.timestamp
        `).bind(stationId, mac, timestamp, nameVal, vendorVal, bleVer, tempC, hum, batt, rssi)
      );
    }
    if (stmts.length === 0) return;
    try {
      await this.db.batch(stmts);
    } catch (err: any) {
      if (String(err?.message || err || "").toLowerCase().includes("no such table")) {
        await this.ensureC6Schema();
        await this.db.batch(stmts);
      } else {
        console.error("[Database] Error saving BLE sensors:", err);
      }
    }
  }

  async getLatestBleSensors(stationId: string): Promise<BleSensorReadingRecord[]> {
    const queryWithApi = async () => {
      const res = await this.db.prepare(`
        SELECT s.*, n.custom_name AS custom_name, COALESCE(n.api_enabled, 0) AS api_enabled
        FROM station_latest_ble_sensors s
        LEFT JOIN station_ble_sensor_names n
          ON n.station_id = s.station_id AND UPPER(n.mac) = UPPER(s.mac)
        WHERE s.station_id = ?
        ORDER BY s.timestamp DESC
      `).bind(stationId).all<BleSensorReadingRecord>();
      return (res.results || []).map(r => ({
        ...r,
        name: (r.custom_name && r.custom_name.trim()) ? r.custom_name.trim() : r.name,
        custom_name: (r.custom_name && r.custom_name.trim()) ? r.custom_name.trim() : null,
        api_enabled: Boolean(r.api_enabled)
      }));
    };
    try {
      return await queryWithApi();
    } catch (err: any) {
      const msg = String(err?.message || err || "").toLowerCase();
      if (msg.includes("no such column") && msg.includes("api_enabled")) {
        try {
          await this.ensureSensorApiColumn();
          return await queryWithApi();
        } catch {}
      }
      try {
        const res = await this.db.prepare(`
          SELECT s.*, n.custom_name AS custom_name
          FROM station_latest_ble_sensors s
          LEFT JOIN station_ble_sensor_names n
            ON n.station_id = s.station_id AND UPPER(n.mac) = UPPER(s.mac)
          WHERE s.station_id = ?
          ORDER BY s.timestamp DESC
        `).bind(stationId).all<BleSensorReadingRecord>();
        return (res.results || []).map(r => ({
          ...r,
          name: (r.custom_name && r.custom_name.trim()) ? r.custom_name.trim() : r.name,
          custom_name: (r.custom_name && r.custom_name.trim()) ? r.custom_name.trim() : null,
          api_enabled: false
        }));
      } catch {
        return [];
      }
    }
  }

  async setBleSensorName(stationId: string, mac: string, customName: string): Promise<void> {
    const normMac = mac.trim().toUpperCase();
    const trimmed = customName.trim().slice(0, 64);
    const now = Math.floor(Date.now() / 1000);
    const run = async () => {
      if (!trimmed) {
        // Preserve row if api_enabled = 1 so clearing a custom name does not disable the shared API
        await this.db
          .prepare("UPDATE station_ble_sensor_names SET custom_name = '', updated_at = ? WHERE station_id = ? AND UPPER(mac) = ?")
          .bind(now, stationId, normMac)
          .run();
        await this.db
          .prepare("DELETE FROM station_ble_sensor_names WHERE station_id = ? AND UPPER(mac) = ? AND COALESCE(api_enabled, 0) = 0")
          .bind(stationId, normMac)
          .run();
      } else {
        await this.db
          .prepare(`
            INSERT INTO station_ble_sensor_names (station_id, mac, custom_name, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(station_id, mac) DO UPDATE SET
              custom_name = excluded.custom_name,
              updated_at = excluded.updated_at
          `)
          .bind(stationId, normMac, trimmed, now)
          .run();
      }
    };
    try {
      await run();
    } catch (err: any) {
      const msg = String(err?.message || err || "").toLowerCase();
      if (msg.includes("no such table") || msg.includes("no such column")) {
        await this.ensureSensorApiColumn();
        await run();
      } else {
        throw err;
      }
    }
  }

  async setBleSensorApiEnabled(stationId: string, mac: string, enabled: boolean): Promise<void> {
    const normMac = mac.trim().toUpperCase();
    const flag = enabled ? 1 : 0;
    const now = Math.floor(Date.now() / 1000);
    const run = async () => {
      await this.db
        .prepare(`
          INSERT INTO station_ble_sensor_names (station_id, mac, custom_name, updated_at, api_enabled)
          VALUES (?, ?, '', ?, ?)
          ON CONFLICT(station_id, mac) DO UPDATE SET
            api_enabled = excluded.api_enabled,
            updated_at = excluded.updated_at
        `)
        .bind(stationId, normMac, now, flag)
        .run();
    };
    try {
      await run();
    } catch (err: any) {
      const msg = String(err?.message || err || "").toLowerCase();
      if (msg.includes("no such table") || msg.includes("no such column")) {
        await this.ensureSensorApiColumn();
        await run();
      } else {
        throw err;
      }
    }
  }

  async getBleSensorHistory(stationId: string, hours: number = 24): Promise<BleSensorReadingRecord[]> {
    const cutoff = Math.floor(Date.now() / 1000) - (hours * 3600);
    try {
      const res = await this.db.prepare(`
        SELECT station_id, timestamp, mac, name, vendor, ble_ver, temp_c, humidity, battery, rssi
        FROM station_ble_sensor_readings
        WHERE station_id = ? AND timestamp >= ?
        ORDER BY timestamp ASC
      `).bind(stationId, cutoff).all<BleSensorReadingRecord>();
      return res.results || [];
    } catch {
      return [];
    }
  }

  parseDiscovered154NodesJson(stationId: string, raw?: string | null): Discovered154NodeRecord[] {
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const list: Discovered154NodeRecord[] = [];
      for (const n of parsed) {
        if (!n?.node_key) continue;
        list.push({
          station_id: n.station_id || stationId,
          node_key: String(n.node_key).toUpperCase(),
          proto: String(n.proto || ""),
          channel: Number(n.channel) || 0,
          pan_id: n.pan_id ?? null,
          src: n.src ?? null,
          dst: n.dst ?? null,
          frame_type: n.frame_type ?? null,
          rssi: typeof n.rssi === "number" ? n.rssi : null,
          lqi: typeof n.lqi === "number" ? n.lqi : null,
          total_packets: Number(n.total_packets) || 0,
          last_seen: Number(n.last_seen) || 0
        });
      }
      list.sort((a, b) => b.last_seen - a.last_seen);
      return list;
    } catch {
      return [];
    }
  }

  async save802154Telemetry(
    stationId: string,
    timestamp: number,
    z154?: I154Payload,
    matterMdns?: MatterMdnsPayload[]
  ): Promise<void> {
    if (!z154 && (!matterMdns || matterMdns.length === 0)) return;
    const channelsJson = JSON.stringify(Array.isArray(z154?.channels) ? z154!.channels : []);
    const nodesJson = JSON.stringify(Array.isArray(z154?.nodes) ? z154!.nodes : []);
    const mdnsJson = Array.isArray(matterMdns) && matterMdns.length > 0 ? JSON.stringify(matterMdns) : null;
    const zigbeeCount = z154?.zigbee_count ?? 0;
    const threadCount = z154?.thread_count ?? 0;
    const totalPackets = z154?.total_packets ?? 0;
    const scanDurationMs = z154?.scan_duration_ms ?? null;

    // Merge discovered 802.15.4 nodes into station_latest_802154.discovered_nodes_json (0 extra row writes!)
    let discoveredNodesJson: string | null = null;
    if (z154 && Array.isArray(z154.nodes) && z154.nodes.length > 0) {
      let existingNodes: Discovered154NodeRecord[] = [];
      try {
        const prevRow = await this.db
          .prepare("SELECT discovered_nodes_json FROM station_latest_802154 WHERE station_id = ? LIMIT 1")
          .bind(stationId)
          .first<{ discovered_nodes_json?: string | null }>();
        existingNodes = this.parseDiscovered154NodesJson(stationId, prevRow?.discovered_nodes_json);
      } catch (err: any) {
        const msg = String(err?.message || err || "").toLowerCase();
        if (msg.includes("no such table") || msg.includes("no such column")) {
          await this.ensureC6Schema();
        }
      }

      const cutoff30d = timestamp - (30 * 86400);
      const nodeMap = new Map<string, Discovered154NodeRecord>();
      for (const n of existingNodes) {
        if (n.last_seen >= cutoff30d && n.node_key) {
          nodeMap.set(n.node_key, n);
        }
      }
      for (const nd of z154.nodes) {
        const nodeKey = `${nd.proto}|${nd.ch}|${nd.pan}|${nd.src}`.toUpperCase();
        const prev = nodeMap.get(nodeKey);
        const rssi = (prev?.rssi != null && typeof nd.rssi === "number")
          ? Math.max(prev.rssi, nd.rssi)
          : (typeof nd.rssi === "number" ? nd.rssi : (prev?.rssi ?? null));
        nodeMap.set(nodeKey, {
          station_id: stationId,
          node_key: nodeKey,
          proto: nd.proto,
          channel: nd.ch,
          pan_id: nd.pan || prev?.pan_id || null,
          src: nd.src || prev?.src || null,
          dst: nd.dst || null,
          frame_type: nd.type || null,
          rssi,
          lqi: nd.lqi ?? null,
          total_packets: (prev && timestamp <= prev.last_seen)
            ? prev.total_packets
            : ((prev?.total_packets ?? 0) + (nd.pkts || 1)),
          last_seen: Math.max(timestamp, prev?.last_seen ?? 0)
        });
      }
      const mergedNodes = Array.from(nodeMap.values())
        .sort((a, b) => b.last_seen - a.last_seen)
        .slice(0, 100);
      discoveredNodesJson = JSON.stringify(mergedNodes);
    }

    const buildStmts = () => {
      const stmts: D1PreparedStatement[] = [];
      if (z154) {
        stmts.push(
          this.db.prepare(`
            INSERT INTO station_802154_scans (
              station_id, timestamp, scan_duration_ms, zigbee_count, thread_count, total_packets, channels_json, nodes_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(station_id, timestamp) DO UPDATE SET
              scan_duration_ms = excluded.scan_duration_ms,
              zigbee_count = excluded.zigbee_count,
              thread_count = excluded.thread_count,
              total_packets = excluded.total_packets,
              channels_json = excluded.channels_json,
              nodes_json = excluded.nodes_json
          `).bind(stationId, timestamp, scanDurationMs, zigbeeCount, threadCount, totalPackets, channelsJson, nodesJson)
        );
      }

      stmts.push(
        this.db.prepare(`
          INSERT INTO station_latest_802154 (
            station_id, timestamp, scan_duration_ms, zigbee_count, thread_count, total_packets,
            channels_json, nodes_json, matter_mdns_json, discovered_nodes_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(station_id) DO UPDATE SET
            timestamp = excluded.timestamp,
            scan_duration_ms = COALESCE(excluded.scan_duration_ms, station_latest_802154.scan_duration_ms),
            zigbee_count = CASE WHEN ? THEN excluded.zigbee_count ELSE station_latest_802154.zigbee_count END,
            thread_count = CASE WHEN ? THEN excluded.thread_count ELSE station_latest_802154.thread_count END,
            total_packets = CASE WHEN ? THEN excluded.total_packets ELSE station_latest_802154.total_packets END,
            channels_json = CASE WHEN ? THEN excluded.channels_json ELSE station_latest_802154.channels_json END,
            nodes_json = CASE WHEN ? THEN excluded.nodes_json ELSE station_latest_802154.nodes_json END,
            matter_mdns_json = COALESCE(excluded.matter_mdns_json, station_latest_802154.matter_mdns_json),
            discovered_nodes_json = COALESCE(excluded.discovered_nodes_json, station_latest_802154.discovered_nodes_json)
          WHERE excluded.timestamp >= station_latest_802154.timestamp
        `).bind(
          stationId, timestamp, scanDurationMs, zigbeeCount, threadCount, totalPackets,
          channelsJson, nodesJson, mdnsJson, discoveredNodesJson,
          z154 ? 1 : 0, z154 ? 1 : 0, z154 ? 1 : 0, z154 ? 1 : 0, z154 ? 1 : 0
        )
      );
      return stmts;
    };

    try {
      await this.db.batch(buildStmts());
    } catch (err: any) {
      const msg = String(err?.message || err || "").toLowerCase();
      if (msg.includes("no such table") || msg.includes("no such column")) {
        await this.ensureC6Schema();
        await this.db.batch(buildStmts());
      } else {
        console.error("[Database] Error saving 802.15.4 telemetry:", err);
      }
    }
  }

  async getLatest802154(stationId: string): Promise<I154LatestRecord | null> {
    try {
      const res = await this.db.prepare(`
        SELECT * FROM station_latest_802154 WHERE station_id = ? LIMIT 1
      `).bind(stationId).first<I154LatestRecord>();
      return res ?? null;
    } catch {
      return null;
    }
  }

  async getRecent802154Scans(stationId: string, hours: number = 24): Promise<I154LatestRecord[]> {
    const cutoff = Math.floor(Date.now() / 1000) - (hours * 3600);
    try {
      const res = await this.db.prepare(`
        SELECT station_id, timestamp, scan_duration_ms, zigbee_count, thread_count, total_packets, channels_json
        FROM station_802154_scans
        WHERE station_id = ? AND timestamp >= ?
        ORDER BY timestamp ASC
      `).bind(stationId, cutoff).all<I154LatestRecord>();
      return res.results || [];
    } catch {
      return [];
    }
  }

  async getDiscovered154Nodes(stationId: string): Promise<Discovered154NodeRecord[]> {
    try {
      const row = await this.db
        .prepare("SELECT discovered_nodes_json FROM station_latest_802154 WHERE station_id = ? LIMIT 1")
        .bind(stationId)
        .first<{ discovered_nodes_json?: string | null }>();
      return this.parseDiscovered154NodesJson(stationId, row?.discovered_nodes_json);
    } catch {
      return [];
    }
  }

  async getLatestBluetooth(stationId: string): Promise<BluetoothRecord | null> {
    try {
      const res = await this.db.prepare(`
        SELECT * FROM station_latest_bluetooth
        WHERE station_id = ?
        LIMIT 1
      `).bind(stationId).first<BluetoothRecord>();
      return res;
    } catch {
      return null;
    }
  }

  async getRecentBluetooth(stationId: string, hours: number = 24): Promise<BluetoothRecord[]> {
    const cutoff = Math.floor(Date.now() / 1000) - (hours * 3600);
    try {
      const res = await this.db.prepare(`
        SELECT station_id, timestamp, ble_total_packets, ble_total_macs, ble_unique_devices,
               ble_random_macs, ble_public_macs, ble_beacons, ble_smartphones, ble_wearables,
               ble_audio, ble_other, classic_total, scan_duration_ms,
               scan_mode, ble_4_count, ble_5_count, ble_sensors
        FROM station_bluetooth_summary
        WHERE station_id = ? AND timestamp >= ?
        ORDER BY timestamp ASC
      `).bind(stationId, cutoff).all<BluetoothRecord>();
      return res.results || [];
    } catch {
      return [];
    }
  }

  async getInactiveBluetoothDevices(stationId: string, hours: number = 24): Promise<InactiveBluetoothRecord[]> {
    return this.getRecentBluetoothDevices(stationId, hours);
  }

  async getRecentBluetoothDevices(stationId: string, hours: number = 24): Promise<InactiveBluetoothRecord[]> {
    const latestBt = await this.getLatestBluetooth(stationId);
    const activeKeys = new Set<string>();
    const seenMap = new Map<string, InactiveBluetoothRecord>();
    const nowSec = Math.floor(Date.now() / 1000);
    let latestTime = nowSec;

    if (latestBt) {
      if (latestBt.timestamp) latestTime = latestBt.timestamp;
      if (latestBt.devices_json) {
        try {
          const parsed = JSON.parse(latestBt.devices_json);
          for (const d of (parsed.ble_devices || [])) {
            const k = (d.address || d.fingerprint || '').trim().toUpperCase();
            if (k) {
              activeKeys.add(k);
              seenMap.set(k, {
                type: 'ble',
                address: d.address,
                addr_type: d.addr_type,
                name: d.name,
                vendor: d.vendor,
                category: d.category,
                rssi: typeof d.rssi === 'number' ? d.rssi : null,
                fingerprint: d.fingerprint,
                last_seen: latestTime,
                is_active: true
              });
            }
          }
          for (const cd of (parsed.classic_devices || [])) {
            const k = (cd.address || '').trim().toUpperCase();
            if (k) {
              activeKeys.add(k);
              seenMap.set(k, {
                type: 'classic',
                address: cd.address,
                name: cd.name,
                dev_class: cd.dev_class,
                cod: cd.cod,
                rssi: typeof cd.rssi === 'number' ? cd.rssi : null,
                last_seen: latestTime,
                is_active: true
              });
            }
          }
        } catch {}
      }
    }

    const since = nowSec - (hours * 3600);
    try {
      const res = await this.db.prepare(`
        SELECT timestamp, devices_json
        FROM station_bluetooth_summary
        WHERE station_id = ? AND timestamp >= ? AND devices_json IS NOT NULL
        ORDER BY timestamp DESC
      `).bind(stationId, since).all<{ timestamp: number; devices_json: string }>();

      for (const row of (res.results || [])) {
        if (!row.devices_json) continue;
        try {
          const parsed = JSON.parse(row.devices_json);
          // BLE devices
          for (const d of (parsed.ble_devices || [])) {
            const key = (d.address || d.fingerprint || '').trim().toUpperCase();
            if (!key) continue;
            if (!seenMap.has(key)) {
              seenMap.set(key, {
                type: 'ble',
                address: d.address,
                addr_type: d.addr_type,
                name: d.name,
                vendor: d.vendor,
                category: d.category,
                rssi: typeof d.rssi === 'number' ? d.rssi : null,
                fingerprint: d.fingerprint,
                last_seen: row.timestamp,
                is_active: activeKeys.has(key)
              });
            } else {
              const existing = seenMap.get(key)!;
              if (typeof d.rssi === 'number' && (existing.rssi == null || d.rssi > existing.rssi)) {
                existing.rssi = d.rssi;
              }
            }
          }
          // Classic devices
          for (const cd of (parsed.classic_devices || [])) {
            const key = (cd.address || '').trim().toUpperCase();
            if (!key) continue;
            if (!seenMap.has(key)) {
              seenMap.set(key, {
                type: 'classic',
                address: cd.address,
                name: cd.name,
                dev_class: cd.dev_class,
                cod: cd.cod,
                rssi: typeof cd.rssi === 'number' ? cd.rssi : null,
                last_seen: row.timestamp,
                is_active: activeKeys.has(key)
              });
            } else {
              const existing = seenMap.get(key)!;
              if (typeof cd.rssi === 'number' && (existing.rssi == null || cd.rssi > existing.rssi)) {
                existing.rssi = cd.rssi;
              }
            }
          }
        } catch {}
      }

      const list = Array.from(seenMap.values());
      list.sort((a, b) => b.last_seen - a.last_seen);
      return list;
    } catch (e) {
      console.error("[Database] Error getting recent bluetooth devices:", e);
      return Array.from(seenMap.values());
    }
  }

  async getRecentBluetoothBundle(
    stationId: string,
    hours: number = 24,
    latestBtInput?: BluetoothRecord | null
  ): Promise<{ history: BluetoothRecord[]; recentDevices: InactiveBluetoothRecord[] }> {
    const latestBt = latestBtInput !== undefined ? latestBtInput : await this.getLatestBluetooth(stationId);
    const activeKeys = new Set<string>();
    const seenMap = new Map<string, InactiveBluetoothRecord>();
    const nowSec = Math.floor(Date.now() / 1000);
    let latestTime = nowSec;

    if (latestBt) {
      if (latestBt.timestamp) latestTime = latestBt.timestamp;
      if (latestBt.devices_json) {
        try {
          const parsed = JSON.parse(latestBt.devices_json);
          for (const d of (parsed.ble_devices || [])) {
            const k = (d.address || d.fingerprint || '').trim().toUpperCase();
            if (k) {
              activeKeys.add(k);
              seenMap.set(k, {
                type: 'ble',
                address: d.address,
                addr_type: d.addr_type,
                name: d.name,
                vendor: d.vendor,
                category: d.category,
                rssi: typeof d.rssi === 'number' ? d.rssi : null,
                fingerprint: d.fingerprint,
                last_seen: latestTime,
                is_active: true
              });
            }
          }
          for (const cd of (parsed.classic_devices || [])) {
            const k = (cd.address || '').trim().toUpperCase();
            if (k) {
              activeKeys.add(k);
              seenMap.set(k, {
                type: 'classic',
                address: cd.address,
                name: cd.name,
                dev_class: cd.dev_class,
                cod: cd.cod,
                rssi: typeof cd.rssi === 'number' ? cd.rssi : null,
                last_seen: latestTime,
                is_active: true
              });
            }
          }
        } catch {}
      }
    }

    const cutoff = nowSec - (hours * 3600);
    const history: BluetoothRecord[] = [];
    try {
      const res = await this.db.prepare(`
        SELECT station_id, timestamp, ble_total_packets, ble_total_macs, ble_unique_devices,
               ble_random_macs, ble_public_macs, ble_beacons, ble_smartphones, ble_wearables,
               ble_audio, ble_other, classic_total, scan_duration_ms, devices_json,
               scan_mode, ble_4_count, ble_5_count, ble_sensors
        FROM station_bluetooth_summary
        WHERE station_id = ? AND timestamp >= ?
        ORDER BY timestamp DESC
      `).bind(stationId, cutoff).all<BluetoothRecord>();

      const rows = res.results || [];
      for (const row of rows) {
        if (row.devices_json) {
          try {
            const parsed = JSON.parse(row.devices_json);
            for (const d of (parsed.ble_devices || [])) {
              const key = (d.address || d.fingerprint || '').trim().toUpperCase();
              if (!key) continue;
              if (!seenMap.has(key)) {
                seenMap.set(key, {
                  type: 'ble',
                  address: d.address,
                  addr_type: d.addr_type,
                  name: d.name,
                  vendor: d.vendor,
                  category: d.category,
                  rssi: typeof d.rssi === 'number' ? d.rssi : null,
                  fingerprint: d.fingerprint,
                  last_seen: row.timestamp,
                  is_active: activeKeys.has(key)
                });
              } else {
                const existing = seenMap.get(key)!;
                if (typeof d.rssi === 'number' && (existing.rssi == null || d.rssi > existing.rssi)) {
                  existing.rssi = d.rssi;
                }
              }
            }
            for (const cd of (parsed.classic_devices || [])) {
              const key = (cd.address || '').trim().toUpperCase();
              if (!key) continue;
              if (!seenMap.has(key)) {
                seenMap.set(key, {
                  type: 'classic',
                  address: cd.address,
                  name: cd.name,
                  dev_class: cd.dev_class,
                  cod: cd.cod,
                  rssi: typeof cd.rssi === 'number' ? cd.rssi : null,
                  last_seen: row.timestamp,
                  is_active: activeKeys.has(key)
                });
              } else {
                const existing = seenMap.get(key)!;
                if (typeof cd.rssi === 'number' && (existing.rssi == null || cd.rssi > existing.rssi)) {
                  existing.rssi = cd.rssi;
                }
              }
            }
          } catch {}
        }
        // Strip heavy devices_json from the history array
        const { devices_json: _omit, ...summaryRow } = row;
        history.push(summaryRow);
      }

      history.reverse(); // Chronological ASC
      const list = Array.from(seenMap.values());
      list.sort((a, b) => b.last_seen - a.last_seen);
      return { history, recentDevices: list };
    } catch (e) {
      console.error("[Database] Error getting recent bluetooth bundle:", e);
      return { history: [], recentDevices: Array.from(seenMap.values()) };
    }
  }

  async getDaily30MinSummaries(stationId: string, days: number = 7): Promise<any[]> {
    const cutoffTs = Math.floor(Date.now() / 1000) - (days * 86400);
    try {
      const res = await this.db.prepare(`
        SELECT * FROM daily_30min_summaries
        WHERE station_id = ? AND start_timestamp >= ?
        ORDER BY start_timestamp ASC
      `).bind(stationId, cutoffTs).all();
      return res.results || [];
    } catch {
      return [];
    }
  }

  async upsertDaily30MinSummary(
    stationId: string,
    timestamp: number,
    channelAirtimeJson: string | null,
    bleMaxUnique: number,
    classicMax: number,
    batteryMv: number | null,
    z154MaxPkts: number = 0
  ): Promise<void> {
    const d = new Date(timestamp * 1000);
    const dateStr = d.toISOString().split("T")[0]; // YYYY-MM-DD
    const secInDay = (d.getUTCHours() * 3600) + (d.getUTCMinutes() * 60) + d.getUTCSeconds();
    const intervalIndex = Math.min(47, Math.max(0, Math.floor(secInDay / 1800)));
    const startTs = Math.floor(timestamp / 1800) * 1800;

    const runUpsert = async () => {
      await this.db.prepare(`
        INSERT INTO daily_30min_summaries (
          station_id, date, interval_index, start_timestamp, channel_max_airtime, ble_max_unique, classic_max, battery_mv, z154_max_pkts
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(station_id, start_timestamp) DO UPDATE SET
          date = excluded.date,
          interval_index = excluded.interval_index,
          channel_max_airtime = COALESCE(excluded.channel_max_airtime, daily_30min_summaries.channel_max_airtime),
          ble_max_unique = MAX(daily_30min_summaries.ble_max_unique, excluded.ble_max_unique),
          classic_max = MAX(daily_30min_summaries.classic_max, excluded.classic_max),
          battery_mv = COALESCE(excluded.battery_mv, daily_30min_summaries.battery_mv),
          z154_max_pkts = MAX(COALESCE(daily_30min_summaries.z154_max_pkts, 0), excluded.z154_max_pkts)
      `).bind(
        stationId,
        dateStr,
        intervalIndex,
        startTs,
        channelAirtimeJson || "[]",
        bleMaxUnique,
        classicMax,
        batteryMv ?? null,
        z154MaxPkts
      ).run();
    };

    try {
      await runUpsert();
    } catch (e: any) {
      if (String(e?.message || e || "").toLowerCase().includes("no such column")) {
        await this.ensureC6Schema();
        await runUpsert();
      } else {
        console.error("[DB upsertDaily30MinSummary error]:", e);
      }
    }
  }

  async getAllDiscoveredAps(stationId: string): Promise<InactiveSurveyRecord[]> {
    try {
      const row = await this.db
        .prepare("SELECT discovered_aps_json FROM station_latest_scan WHERE station_id = ?")
        .bind(stationId)
        .first<{ discovered_aps_json?: string | null }>();
      return this.parseDiscoveredApsJson(row?.discovered_aps_json);
    } catch {
      return [];
    }
  }

  // ==========================================
  // Fleet Admin & Settings Methods
  // ==========================================

  async getTableStats(): Promise<Array<{ table: string; count: number; bytes_estimate: number; description: string }>> {
    const tableMeta = [
      { table: "measurements", avgBytes: 250, desc: "Raw Wi-Fi station connectivity & latency tests" },
      { table: "station_latest_scan", avgBytes: 18000, desc: "Latest Wi-Fi spectrum scan & discovered AP catalog (1 row/station)" },
      { table: "station_bluetooth_summary", avgBytes: 200, desc: "BLE & Classic Bluetooth scans & category KPIs" },
      { table: "daily_30min_summaries", avgBytes: 180, desc: "30-min aggregated channel congestion & RF summaries" },
      { table: "daily_summaries", avgBytes: 420, desc: "24-hour UTC daily rollups" },
      { table: "station_battery_history", avgBytes: 48, desc: "ADC battery voltage & power mode history" },
      { table: "station_network_diagnostics_history", avgBytes: 650, desc: "Firewall & network configuration changes" },
      { table: "station_overview_cache", avgBytes: 2100, desc: "Level 2 fast snapshot cache for UI dashboards" },
      { table: "station_channel_scans", avgBytes: 950, desc: "Compact 13-channel airtime utilization scans (1 row/scan)" },
      { table: "station_network_diagnostics", avgBytes: 400, desc: "Latest network diagnostics snapshot" },
      { table: "station_latest_measurements", avgBytes: 250, desc: "Latest measurement snapshot per network" },
      { table: "station_latest_bluetooth", avgBytes: 300, desc: "Latest Bluetooth scan snapshot per station" },
      { table: "stations", avgBytes: 350, desc: "Fleet registered edge devices & tokens" },
      { table: "station_ble_sensor_readings", avgBytes: 110, desc: "BLE environmental sensor time-series (temp, humidity, battery)" },
      { table: "station_latest_ble_sensors", avgBytes: 110, desc: "Latest BLE environmental sensor snapshots" },
      { table: "station_ble_sensor_names", avgBytes: 85, desc: "Custom friendly labels for BLE environmental sensors" },
      { table: "station_802154_scans", avgBytes: 280, desc: "IEEE 802.15.4 (Zigbee / Thread / Matter) channel scans" },
      { table: "station_latest_802154", avgBytes: 2500, desc: "Latest IEEE 802.15.4, discovered nodes & Matter/Thread snapshot" },
      { table: "daily_sensor_summaries", avgBytes: 150, desc: "Long-term daily BLE environmental sensor rollups" },
      { table: "alert_config", avgBytes: 220, desc: "Webhook alerting configuration" },
      { table: "alert_state", avgBytes: 180, desc: "Alert deduplication & recovery state" },
      { table: "d1_usage_daily", avgBytes: 120, desc: "Daily Cloudflare D1 read/write utilization history" },
    ];

    try {
      const statements = tableMeta.map(t => 
        this.db.prepare(`SELECT count(*) as cnt FROM ${t.table}`)
      );

      const results = await this.db.batch(statements);
      return tableMeta.map((t, idx) => {
        const count = (results[idx]?.results?.[0] as any)?.cnt ?? 0;
        return {
          table: t.table,
          count: count,
          bytes_estimate: count * t.avgBytes,
          description: t.desc
        };
      });
    } catch (err) {
      console.error("[Database] Batch getTableStats failed, trying individually:", err);
      const stats = [];
      for (const t of tableMeta) {
        try {
          const r = await this.db.prepare(`SELECT count(*) as cnt FROM ${t.table}`).first<{ cnt: number }>();
          const count = r?.cnt ?? 0;
          stats.push({ table: t.table, count, bytes_estimate: count * t.avgBytes, description: t.desc });
        } catch {
          stats.push({ table: t.table, count: 0, bytes_estimate: 0, description: t.desc });
        }
      }
      return stats;
    }
  }

  async getStationStats(): Promise<Array<StationPublicRecord & { min_timestamp: number | null; max_timestamp: number | null; measurement_count: number }>> {
    // Explicitly omit device_token, config_enc, and pending_config_enc so secrets never leave the Worker
    const selectStations = async () => await this.db
      .prepare(`
        SELECT station_id, description, created_at, last_seen, firmware_version, target_version,
               board_type, battery_mv, is_canary, is_hidden, ota_url, config_version, config_synced_at,
               reset_reason, boot_count, free_heap, max_alloc_heap, spool_pending, country_code
        FROM stations
        ORDER BY last_seen DESC
      `)
      .all<StationPublicRecord>();

    let stations;
    try {
      stations = await selectStations();
    } catch (e: any) {
      if (String(e?.message || e || "").toLowerCase().includes("no such column")) {
        await this.ensureV140Schema();
        stations = await selectStations();
      } else {
        throw e;
      }
    }

    const timeframeQuery = await this.db
      .prepare(`
        SELECT
          station_id,
          MIN(timestamp) as min_ts,
          MAX(timestamp) as max_ts,
          COUNT(*) as measurement_count
        FROM measurements
        GROUP BY station_id
      `)
      .all<{ station_id: string; min_ts: number; max_ts: number; measurement_count: number }>();

    const registeredMap = new Map((stations.results || []).map(r => [r.station_id, r]));
    const timeframes = new Map((timeframeQuery.results || []).map(r => [r.station_id, r]));

    const result: Array<StationPublicRecord & { min_timestamp: number | null; max_timestamp: number | null; measurement_count: number }> = (stations.results || []).map(st => {
      const tf = timeframes.get(st.station_id);
      return {
        ...st,
        min_timestamp: tf?.min_ts ?? null,
        max_timestamp: tf?.max_ts ?? null,
        measurement_count: tf?.measurement_count ?? 0
      };
    });

    for (const [stId, tf] of timeframes) {
      if (!registeredMap.has(stId)) {
        result.push({
          station_id: stId,
          description: "(Decommissioned Data)",
          created_at: tf.min_ts,
          last_seen: tf.max_ts,
          firmware_version: "--",
          target_version: null,
          board_type: "Unknown",
          battery_mv: null,
          is_canary: 0,
          ota_url: null,
          min_timestamp: tf.min_ts,
          max_timestamp: tf.max_ts,
          measurement_count: tf.measurement_count
        });
      }
    }

    return result;
  }

  async getYearlyActivity(year: number, stationId?: string | null): Promise<Array<{ day: string; count: number }>> {
    const startTs = Math.floor(Date.UTC(year, 0, 1) / 1000);
    const endTs = Math.floor(Date.UTC(year + 1, 0, 1) / 1000);

    // Always query by station_id to scan PRIMARY KEY (station_id, timestamp, ssid) directly
    if (stationId && stationId.trim() !== "" && stationId !== "all") {
      const results = await this.db
        .prepare(`
          SELECT
            strftime('%Y-%m-%d', datetime(timestamp, 'unixepoch')) as day,
            count(*) as count
          FROM measurements
          WHERE station_id = ? AND timestamp >= ? AND timestamp < ?
          GROUP BY day
          ORDER BY day ASC
        `)
        .bind(stationId, startTs, endTs)
        .all<{ day: string; count: number }>();
      return results.results || [];
    }

    const stRes = await this.db.prepare("SELECT station_id FROM stations").all<{ station_id: string }>();
    const stationIds = (stRes.results || []).map(r => r.station_id);
    if (stationIds.length === 0) return [];

    const stmts = stationIds.map(sid =>
      this.db
        .prepare(`
          SELECT
            strftime('%Y-%m-%d', datetime(timestamp, 'unixepoch')) as day,
            count(*) as count
          FROM measurements
          WHERE station_id = ? AND timestamp >= ? AND timestamp < ?
          GROUP BY day
        `)
        .bind(sid, startTs, endTs)
    );

    const batchResults = await this.db.batch<{ day: string; count: number }>(stmts);
    const dayCounts = new Map<string, number>();
    for (const res of batchResults) {
      for (const row of (res.results || [])) {
        dayCounts.set(row.day, (dayCounts.get(row.day) || 0) + (Number(row.count) || 0));
      }
    }

    return Array.from(dayCounts.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([day, count]) => ({ day, count }));
  }

  async updateStationSettings(
    stationId: string,
    description: string,
    isCanary: number,
    targetVersion: string | null
  ): Promise<void> {
    await this.db
      .prepare(`
        UPDATE stations SET
          description = ?,
          is_canary = ?,
          target_version = ?
        WHERE station_id = ?
      `)
      .bind(description, isCanary, targetVersion || null, stationId)
      .run();
    await this.invalidateOverviewCache(stationId);
  }

  async queuePendingStationConfig(
    stationId: string,
    configEncJson: string,
    nextVersion: number
  ): Promise<void> {
    await this.db
      .prepare(`
        UPDATE stations SET
          config_enc = ?,
          pending_config_enc = ?,
          config_version = ?
        WHERE station_id = ?
      `)
      .bind(configEncJson, configEncJson, nextVersion, stationId)
      .run();
  }

  async saveReportedStationConfig(
    stationId: string,
    configEncJson: string,
    clearPendingIfVersion?: number
  ): Promise<void> {
    const now = Math.floor(Date.now() / 1000);
    if (clearPendingIfVersion !== undefined) {
      await this.db
        .prepare(`
          UPDATE stations SET
            config_enc = ?,
            config_synced_at = ?,
            pending_config_enc = CASE
              WHEN COALESCE(config_version, 0) <= ? THEN NULL
              ELSE pending_config_enc
            END
          WHERE station_id = ?
        `)
        .bind(configEncJson, now, clearPendingIfVersion, stationId)
        .run();
    } else {
      await this.db
        .prepare(`
          UPDATE stations SET
            config_enc = ?,
            config_synced_at = ?
          WHERE station_id = ?
        `)
        .bind(configEncJson, now, stationId)
        .run();
    }
  }

  async setStationHidden(stationId: string, hidden: boolean): Promise<void> {
    if (!stationId) return;
    await this.runWithVisibilityColumn(async () => {
      await this.db
        .prepare("UPDATE stations SET is_hidden = ? WHERE station_id = ?")
        .bind(hidden ? 1 : 0, stationId)
        .run();
    });
    await this.invalidateOverviewCache(stationId);
  }

  async deleteStationNetwork(stationId: string, ssid: string, purgeData: boolean = false): Promise<void> {
    if (!stationId || !ssid) return;
    if (purgeData) {
      const stmts = [
        this.db.prepare("DELETE FROM station_latest_measurements WHERE station_id = ? AND ssid = ?").bind(stationId, ssid),
        this.db.prepare("DELETE FROM measurements WHERE station_id = ? AND ssid = ?").bind(stationId, ssid),
        this.db.prepare("DELETE FROM daily_summaries WHERE station_id = ? AND ssid = ?").bind(stationId, ssid),
        this.db.prepare("DELETE FROM station_network_diagnostics WHERE station_id = ? AND ssid = ?").bind(stationId, ssid),
        this.db.prepare("DELETE FROM station_network_diagnostics_history WHERE station_id = ? AND ssid = ?").bind(stationId, ssid)
      ];
      await this.db.batch(stmts);
    } else {
      await this.db
        .prepare("DELETE FROM station_latest_measurements WHERE station_id = ? AND ssid = ?")
        .bind(stationId, ssid)
        .run();
    }
    await this.invalidateOverviewCache(stationId);
  }

  async deleteStation(
    stationId: string,
    options: boolean | { purgeData?: boolean; keepToken?: boolean } = true
  ): Promise<void> {
    if (!stationId) return;

    const purgeData = typeof options === "boolean" ? options : (options.purgeData ?? true);
    const keepToken = typeof options === "boolean" ? false : (options.keepToken ?? true);

    const dataPurgeStmts = purgeData
      ? [
          this.db.prepare("DELETE FROM measurements WHERE station_id = ?").bind(stationId),
          this.db.prepare("DELETE FROM station_latest_measurements WHERE station_id = ?").bind(stationId),
          this.db.prepare("DELETE FROM station_latest_scan WHERE station_id = ?").bind(stationId),
          this.db.prepare("DELETE FROM station_channel_scans WHERE station_id = ?").bind(stationId),
          this.db.prepare("DELETE FROM station_network_diagnostics WHERE station_id = ?").bind(stationId),
          this.db.prepare("DELETE FROM station_network_diagnostics_history WHERE station_id = ?").bind(stationId),
          this.db.prepare("DELETE FROM station_battery_history WHERE station_id = ?").bind(stationId),
          this.db.prepare("DELETE FROM station_bluetooth_summary WHERE station_id = ?").bind(stationId),
          this.db.prepare("DELETE FROM station_latest_bluetooth WHERE station_id = ?").bind(stationId),
          this.db.prepare("DELETE FROM daily_summaries WHERE station_id = ?").bind(stationId),
          this.db.prepare("DELETE FROM daily_30min_summaries WHERE station_id = ?").bind(stationId),
          this.db.prepare("DELETE FROM station_ble_sensor_readings WHERE station_id = ?").bind(stationId),
          this.db.prepare("DELETE FROM station_latest_ble_sensors WHERE station_id = ?").bind(stationId),
          this.db.prepare("DELETE FROM station_ble_sensor_names WHERE station_id = ?").bind(stationId),
          this.db.prepare("DELETE FROM station_802154_scans WHERE station_id = ?").bind(stationId),
          this.db.prepare("DELETE FROM station_latest_802154 WHERE station_id = ?").bind(stationId),
          this.db.prepare("DELETE FROM station_overview_cache WHERE station_id = ?").bind(stationId)
        ]
      : [];

    if (keepToken) {
      await this.runWithVisibilityColumn(async () => {
        const stmts = [
          this.db.prepare("UPDATE stations SET is_hidden = 1 WHERE station_id = ?").bind(stationId),
          ...dataPurgeStmts
        ];
        await this.db.batch(stmts);
      });
    } else {
      const stmts = [
        this.db.prepare("DELETE FROM stations WHERE station_id = ?").bind(stationId),
        ...dataPurgeStmts
      ];
      await this.db.batch(stmts);
    }
    await this.invalidateOverviewCache(stationId);
  }

  async deleteMeasurementsByTimeframe(
    stationId: string | null,
    fromTs: number,
    toTs: number,
    includeDiagnosticsHistory: boolean = false
  ): Promise<{
    deletedMeasurements: number;
    deletedAps: number;
    deletedBt: number;
    deletedChannels: number;
    deletedBattery: number;
    deletedSensors: number;
    deleted802154: number;
    deletedDiagnosticsHistory: number;
  }> {
    const hasStation = Boolean(stationId && stationId.trim() !== "" && stationId !== "all");
    let targetStations: string[] = [];
    if (hasStation) {
      targetStations = [stationId!];
    } else {
      const stRes = await this.db.prepare("SELECT station_id FROM stations").all<{ station_id: string }>();
      targetStations = (stRes.results || []).map(r => r.station_id);
    }

    let deletedMeasurements = 0;
    let deletedAps = 0;
    let deletedBt = 0;
    let deletedChannels = 0;
    let deletedBattery = 0;
    let deletedSensors = 0;
    let deleted802154 = 0;
    let deletedDiagnosticsHistory = 0;

    for (const sid of targetStations) {
      const res = await this.db.batch([
        this.db.prepare("DELETE FROM measurements WHERE station_id = ? AND timestamp >= ? AND timestamp <= ?").bind(sid, fromTs, toTs),
        this.db.prepare("DELETE FROM station_bluetooth_summary WHERE station_id = ? AND timestamp >= ? AND timestamp <= ?").bind(sid, fromTs, toTs),
        this.db.prepare("DELETE FROM station_channel_scans WHERE station_id = ? AND timestamp >= ? AND timestamp <= ?").bind(sid, fromTs, toTs),
        this.db.prepare("DELETE FROM station_battery_history WHERE station_id = ? AND timestamp >= ? AND timestamp <= ?").bind(sid, fromTs, toTs)
      ]);
      deletedMeasurements += res[0]?.meta?.changes ?? 0;
      deletedBt += res[1]?.meta?.changes ?? 0;
      deletedChannels += res[2]?.meta?.changes ?? 0;
      deletedBattery += res[3]?.meta?.changes ?? 0;

      try {
        const resC6 = await this.db.batch([
          this.db.prepare("DELETE FROM station_ble_sensor_readings WHERE station_id = ? AND timestamp >= ? AND timestamp <= ?").bind(sid, fromTs, toTs),
          this.db.prepare("DELETE FROM station_802154_scans WHERE station_id = ? AND timestamp >= ? AND timestamp <= ?").bind(sid, fromTs, toTs)
        ]);
        deletedSensors += resC6[0]?.meta?.changes ?? 0;
        deleted802154 += resC6[1]?.meta?.changes ?? 0;
      } catch {}

      if (includeDiagnosticsHistory) {
        try {
          const dRes = await this.db
            .prepare("DELETE FROM station_network_diagnostics_history WHERE station_id = ? AND timestamp >= ? AND timestamp <= ?")
            .bind(sid, fromTs, toTs)
            .run();
          deletedDiagnosticsHistory += dRes.meta?.changes ?? 0;
        } catch {}
      }

      try {
        const row = await this.db
          .prepare("SELECT discovered_aps_json FROM station_latest_scan WHERE station_id = ?")
          .bind(sid)
          .first<{ discovered_aps_json?: string | null }>();
        if (row?.discovered_aps_json) {
          const aps = this.parseDiscoveredApsJson(row.discovered_aps_json);
          const kept = aps.filter(ap => ap.last_seen < fromTs || ap.last_seen > toTs);
          const removed = aps.length - kept.length;
          if (removed > 0) {
            await this.db
              .prepare("UPDATE station_latest_scan SET discovered_aps_json = ? WHERE station_id = ?")
              .bind(JSON.stringify(kept), sid)
              .run();
            deletedAps += removed;
          }
        }
      } catch {}
    }

    if (hasStation) {
      await this.invalidateOverviewCache(stationId!);
    } else {
      await this.db.prepare("DELETE FROM station_overview_cache").run();
    }

    return {
      deletedMeasurements,
      deletedAps,
      deletedBt,
      deletedChannels,
      deletedBattery,
      deletedSensors,
      deleted802154,
      deletedDiagnosticsHistory
    };
  }

  async scanOutliers(stationId?: string | null): Promise<OutlierRecord[]> {
    const outliers: OutlierRecord[] = [];
    const hasStation = stationId && stationId.trim() !== "" && stationId !== "all";

    // 1. Bluetooth Summaries (WITHOUT ROWID PK: station_id, timestamp)
    let btQuery = `
      SELECT station_id, timestamp, ble_unique_devices, ble_total_packets, ble_total_macs, classic_total
      FROM station_bluetooth_summary
      WHERE (ble_unique_devices > 100 OR ble_unique_devices < 0 OR classic_total > 50 OR classic_total < 0)
    `;
    const btParams: any[] = [];
    if (hasStation) {
      btQuery += " AND station_id = ?";
      btParams.push(stationId);
    }
    btQuery += " ORDER BY timestamp DESC LIMIT 100";
    const btRows = await this.db.prepare(btQuery).bind(...btParams).all<any>();
    if (btRows.results) {
      for (const r of btRows.results) {
        let reason = "Anomalous Bluetooth measurement";
        let metric = "BLE Devices";
        let val = `${r.ble_unique_devices} unique`;
        let severity: "critical" | "warning" = "critical";
        if (r.ble_unique_devices > 250) {
          reason = `BLE unique device count (${r.ble_unique_devices}) exceeds realistic limit (> 250)`;
        } else if (r.ble_unique_devices > 100) {
          severity = "warning";
          reason = `High BLE unique device count (${r.ble_unique_devices}; verify if high-density venue)`;
        } else if (r.ble_unique_devices < 0) {
          reason = `Negative BLE count (${r.ble_unique_devices})`;
        } else if (r.classic_total > 50) {
          metric = "Classic BT";
          val = `${r.classic_total} devices`;
          reason = `Classic Bluetooth device count (${r.classic_total}) exceeds threshold (> 50)`;
        }
        outliers.push({
          id: String(r.timestamp),
          table: "station_bluetooth_summary",
          station_id: r.station_id,
          timestamp: r.timestamp,
          date_formatted: new Date(r.timestamp * 1000).toISOString().replace("T", " ").substring(0, 19) + " UTC",
          metric,
          value: val,
          reason,
          severity
        });
      }
    }

    // 2. Daily 30-min Summaries (WITHOUT ROWID PK: station_id, start_timestamp)
    let d30Query = `
      SELECT station_id, date, interval_index, start_timestamp, ble_max_unique, classic_max
      FROM daily_30min_summaries
      WHERE (ble_max_unique > 100 OR ble_max_unique < 0 OR classic_max > 50 OR classic_max < 0)
    `;
    const d30Params: any[] = [];
    if (hasStation) {
      d30Query += " AND station_id = ?";
      d30Params.push(stationId);
    }
    d30Query += " ORDER BY date DESC, interval_index DESC LIMIT 100";
    const d30Rows = await this.db.prepare(d30Query).bind(...d30Params).all<any>();
    if (d30Rows.results) {
      for (const r of d30Rows.results) {
        const ts = r.start_timestamp || 0;
        outliers.push({
          id: String(ts),
          table: "daily_30min_summaries",
          station_id: r.station_id,
          timestamp: ts,
          date_formatted: `${r.date} [Slot ${r.interval_index}]`,
          metric: "30m Aggregated BLE",
          value: `${r.ble_max_unique} max unique`,
          reason: `30-minute aggregated BLE peak (${r.ble_max_unique}) exceeds valid threshold (> 100)`,
          severity: "critical"
        });
      }
    }

    // 3. Channel Utilization / Spectrum (scan compact JSON scans, bounded to recent 1000 scans)
    let chQuery = `
      SELECT rowid as id, station_id, timestamp, channels_json
      FROM station_channel_scans
    `;
    const chParams: any[] = [];
    if (hasStation) {
      chQuery += " WHERE station_id = ?";
      chParams.push(stationId);
    }
    chQuery += " ORDER BY timestamp DESC LIMIT 1000";
    const chRows = await this.db.prepare(chQuery).bind(...chParams).all<any>();
    if (chRows.results) {
      let chOutliers = 0;
      for (const r of chRows.results) {
        if (chOutliers >= 100) break;
        const channels = this.expandChannelScanRow(r.station_id, r.timestamp, null, r.channels_json || "[]");
        for (const ch of channels) {
          if (ch.airtime_pct > 100 || ch.airtime_pct < 0 || ch.unique_transmitters > 300) {
            outliers.push({
              id: r.id,
              table: "station_channel_scans",
              station_id: r.station_id,
              timestamp: r.timestamp,
              date_formatted: new Date(r.timestamp * 1000).toISOString().replace("T", " ").substring(0, 19) + " UTC",
              metric: `Ch ${ch.channel} Airtime`,
              value: `${ch.airtime_pct}% (${ch.unique_transmitters} transmitters)`,
              reason: ch.airtime_pct > 100 || ch.airtime_pct < 0
                ? `Airtime utilization (${ch.airtime_pct}%) outside valid 0-100% boundary`
                : `Excessive unique transmitters (${ch.unique_transmitters}) on ch ${ch.channel}`,
              severity: ch.airtime_pct > 100 || ch.airtime_pct < 0 ? "critical" : "warning"
            });
            chOutliers++;
            break; // One outlier entry per scan row
          }
        }
      }
    }

    // 4. Latency Measurements (WITHOUT ROWID PK: station_id, timestamp, ssid)
    let mQuery = `
      SELECT station_id, timestamp, ssid, assoc_ms, dhcp_ms, gateway_ms, cloudflare_ms, google_ms
      FROM measurements
      WHERE (
        gateway_ms > 10000
        OR (gateway_ms < -1)
        OR cloudflare_ms > 30000
        OR (cloudflare_ms < -1)
        OR google_ms > 30000
        OR (google_ms < -1)
        OR assoc_ms > 60000
        OR (assoc_ms < -1)
        OR dhcp_ms > 60000
        OR (dhcp_ms < -1)
      )
    `;
    const mParams: any[] = [];
    if (hasStation) {
      mQuery += " AND station_id = ?";
      mParams.push(stationId);
    }
    mQuery += " ORDER BY timestamp DESC LIMIT 100";
    const mRows = await this.db.prepare(mQuery).bind(...mParams).all<any>();
    if (mRows.results) {
      for (const r of mRows.results) {
        outliers.push({
          id: String(r.ssid),
          table: "measurements",
          station_id: r.station_id,
          timestamp: r.timestamp,
          date_formatted: new Date(r.timestamp * 1000).toISOString().replace("T", " ").substring(0, 19) + " UTC",
          metric: "Probe Latency",
          value: `GW: ${r.gateway_ms}ms, CF: ${r.cloudflare_ms}ms, Google: ${r.google_ms}ms`,
          reason: "Probe latency exceeded realistic threshold or had invalid negative value",
          severity: "warning"
        });
      }
    }

    // 5. Battery History
    let batQuery = `
      SELECT rowid as id, station_id, timestamp, battery_mv
      FROM station_battery_history
      WHERE (battery_mv > 5000 OR (battery_mv < 2000 AND battery_mv > 0) OR battery_mv < 0)
    `;
    const batParams: any[] = [];
    if (hasStation) {
      batQuery += " AND station_id = ?";
      batParams.push(stationId);
    }
    batQuery += " ORDER BY timestamp DESC LIMIT 100";
    const batRows = await this.db.prepare(batQuery).bind(...batParams).all<any>();
    if (batRows.results) {
      for (const r of batRows.results) {
        outliers.push({
          id: r.id,
          table: "station_battery_history",
          station_id: r.station_id,
          timestamp: r.timestamp,
          date_formatted: new Date(r.timestamp * 1000).toISOString().replace("T", " ").substring(0, 19) + " UTC",
          metric: "Battery Voltage",
          value: `${r.battery_mv} mV (${(r.battery_mv / 1000).toFixed(2)} V)`,
          reason: "Voltage reading outside standard 2.0V - 5.0V LiPo range",
          severity: "critical"
        });
      }
    }

    // 6. BLE Environmental Sensor Readings (WITHOUT ROWID PK: station_id, timestamp, mac)
    try {
      let sQuery = `
        SELECT station_id, timestamp, mac, temp_c, humidity, battery
        FROM station_ble_sensor_readings
        WHERE (
          temp_c < -40 OR temp_c > 85
          OR humidity < 0 OR humidity > 100
          OR battery < 0 OR battery > 100
        )
      `;
      const sParams: any[] = [];
      if (hasStation) { sQuery += " AND station_id = ?"; sParams.push(stationId); }
      sQuery += " ORDER BY timestamp DESC LIMIT 100";
      const sRows = await this.db.prepare(sQuery).bind(...sParams).all<any>();
      for (const r of (sRows.results || [])) {
        outliers.push({
          id: String(r.mac),
          table: "station_ble_sensor_readings",
          station_id: r.station_id,
          timestamp: r.timestamp,
          date_formatted: new Date(r.timestamp * 1000).toISOString().replace("T", " ").substring(0, 19) + " UTC",
          metric: `BLE Sensor ${r.mac}`,
          value: `T=${r.temp_c ?? "—"}°C, H=${r.humidity ?? "—"}%, B=${r.battery ?? "—"}%`,
          reason: "Environmental sensor reading outside physical bounds",
          severity: "critical"
        });
      }
    } catch {}

    // 7. IEEE 802.15.4 Scans
    try {
      let zQuery = `
        SELECT rowid as id, station_id, timestamp, zigbee_count, thread_count, total_packets
        FROM station_802154_scans
        WHERE (zigbee_count < 0 OR thread_count < 0 OR total_packets < 0)
      `;
      const zParams: any[] = [];
      if (hasStation) { zQuery += " AND station_id = ?"; zParams.push(stationId); }
      zQuery += " ORDER BY timestamp DESC LIMIT 50";
      const zRows = await this.db.prepare(zQuery).bind(...zParams).all<any>();
      for (const r of (zRows.results || [])) {
        outliers.push({
          id: r.id,
          table: "station_802154_scans",
          station_id: r.station_id,
          timestamp: r.timestamp,
          date_formatted: new Date(r.timestamp * 1000).toISOString().replace("T", " ").substring(0, 19) + " UTC",
          metric: "802.15.4 Scan",
          value: `ZB=${r.zigbee_count}, TH=${r.thread_count}, Pkts=${r.total_packets}`,
          reason: "Negative packet or node count in IEEE 802.15.4 scan",
          severity: "critical"
        });
      }
    } catch {}

    return outliers;
  }

  async deleteOutlierItems(items: Array<{ table: string; id: number | string; station_id?: string; timestamp?: number }>): Promise<number> {
    if (!items || items.length === 0) return 0;
    const allowedTables = new Set([
      "station_bluetooth_summary",
      "daily_30min_summaries",
      "station_channel_scans",
      "measurements",
      "station_battery_history",
      "station_ble_sensor_readings",
      "station_802154_scans"
    ]);

    const affectedStations = new Set<string>();
    const stmts: D1PreparedStatement[] = [];
    const primaryIndices: number[] = [];

    for (const item of items) {
      if (!allowedTables.has(item.table)) continue;
      if (item.table === "station_battery_history" || item.table === "station_channel_scans" || item.table === "station_802154_scans") {
        primaryIndices.push(stmts.length);
        stmts.push(this.db.prepare(`DELETE FROM ${item.table} WHERE rowid = ?`).bind(item.id));
      } else if (item.table === "station_bluetooth_summary" && item.station_id && item.timestamp != null) {
        primaryIndices.push(stmts.length);
        stmts.push(this.db.prepare("DELETE FROM station_bluetooth_summary WHERE station_id = ? AND timestamp = ?").bind(item.station_id, item.timestamp));
      } else if (item.table === "daily_30min_summaries" && item.station_id && item.timestamp != null) {
        primaryIndices.push(stmts.length);
        stmts.push(this.db.prepare("DELETE FROM daily_30min_summaries WHERE station_id = ? AND start_timestamp = ?").bind(item.station_id, item.timestamp));
      } else if (item.table === "measurements" && item.station_id && item.timestamp != null && typeof item.id === "string") {
        primaryIndices.push(stmts.length);
        stmts.push(this.db.prepare("DELETE FROM measurements WHERE station_id = ? AND timestamp = ? AND ssid = ?").bind(item.station_id, item.timestamp, item.id));
      } else if (item.table === "station_ble_sensor_readings" && item.station_id && item.timestamp != null && typeof item.id === "string") {
        primaryIndices.push(stmts.length);
        stmts.push(this.db.prepare("DELETE FROM station_ble_sensor_readings WHERE station_id = ? AND timestamp = ? AND mac = ?").bind(item.station_id, item.timestamp, item.id));
      } else {
        continue;
      }
      if (item.station_id) {
        affectedStations.add(item.station_id);
      }
      // Only reset ble_max_unique on the exact matching 30-min slot (never wipe channel/battery/802.15.4 or unrelated slots!)
      if (item.table === "station_bluetooth_summary" && item.station_id && item.timestamp) {
        const slotStart = Math.floor(item.timestamp / 1800) * 1800;
        stmts.push(
          this.db.prepare("UPDATE daily_30min_summaries SET ble_max_unique = 0 WHERE station_id = ? AND start_timestamp = ? AND ble_max_unique > 100")
            .bind(item.station_id, slotStart)
        );
      }
    }

    let deletedCount = 0;
    if (stmts.length > 0) {
      const results = await this.db.batch(stmts);
      for (const idx of primaryIndices) {
        deletedCount += results[idx]?.meta?.changes ?? 0;
      }
    }

    for (const st of affectedStations) {
      await this.invalidateOverviewCache(st);
    }

    return deletedCount;
  }

  async purgeAllOutliers(stationId?: string | null): Promise<number> {
    const outliers = await this.scanOutliers(stationId);
    if (outliers.length === 0) return 0;
    return await this.deleteOutlierItems(outliers.map(o => ({
      table: o.table,
      id: o.id,
      station_id: o.station_id,
      timestamp: o.timestamp
    })));
  }

  // ==========================================
  // v1.4.0 Fleet Overview, Sensor Rollups, Exports, Alerts & Rate Limiting
  // ==========================================

  async getFleetOverview(stableVersion: string): Promise<FleetStationOverview[]> {
    const now = Math.floor(Date.now() / 1000);
    const stations = await this.listStations();
    if (stations.length === 0) return [];

    const [measRes, sensRes, chRes, z154Res] = await Promise.all([
      this.db.prepare(`
        SELECT station_id, timestamp, ssid, assoc_ms, dhcp_ms, gateway_ms,
               dns_ipv4_ms, dns_ipv6_ms, google_ms, cloudflare_ms, microsoft_ms,
               facebook_ms, netflix_ms, apple_ms, status
        FROM station_latest_measurements
      `).all<MeasurementRecord>(),
      this.db.prepare(`
        SELECT station_id, mac, name, temp_c, humidity, timestamp
        FROM station_latest_ble_sensors
        ORDER BY timestamp DESC
      `).all<BleSensorReadingRecord>().catch(() => ({ results: [] as BleSensorReadingRecord[] })),
      this.db.prepare(`
        SELECT station_id, channels_json
        FROM station_channel_scans
        WHERE timestamp >= ?
      `).bind(now - 3600 * 2).all<{ station_id: string; channels_json: string | null }>().catch(() => ({ results: [] })),
      this.db.prepare(`
        SELECT station_id, total_packets
        FROM station_latest_802154
      `).all<{ station_id: string; total_packets: number }>().catch(() => ({ results: [] }))
    ]);

    const measBySt = new Map<string, MeasurementRecord[]>();
    for (const m of (measRes.results || [])) {
      const list = measBySt.get(m.station_id) || [];
      list.push(m);
      measBySt.set(m.station_id, list);
    }

    const sensBySt = new Map<string, BleSensorReadingRecord[]>();
    for (const s of (sensRes.results || [])) {
      const list = sensBySt.get(s.station_id) || [];
      list.push(s);
      sensBySt.set(s.station_id, list);
    }

    const airBySt = new Map<string, { peak2g: number | null; peak5g: number | null }>();
    for (const row of (chRes.results || [])) {
      if (!row.channels_json) continue;
      const expanded = this.expandChannelScanRow(row.station_id, 0, null, row.channels_json);
      if (expanded.length === 0) continue;
      const cur = airBySt.get(row.station_id) || { peak2g: null, peak5g: null };
      for (const ch of expanded) {
        const v = Number(ch.airtime_pct);
        if (!Number.isFinite(v)) continue;
        if (ch.channel <= 14) {
          if (cur.peak2g === null || v > cur.peak2g) cur.peak2g = v;
        } else {
          if (cur.peak5g === null || v > cur.peak5g) cur.peak5g = v;
        }
      }
      airBySt.set(row.station_id, cur);
    }

    const z154BySt = new Map<string, number>();
    for (const z of (z154Res.results || [])) {
      z154BySt.set(z.station_id, z.total_packets ?? 0);
    }

    return stations.map(st => {
      const lastSeen = st.last_seen || 0;
      const online = lastSeen > 0 && (now - lastSeen) <= 20 * 60;
      const nets = measBySt.get(st.station_id) || [];
      let healthy = 0;
      let worstLat: number | null = null;
      let captive = false;

      for (const n of nets) {
        const isFresh = n.timestamp && (now - n.timestamp) <= 45 * 60;
        const probes = [n.gateway_ms, n.cloudflare_ms, n.google_ms, n.microsoft_ms, n.facebook_ms, n.netflix_ms];
        const anyFail = n.status !== "connected" || probes.some(v => v === -1);
        if (isFresh && !anyFail) healthy++;
        for (const v of probes) {
          if (typeof v === "number" && v >= 0 && (worstLat === null || v > worstLat)) worstLat = v;
        }
        if (n.status && n.status.toLowerCase().includes("captive")) captive = true;
      }

      const sensors = sensBySt.get(st.station_id) || [];
      const firstSens = sensors[0] || null;
      const air = airBySt.get(st.station_id) || { peak2g: null, peak5g: null };
      const fwOutdated = Boolean(st.firmware_version && compareSemVer(st.firmware_version, stableVersion) < 0);

      return {
        station_id: st.station_id,
        description: st.description,
        last_seen: st.last_seen,
        firmware_version: st.firmware_version ?? null,
        board_type: st.board_type ?? null,
        battery_mv: st.battery_mv ?? null,
        is_canary: st.is_canary ? 1 : 0,
        reset_reason: st.reset_reason ?? null,
        boot_count: st.boot_count ?? null,
        free_heap: st.free_heap ?? null,
        max_alloc_heap: st.max_alloc_heap ?? null,
        spool_pending: st.spool_pending ?? null,
        country_code: st.country_code ?? null,
        online,
        fw_outdated: fwOutdated,
        network_count: nets.length,
        healthy_networks: healthy,
        worst_latency_ms: worstLat,
        captive_portal: captive,
        peak_airtime_2g: air.peak2g,
        peak_airtime_5g: air.peak5g,
        sensor_count: sensors.length,
        latest_temp_c: firstSens?.temp_c ?? null,
        latest_humidity: firstSens?.humidity ?? null,
        latest_sensor_name: firstSens?.name ?? firstSens?.mac ?? null,
        z154_packets: z154BySt.has(st.station_id) ? z154BySt.get(st.station_id)! : null
      };
    });
  }

  async getDailySensorSummaries(stationId: string, days: number = 90): Promise<DailySensorSummaryRecord[]> {
    const cutoffDate = new Date(Date.now() - days * 86400 * 1000).toISOString().split("T")[0];
    try {
      const res = await this.db.prepare(`
        SELECT * FROM daily_sensor_summaries
        WHERE station_id = ? AND date >= ?
        ORDER BY date ASC, mac ASC
      `).bind(stationId, cutoffDate).all<DailySensorSummaryRecord>();
      return res.results || [];
    } catch {
      return [];
    }
  }

  async getMeasurementsForExport(
    stationId: string,
    fromTs: number | null,
    toTs: number | null,
    limit: number = 5000
  ): Promise<MeasurementRecord[]> {
    const clauses = ["station_id = ?"];
    const binds: Array<string | number> = [stationId];
    if (fromTs !== null) { clauses.push("timestamp >= ?"); binds.push(fromTs); }
    if (toTs !== null) { clauses.push("timestamp <= ?"); binds.push(toTs); }
    binds.push(Math.min(10000, Math.max(1, limit)));
    const res = await this.db
      .prepare(`SELECT * FROM measurements WHERE ${clauses.join(" AND ")} ORDER BY timestamp DESC LIMIT ?`)
      .bind(...binds)
      .all<MeasurementRecord>();
    return (res.results || []).reverse();
  }

  async getBleSensorsForExport(
    stationId: string,
    fromTs: number | null,
    toTs: number | null,
    limit: number = 5000
  ): Promise<BleSensorReadingRecord[]> {
    const clauses = ["station_id = ?"];
    const binds: Array<string | number> = [stationId];
    if (fromTs !== null) { clauses.push("timestamp >= ?"); binds.push(fromTs); }
    if (toTs !== null) { clauses.push("timestamp <= ?"); binds.push(toTs); }
    binds.push(Math.min(10000, Math.max(1, limit)));
    const res = await this.db
      .prepare(`SELECT * FROM station_ble_sensor_readings WHERE ${clauses.join(" AND ")} ORDER BY timestamp DESC LIMIT ?`)
      .bind(...binds)
      .all<BleSensorReadingRecord>();
    return (res.results || []).reverse();
  }

  async getChannelUtilizationForExport(
    stationId: string,
    fromTs: number | null,
    toTs: number | null,
    limit: number = 2000
  ): Promise<ChannelUtilizationRecord[]> {
    const clauses = ["station_id = ?"];
    const binds: Array<string | number> = [stationId];
    if (fromTs !== null) { clauses.push("timestamp >= ?"); binds.push(fromTs); }
    if (toTs !== null) { clauses.push("timestamp <= ?"); binds.push(toTs); }
    binds.push(Math.min(5000, Math.max(1, limit)));
    const res = await this.db
      .prepare(`SELECT timestamp, scan_duration_ms, channels_json FROM station_channel_scans WHERE ${clauses.join(" AND ")} ORDER BY timestamp DESC LIMIT ?`)
      .bind(...binds)
      .all<{ timestamp: number; scan_duration_ms: number | null; channels_json: string }>();
    const out: ChannelUtilizationRecord[] = [];
    for (const row of (res.results || []).reverse()) {
      out.push(...this.expandChannelScanRow(stationId, row.timestamp, row.scan_duration_ms, row.channels_json));
    }
    return out;
  }

  async getBluetoothForExport(
    stationId: string,
    fromTs: number | null,
    toTs: number | null,
    limit: number = 5000
  ): Promise<BluetoothRecord[]> {
    const clauses = ["station_id = ?"];
    const binds: Array<string | number> = [stationId];
    if (fromTs !== null) { clauses.push("timestamp >= ?"); binds.push(fromTs); }
    if (toTs !== null) { clauses.push("timestamp <= ?"); binds.push(toTs); }
    binds.push(Math.min(10000, Math.max(1, limit)));
    const res = await this.db
      .prepare(`
        SELECT station_id, timestamp, scan_mode, ble_total_packets, ble_total_macs,
               ble_unique_devices, ble_random_macs, ble_public_macs, ble_4_count, ble_5_count,
               ble_sensors, ble_beacons, ble_smartphones, ble_wearables, ble_audio, ble_other,
               classic_total, scan_duration_ms
        FROM station_bluetooth_summary
        WHERE ${clauses.join(" AND ")}
        ORDER BY timestamp DESC
        LIMIT ?
      `)
      .bind(...binds)
      .all<BluetoothRecord>();
    return (res.results || []).reverse();
  }

  async getAlertConfig(): Promise<AlertConfigRecord | null> {
    try {
      const row = await this.db.prepare("SELECT * FROM alert_config WHERE id = 1 LIMIT 1").first<AlertConfigRecord>();
      return row ?? null;
    } catch {
      return null;
    }
  }

  async saveAlertConfig(cfg: AlertConfigRecord): Promise<void> {
    const run = async () => {
      await this.db.prepare(`
        INSERT INTO alert_config (
          id, enabled, webhook_type, webhook_url, telegram_chat_id,
          offline_minutes, battery_low_mv, airtime_high_pct,
          sensor_batt_low_pct, sensor_temp_min, sensor_temp_max,
          alert_captive_portal, alert_outage, cooldown_minutes, updated_at
        ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          enabled = excluded.enabled,
          webhook_type = excluded.webhook_type,
          webhook_url = excluded.webhook_url,
          telegram_chat_id = excluded.telegram_chat_id,
          offline_minutes = excluded.offline_minutes,
          battery_low_mv = excluded.battery_low_mv,
          airtime_high_pct = excluded.airtime_high_pct,
          sensor_batt_low_pct = excluded.sensor_batt_low_pct,
          sensor_temp_min = excluded.sensor_temp_min,
          sensor_temp_max = excluded.sensor_temp_max,
          alert_captive_portal = excluded.alert_captive_portal,
          alert_outage = excluded.alert_outage,
          cooldown_minutes = excluded.cooldown_minutes,
          updated_at = excluded.updated_at
      `).bind(
        cfg.enabled, cfg.webhook_type, cfg.webhook_url, cfg.telegram_chat_id,
        cfg.offline_minutes, cfg.battery_low_mv, cfg.airtime_high_pct,
        cfg.sensor_batt_low_pct, cfg.sensor_temp_min, cfg.sensor_temp_max,
        cfg.alert_captive_portal, cfg.alert_outage, cfg.cooldown_minutes, cfg.updated_at
      ).run();
    };
    try {
      await run();
    } catch (e: any) {
      if (String(e?.message || e || "").toLowerCase().includes("no such table")) {
        await this.ensureV140Schema();
        await run();
      } else {
        throw e;
      }
    }
  }

  async getAlertState(alertKey: string): Promise<AlertStateRecord | null> {
    try {
      return await this.db.prepare("SELECT * FROM alert_state WHERE alert_key = ? LIMIT 1").bind(alertKey).first<AlertStateRecord>() ?? null;
    } catch {
      return null;
    }
  }

  async upsertAlertState(
    alertKey: string,
    stationId: string,
    ruleType: string,
    status: "open" | "resolved",
    lastTriggered: number,
    lastResolved: number | null,
    lastMessage: string
  ): Promise<void> {
    const run = async () => {
      await this.db.prepare(`
        INSERT INTO alert_state (alert_key, station_id, rule_type, status, last_triggered, last_resolved, last_message)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(alert_key) DO UPDATE SET
          status = excluded.status,
          last_triggered = excluded.last_triggered,
          last_resolved = excluded.last_resolved,
          last_message = excluded.last_message
      `).bind(alertKey, stationId, ruleType, status, lastTriggered, lastResolved, lastMessage).run();
    };
    try {
      await run();
    } catch (e: any) {
      if (String(e?.message || e || "").toLowerCase().includes("no such table")) {
        await this.ensureV140Schema();
        await run();
      }
    }
  }

  async listAlertStates(limit: number = 50): Promise<AlertStateRecord[]> {
    try {
      const res = await this.db
        .prepare("SELECT * FROM alert_state ORDER BY COALESCE(last_resolved, last_triggered) DESC LIMIT ?")
        .bind(limit)
        .all<AlertStateRecord>();
      return res.results || [];
    } catch {
      return [];
    }
  }

  async getLoginAttempt(ip: string): Promise<{ attempts: number; window_start: number; locked_until: number } | null> {
    try {
      return await this.db
        .prepare("SELECT attempts, window_start, locked_until FROM admin_login_attempts WHERE ip = ? LIMIT 1")
        .bind(ip)
        .first() ?? null;
    } catch {
      return null;
    }
  }

  async saveLoginAttempt(ip: string, attempts: number, windowStart: number, lockedUntil: number): Promise<void> {
    try {
      await this.db.prepare(`
        INSERT INTO admin_login_attempts (ip, attempts, window_start, locked_until)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(ip) DO UPDATE SET
          attempts = excluded.attempts,
          window_start = excluded.window_start,
          locked_until = excluded.locked_until
      `).bind(ip, attempts, windowStart, lockedUntil).run();
    } catch (e: any) {
      if (String(e?.message || e || "").toLowerCase().includes("no such table")) {
        await this.ensureV140Schema();
      }
    }
  }

  async clearLoginAttempt(ip: string): Promise<void> {
    try {
      await this.db.prepare("DELETE FROM admin_login_attempts WHERE ip = ?").bind(ip).run();
    } catch {}
  }

  async getAllBleSensorsWithNames(onlyEnabled: boolean = false): Promise<SensorApiDirectoryRow[]> {
    const filterSql = onlyEnabled ? "AND COALESCE(n.api_enabled, 0) = 1" : "";
    try {
      const res = await this.db.prepare(`
        SELECT s.station_id, s.mac, s.timestamp,
               s.name AS advertised_name,
               NULLIF(TRIM(n.custom_name), '') AS custom_name,
               COALESCE(n.api_enabled, 0) AS api_enabled,
               s.temp_c, s.humidity
        FROM station_latest_ble_sensors s
        INNER JOIN stations st ON st.station_id = s.station_id
        LEFT JOIN station_ble_sensor_names n
          ON n.station_id = s.station_id AND UPPER(n.mac) = UPPER(s.mac)
        WHERE COALESCE(st.is_hidden, 0) = 0 ${filterSql}
        ORDER BY s.station_id ASC, COALESCE(NULLIF(TRIM(n.custom_name), ''), s.name, s.mac) ASC
      `).all<SensorApiDirectoryRow>();
      return res.results || [];
    } catch (err: any) {
      const msg = String(err?.message || err || "").toLowerCase();
      if (msg.includes("no such column") && msg.includes("api_enabled")) {
        try {
          await this.ensureSensorApiColumn();
          return await this.getAllBleSensorsWithNames(onlyEnabled);
        } catch {}
      }
      return [];
    }
  }

  async getStationBleSensorsWithNames(stationId: string, onlyEnabled: boolean = false): Promise<SensorApiDirectoryRow[]> {
    const filterSql = onlyEnabled ? "AND COALESCE(n.api_enabled, 0) = 1" : "";
    try {
      const res = await this.db.prepare(`
        SELECT s.station_id, s.mac, s.timestamp,
               s.name AS advertised_name,
               NULLIF(TRIM(n.custom_name), '') AS custom_name,
               COALESCE(n.api_enabled, 0) AS api_enabled,
               s.temp_c, s.humidity
        FROM station_latest_ble_sensors s
        LEFT JOIN station_ble_sensor_names n
          ON n.station_id = s.station_id AND UPPER(n.mac) = UPPER(s.mac)
        WHERE s.station_id = ? ${filterSql}
        ORDER BY COALESCE(NULLIF(TRIM(n.custom_name), ''), s.name, s.mac) ASC
      `).bind(stationId).all<SensorApiDirectoryRow>();
      return res.results || [];
    } catch (err: any) {
      const msg = String(err?.message || err || "").toLowerCase();
      if (msg.includes("no such column") && msg.includes("api_enabled")) {
        try {
          await this.ensureSensorApiColumn();
          return await this.getStationBleSensorsWithNames(stationId, onlyEnabled);
        } catch {}
      }
      return [];
    }
  }

  async getBleSensorTempHumidityRange(
    stationId: string,
    mac: string,
    fromTs: number,
    toTs: number,
    limit: number = 25000
  ): Promise<Array<{ timestamp: number; temp_c: number | null; humidity: number | null }>> {
    const normMac = mac.trim().toUpperCase();
    const safeLimit = Math.min(25000, Math.max(1, limit));
    try {
      const res = await this.db.prepare(`
        SELECT timestamp, temp_c, humidity
        FROM station_ble_sensor_readings
        WHERE station_id = ? AND timestamp >= ? AND timestamp <= ? AND UPPER(mac) = ?
        ORDER BY timestamp ASC
        LIMIT ?
      `).bind(stationId, fromTs, toTs, normMac, safeLimit)
        .all<{ timestamp: number; temp_c: number | null; humidity: number | null }>();
      return res.results || [];
    } catch {
      return [];
    }
  }
}
