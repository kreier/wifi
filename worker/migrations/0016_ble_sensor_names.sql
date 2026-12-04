-- Migration 0016: Custom display names for Environmental BLE Sensors per station
CREATE TABLE IF NOT EXISTS station_ble_sensor_names (
    station_id TEXT NOT NULL,
    mac TEXT NOT NULL,
    custom_name TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (station_id, mac)
);
