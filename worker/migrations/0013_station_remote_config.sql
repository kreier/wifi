-- Migration 0013: Encrypted Remote Station Configuration
ALTER TABLE stations ADD COLUMN config_enc TEXT;
ALTER TABLE stations ADD COLUMN pending_config_enc TEXT;
ALTER TABLE stations ADD COLUMN config_version INTEGER DEFAULT 0;
ALTER TABLE stations ADD COLUMN config_synced_at INTEGER;
