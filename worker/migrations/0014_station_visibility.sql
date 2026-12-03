-- Migration 0014: Support removing/hiding stations from dashboard while preserving device_token for automatic rejoin
ALTER TABLE stations ADD COLUMN is_hidden INTEGER DEFAULT 0;
