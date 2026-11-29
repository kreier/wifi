-- Migration 0012: Optimize D1 storage, row reads, row writes, and add daily D1 usage tracking
-- 1. Pack 13-channel utilization rows into 1 compact JSON row per scan (13x fewer reads/writes)
CREATE TABLE IF NOT EXISTS station_channel_scans (
    station_id TEXT NOT NULL,
    timestamp INTEGER NOT NULL,
    scan_duration_ms INTEGER,
    channels_json TEXT NOT NULL,
    PRIMARY KEY (station_id, timestamp)
);

-- Migrate existing channel utilization rows into station_channel_scans
INSERT OR REPLACE INTO station_channel_scans (station_id, timestamp, scan_duration_ms, channels_json)
SELECT
    station_id,
    timestamp,
    MAX(scan_duration_ms) AS scan_duration_ms,
    json_group_array(
        json_object(
            'c', channel,
            'm', mgmt_frames,
            'd', data_frames,
            'r', ctrl_frames,
            'h', CASE WHEN json_valid(rssi_hist) THEN json(rssi_hist) ELSE json('[]') END,
            'u', unique_transmitters,
            'a', airtime_pct
        )
    ) AS channels_json
FROM station_channel_utilization
GROUP BY station_id, timestamp;

-- Drop legacy 13-rows-per-scan table and its indexes
DROP TABLE IF EXISTS station_channel_utilization;

-- 2. Drop redundant secondary indexes (covered by existing PRIMARY KEY / UNIQUE / DESC indexes)
DROP INDEX IF EXISTS idx_measurements_station_time;
DROP INDEX IF EXISTS idx_daily_30min_station_date;
DROP INDEX IF EXISTS idx_battery_history_station_time;
DROP INDEX IF EXISTS idx_bt_summary_station_time;
DROP INDEX IF EXISTS idx_daily_summaries_station_date;

-- 3. Daily D1 usage history table (populated by standalone monitor worker)
CREATE TABLE IF NOT EXISTS d1_usage_daily (
    date TEXT PRIMARY KEY,
    database_id TEXT NOT NULL,
    rows_read INTEGER NOT NULL DEFAULT 0,
    rows_written INTEGER NOT NULL DEFAULT 0,
    read_queries INTEGER NOT NULL DEFAULT 0,
    write_queries INTEGER NOT NULL DEFAULT 0,
    database_size_bytes INTEGER,
    note TEXT,
    recorded_at INTEGER NOT NULL
);
