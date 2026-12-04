-- Migration 0015: ESP32-C6 Multi-Protocol (BLE 4/5, Environmental Sensors, IEEE 802.15.4 Zigbee/Thread/Matter)

-- 1. Extend Bluetooth summary tables with scan_mode, BLE 4.x/5.x counts, and sensor count
ALTER TABLE station_bluetooth_summary ADD COLUMN scan_mode TEXT DEFAULT 'passive';
ALTER TABLE station_bluetooth_summary ADD COLUMN ble_4_count INTEGER DEFAULT 0;
ALTER TABLE station_bluetooth_summary ADD COLUMN ble_5_count INTEGER DEFAULT 0;
ALTER TABLE station_bluetooth_summary ADD COLUMN ble_sensors INTEGER DEFAULT 0;

ALTER TABLE station_latest_bluetooth ADD COLUMN scan_mode TEXT DEFAULT 'passive';
ALTER TABLE station_latest_bluetooth ADD COLUMN ble_4_count INTEGER DEFAULT 0;
ALTER TABLE station_latest_bluetooth ADD COLUMN ble_5_count INTEGER DEFAULT 0;
ALTER TABLE station_latest_bluetooth ADD COLUMN ble_sensors INTEGER DEFAULT 0;

-- 2. Extend 30-min summary table with IEEE 802.15.4 peak activity
ALTER TABLE daily_30min_summaries ADD COLUMN z154_max_pkts INTEGER DEFAULT 0;

-- 3. BLE Environmental Sensor Time-Series & Latest Snapshot (Xiaomi MiBeacon, Qingping, PVVX/ATC, BTHome)
CREATE TABLE IF NOT EXISTS station_ble_sensor_readings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
    UNIQUE(station_id, mac, timestamp)
);
CREATE INDEX IF NOT EXISTS idx_ble_sensors_station_time ON station_ble_sensor_readings (station_id, timestamp DESC);

CREATE TABLE IF NOT EXISTS station_latest_ble_sensors (
    station_id TEXT NOT NULL,
    mac TEXT NOT NULL,
    timestamp INTEGER NOT NULL,
    name TEXT,
    vendor TEXT,
    ble_ver TEXT,
    temp_c REAL,
    humidity REAL,
    battery INTEGER,
    rssi INTEGER,
    PRIMARY KEY (station_id, mac)
);

-- 4. IEEE 802.15.4 (Zigbee & Thread/Matter) Channel Activity & Node Registry
CREATE TABLE IF NOT EXISTS station_802154_scans (
    station_id TEXT NOT NULL,
    timestamp INTEGER NOT NULL,
    scan_duration_ms INTEGER,
    zigbee_count INTEGER NOT NULL DEFAULT 0,
    thread_count INTEGER NOT NULL DEFAULT 0,
    total_packets INTEGER NOT NULL DEFAULT 0,
    channels_json TEXT NOT NULL,
    nodes_json TEXT,
    PRIMARY KEY (station_id, timestamp)
);

CREATE TABLE IF NOT EXISTS station_latest_802154 (
    station_id TEXT PRIMARY KEY,
    timestamp INTEGER NOT NULL,
    scan_duration_ms INTEGER,
    zigbee_count INTEGER NOT NULL DEFAULT 0,
    thread_count INTEGER NOT NULL DEFAULT 0,
    total_packets INTEGER NOT NULL DEFAULT 0,
    channels_json TEXT NOT NULL,
    nodes_json TEXT,
    matter_mdns_json TEXT
);

CREATE TABLE IF NOT EXISTS station_discovered_154_nodes (
    station_id TEXT NOT NULL,
    node_key TEXT NOT NULL,
    proto TEXT NOT NULL,
    channel INTEGER NOT NULL,
    pan_id TEXT,
    src TEXT,
    dst TEXT,
    frame_type TEXT,
    rssi INTEGER,
    lqi INTEGER,
    total_packets INTEGER NOT NULL DEFAULT 0,
    last_seen INTEGER NOT NULL,
    PRIMARY KEY (station_id, node_key)
);
CREATE INDEX IF NOT EXISTS idx_154_nodes_station_seen ON station_discovered_154_nodes (station_id, last_seen DESC);
