-- Migration 0018: v1.4.0 Device Health, Probe RSSI, Long-Term Sensor Rollups, Alerts & Login Rate Limiting

-- 1. Station health telemetry columns (captured on every cycle for fleet diagnostics)
ALTER TABLE stations ADD COLUMN reset_reason TEXT;
ALTER TABLE stations ADD COLUMN boot_count INTEGER DEFAULT 0;
ALTER TABLE stations ADD COLUMN free_heap INTEGER;
ALTER TABLE stations ADD COLUMN max_alloc_heap INTEGER;
ALTER TABLE stations ADD COLUMN spool_pending INTEGER DEFAULT 0;
ALTER TABLE stations ADD COLUMN country_code TEXT;

-- 2. AP signal strength at latency probe time (for roaming & RF-vs-latency correlation)
ALTER TABLE measurements ADD COLUMN rssi INTEGER;
ALTER TABLE station_latest_measurements ADD COLUMN rssi INTEGER;

-- 3. Long-term daily rollups for Environmental BLE Sensors (preserved past 30-day raw purge)
CREATE TABLE IF NOT EXISTS daily_sensor_summaries (
    station_id TEXT NOT NULL,
    date TEXT NOT NULL,
    mac TEXT NOT NULL,
    name TEXT,
    vendor TEXT,
    sample_count INTEGER NOT NULL DEFAULT 0,
    temp_min REAL,
    temp_avg REAL,
    temp_max REAL,
    hum_min REAL,
    hum_avg REAL,
    hum_max REAL,
    batt_min INTEGER,
    batt_avg REAL,
    rssi_avg REAL,
    PRIMARY KEY (station_id, date, mac)
);
CREATE INDEX IF NOT EXISTS idx_daily_sensor_summaries_station_date ON daily_sensor_summaries (station_id, date DESC);

-- 4. Automated Alerting & Webhook Configuration (single-row config; admin API only)
CREATE TABLE IF NOT EXISTS alert_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    enabled INTEGER NOT NULL DEFAULT 0,
    webhook_type TEXT NOT NULL DEFAULT 'generic',
    webhook_url TEXT,
    telegram_chat_id TEXT,
    offline_minutes INTEGER NOT NULL DEFAULT 45,
    battery_low_mv INTEGER NOT NULL DEFAULT 3450,
    airtime_high_pct REAL NOT NULL DEFAULT 75,
    sensor_batt_low_pct INTEGER NOT NULL DEFAULT 15,
    sensor_temp_min REAL,
    sensor_temp_max REAL,
    alert_captive_portal INTEGER NOT NULL DEFAULT 1,
    alert_outage INTEGER NOT NULL DEFAULT 1,
    cooldown_minutes INTEGER NOT NULL DEFAULT 60,
    updated_at INTEGER NOT NULL DEFAULT 0
);

-- 5. Alert deduplication, cooldown & recovery state
CREATE TABLE IF NOT EXISTS alert_state (
    alert_key TEXT PRIMARY KEY,
    station_id TEXT NOT NULL,
    rule_type TEXT NOT NULL,
    status TEXT NOT NULL,
    last_triggered INTEGER NOT NULL DEFAULT 0,
    last_resolved INTEGER,
    last_message TEXT
);
CREATE INDEX IF NOT EXISTS idx_alert_state_station ON alert_state (station_id, status);

-- 6. Admin login rate limiting table (brute-force protection)
CREATE TABLE IF NOT EXISTS admin_login_attempts (
    ip TEXT PRIMARY KEY,
    attempts INTEGER NOT NULL DEFAULT 0,
    window_start INTEGER NOT NULL DEFAULT 0,
    locked_until INTEGER NOT NULL DEFAULT 0
);
