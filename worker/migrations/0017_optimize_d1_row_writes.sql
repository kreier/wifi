-- Migration 0017: Optimize D1 daily row writes (~80-90% reduction)
-- 1. Pack per-station discovered Wi-Fi APs (up to 300) into station_latest_scan.discovered_aps_json
--    Eliminates 50-100+ per-AP UPSERTs (+ secondary index updates) every 10 minutes per station.
ALTER TABLE station_latest_scan ADD COLUMN discovered_aps_json TEXT;

WITH ranked_aps AS (
    SELECT
        station_id,
        ssid,
        UPPER(bssid) AS bssid,
        channel,
        rssi,
        quality,
        encryption,
        phy_mode,
        band,
        last_seen,
        ROW_NUMBER() OVER (PARTITION BY station_id ORDER BY last_seen DESC) AS rn
    FROM station_discovered_aps
),
grouped_aps AS (
    SELECT
        station_id,
        MAX(last_seen) AS max_seen,
        json_group_array(
            json_object(
                'ssid', ssid,
                'bssid', bssid,
                'channel', channel,
                'rssi', rssi,
                'quality', quality,
                'encryption', encryption,
                'phy_mode', phy_mode,
                'band', band,
                'last_seen', last_seen
            )
        ) AS aps_json
    FROM ranked_aps
    WHERE rn <= 300
    GROUP BY station_id
)
INSERT INTO station_latest_scan (station_id, timestamp, scan_json, discovered_aps_json)
SELECT station_id, max_seen, '[]', aps_json
FROM grouped_aps
WHERE true
ON CONFLICT(station_id) DO UPDATE SET
    discovered_aps_json = excluded.discovered_aps_json;

DROP INDEX IF EXISTS idx_discovered_aps_station_seen;
DROP TABLE IF EXISTS station_discovered_aps;

-- 2. Pack per-station discovered IEEE 802.15.4 nodes (up to 100) into station_latest_802154.discovered_nodes_json
--    Eliminates per-node UPSERTs (+ secondary index updates) every 10 minutes per C6 station.
ALTER TABLE station_latest_802154 ADD COLUMN discovered_nodes_json TEXT;

WITH ranked_154 AS (
    SELECT
        station_id,
        node_key,
        proto,
        channel,
        pan_id,
        src,
        dst,
        frame_type,
        rssi,
        lqi,
        total_packets,
        last_seen,
        ROW_NUMBER() OVER (PARTITION BY station_id ORDER BY last_seen DESC) AS rn
    FROM station_discovered_154_nodes
),
grouped_154 AS (
    SELECT
        station_id,
        MAX(last_seen) AS max_seen,
        json_group_array(
            json_object(
                'station_id', station_id,
                'node_key', node_key,
                'proto', proto,
                'channel', channel,
                'pan_id', pan_id,
                'src', src,
                'dst', dst,
                'frame_type', frame_type,
                'rssi', rssi,
                'lqi', lqi,
                'total_packets', total_packets,
                'last_seen', last_seen
            )
        ) AS nodes_json
    FROM ranked_154
    WHERE rn <= 100
    GROUP BY station_id
)
INSERT INTO station_latest_802154 (
    station_id, timestamp, zigbee_count, thread_count, total_packets, channels_json, discovered_nodes_json
)
SELECT station_id, max_seen, 0, 0, 0, '[]', nodes_json
FROM grouped_154
WHERE true
ON CONFLICT(station_id) DO UPDATE SET
    discovered_nodes_json = excluded.discovered_nodes_json;

DROP INDEX IF EXISTS idx_154_nodes_station_seen;
DROP TABLE IF EXISTS station_discovered_154_nodes;

-- 3. Drop global timestamp index on measurements (25% fewer index writes on every insert & 30d purge)
--    Cron aggregation/purges and yearly activity now use per-station idx_measurements_station_time_desc.
DROP INDEX IF EXISTS idx_measurements_timestamp;
