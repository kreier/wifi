-- Migration 0020: Add public API opt-in flag for Environmental BLE Sensors
ALTER TABLE station_ble_sensor_names ADD COLUMN api_enabled INTEGER NOT NULL DEFAULT 0;
