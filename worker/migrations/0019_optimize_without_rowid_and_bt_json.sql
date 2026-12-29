-- Migration 0019: Rebuild hot AUTOINCREMENT tables as WITHOUT ROWID and prune old BT devices_json
-- Cuts daily D1 rows_written by eliminating redundant rowid/secondary B-trees and reclaims ~80+ MB.

-- 1. measurements: 3 B-trees (id + unique + station_time_desc) -> 1 B-tree
CREATE TABLE measurements_new (
    station_id TEXT NOT NULL,
    timestamp INTEGER NOT NULL,
    ssid TEXT NOT NULL,
    bssid TEXT,
    channel INTEGER,
    assoc_ms INTEGER,
    dhcp_ms INTEGER,
    google_ms INTEGER,
    cloudflare_ms INTEGER,
    microsoft_ms INTEGER,
    facebook_ms INTEGER,
    netflix_ms INTEGER,
    apple_ms INTEGER,
    status TEXT,
    gateway_ms INTEGER,
    dns_ipv4_ms INTEGER,
    dns_ipv6_ms INTEGER,
    scan_duration_ms INTEGER,
    battery_mv INTEGER,
    rssi INTEGER,
    PRIMARY KEY (station_id, timestamp, ssid)
) WITHOUT ROWID;

INSERT OR REPLACE INTO measurements_new (
    station_id, timestamp, ssid, bssid, channel, assoc_ms, dhcp_ms,
    google_ms, cloudflare_ms, microsoft_ms, facebook_ms, netflix_ms, apple_ms,
    status, gateway_ms, dns_ipv4_ms, dns_ipv6_ms, scan_duration_ms, battery_mv, rssi
)
SELECT
    station_id, timestamp, ssid, bssid, channel, assoc_ms, dhcp_ms,
    google_ms, cloudflare_ms, microsoft_ms, facebook_ms, netflix_ms, apple_ms,
    status, gateway_ms, dns_ipv4_ms, dns_ipv6_ms, scan_duration_ms, battery_mv, rssi
FROM measurements;

DROP TABLE measurements;
ALTER TABLE measurements_new RENAME TO measurements;

-- 2. station_ble_sensor_readings: 3 B-trees (id + unique + station_time) -> 1 B-tree
CREATE TABLE station_ble_sensor_readings_new (
    station_id TEXT NOT NULL,
    timestamp INTEGER NOT NULL,
    mac TEXT NOT NULL,
    name TEXT,
    vendor TEXT,
    ble_ver TEXT,
    temp_c REAL,
    humidity REAL,
    battery INTEGER,
    rssi INTEGER,
    PRIMARY KEY (station_id, timestamp, mac)
) WITHOUT ROWID;

INSERT OR REPLACE INTO station_ble_sensor_readings_new (
    station_id, timestamp, mac, name, vendor, ble_ver, temp_c, humidity, battery, rssi
)
SELECT
    station_id, timestamp, mac, name, vendor, ble_ver, temp_c, humidity, battery, rssi
FROM station_ble_sensor_readings;

DROP TABLE station_ble_sensor_readings;
ALTER TABLE station_ble_sensor_readings_new RENAME TO station_ble_sensor_readings;

-- 3. station_bluetooth_summary: 2 B-trees (id + unique) -> 1 B-tree
--    Also NULL out devices_json older than 24h (keeps "Recently Seen BLE Devices (24h)" intact, frees ~84 MB).
CREATE TABLE station_bluetooth_summary_new (
    station_id TEXT NOT NULL,
    timestamp INTEGER NOT NULL,
    ble_total_packets INTEGER NOT NULL,
    ble_total_macs INTEGER NOT NULL,
    ble_unique_devices INTEGER NOT NULL,
    ble_random_macs INTEGER NOT NULL,
    ble_public_macs INTEGER NOT NULL,
    ble_beacons INTEGER NOT NULL,
    ble_smartphones INTEGER NOT NULL,
    ble_wearables INTEGER NOT NULL,
    ble_audio INTEGER NOT NULL,
    ble_other INTEGER NOT NULL,
    classic_total INTEGER NOT NULL,
    scan_duration_ms INTEGER,
    devices_json TEXT,
    scan_mode TEXT DEFAULT 'passive',
    ble_4_count INTEGER DEFAULT 0,
    ble_5_count INTEGER DEFAULT 0,
    ble_sensors INTEGER DEFAULT 0,
    PRIMARY KEY (station_id, timestamp)
) WITHOUT ROWID;

INSERT OR REPLACE INTO station_bluetooth_summary_new (
    station_id, timestamp, ble_total_packets, ble_total_macs, ble_unique_devices,
    ble_random_macs, ble_public_macs, ble_beacons, ble_smartphones, ble_wearables,
    ble_audio, ble_other, classic_total, scan_duration_ms, devices_json,
    scan_mode, ble_4_count, ble_5_count, ble_sensors
)
SELECT
    station_id, timestamp, ble_total_packets, ble_total_macs, ble_unique_devices,
    ble_random_macs, ble_public_macs, ble_beacons, ble_smartphones, ble_wearables,
    ble_audio, ble_other, classic_total, scan_duration_ms,
    CASE
        WHEN timestamp >= CAST(strftime('%s', 'now') AS INTEGER) - 86400 THEN devices_json
        ELSE NULL
    END,
    COALESCE(scan_mode, 'passive'),
    COALESCE(ble_4_count, 0),
    COALESCE(ble_5_count, 0),
    COALESCE(ble_sensors, 0)
FROM station_bluetooth_summary;

DROP TABLE station_bluetooth_summary;
ALTER TABLE station_bluetooth_summary_new RENAME TO station_bluetooth_summary;

-- 4. daily_30min_summaries: 3 B-trees (id + unique + station_time) -> 1 B-tree
CREATE TABLE daily_30min_summaries_new (
    station_id TEXT NOT NULL,
    start_timestamp INTEGER NOT NULL,
    date TEXT NOT NULL,
    interval_index INTEGER NOT NULL,
    channel_max_airtime TEXT NOT NULL,
    ble_max_unique INTEGER DEFAULT 0,
    classic_max INTEGER DEFAULT 0,
    battery_mv INTEGER,
    z154_max_pkts INTEGER DEFAULT 0,
    PRIMARY KEY (station_id, start_timestamp)
) WITHOUT ROWID;

INSERT OR REPLACE INTO daily_30min_summaries_new (
    station_id, start_timestamp, date, interval_index,
    channel_max_airtime, ble_max_unique, classic_max, battery_mv, z154_max_pkts
)
SELECT
    station_id, start_timestamp, date, interval_index,
    COALESCE(channel_max_airtime, '[]'),
    COALESCE(ble_max_unique, 0),
    COALESCE(classic_max, 0),
    battery_mv,
    COALESCE(z154_max_pkts, 0)
FROM daily_30min_summaries;

DROP TABLE daily_30min_summaries;
ALTER TABLE daily_30min_summaries_new RENAME TO daily_30min_summaries;
