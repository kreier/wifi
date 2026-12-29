# ADR 0007: v1.4.0 Security Hardening, Reliability Fixes, and Fleet Operations Features

- **Status**: Accepted
- **Date**: 2026-12-29
- **Deciders**: `kreier/wifi` maintainers (reference for sister repository `flynn0/T18`)

## Context

Following a full audit of `kreier/wifi` at `v1.3.4` (Web UI) / `v1.3.3` (Firmware), several high-impact security gaps, subtle data-loss bugs introduced by split/cold-start uploads, stubbed network diagnostics, stale release artifacts, and operational gaps were identified.

## Decisions

1. **Zero-Default-Credential, Fail-Closed Security Model**
   - Removed plaintext `ADMIN_PASSWORD` from `worker/wrangler.toml` and eliminated weak fallback strings in `admin.ts`.
   - Protected `POST /api/station/:id/target-version` with admin Bearer authentication and `https://` URL validation.
   - Stripped `device_token`, `config_enc`, and `pending_config_enc` from all admin overview queries (`getStationStats()`).
   - Added optional `CONFIG_KEK` at-rest envelope wrapping for stored encrypted Wi-Fi configurations while preserving the `device_token`-derived wire format for backward compatibility with deployed nodes.
   - Added D1-backed IP login rate limiting (5 failures / 15 min) and constant-time comparisons across `admin.ts`, `register.ts`, and `monitor-worker`.
   - Replaced `client.setInsecure()` across ESP32 firmware with an embedded root CA PEM bundle (`firmware/include/trusted_ca.h`, ~9.2 KB PROGMEM) covering Cloudflare Workers, Let's Encrypt, GitHub Releases, and GitHub Pages, plus streaming SHA-256 verification before activating an OTA slot (`ota_manager.h`).

2. **Monotonicity, Ring-Buffer Integrity, and Split-Upload Safety**
   - Added `WHERE excluded.timestamp >= <table>.timestamp` guards on all `station_latest_*` upserts so draining older offline backlog records after a fresh cold-start snapshot cannot regress current dashboard state.
   - Upgraded `SpoolManager` to binary schema `v3` with true circular ring wrap-around, sector erasure safety, strict bounds checking, XOR checksum validation on read, full 32-byte SSIDs, `int32_t` latencies, and extended telemetry fields.
   - Fixed `btMemReleased` restart ordering in `app_main.h` so offline persistence runs before any restart and Deep Sleep mode skips rebooting entirely.
   - Replaced unconditional `channel_max_airtime` overwrite in `cron.ts` with a conditional merge that preserves real-time 2.4/5 GHz data, added `z154_max_pkts` rollup, and fixed `deleteOutlierItems()` to zero only `ble_max_unique` on the targeted 30-min slot.

3. **Fleet Observability, Alerting, Long-Term Rollups, and Multi-Dataset Export**
   - Added D1 migration `0018_v140_health_alerts_and_rollups.sql` introducing station health columns, probe `rssi`, `daily_sensor_summaries`, `alert_config`, `alert_state`, and `admin_login_attempts`.
   - Added a second cron trigger (`*/15 * * * *`) strictly for lightweight offline station checks while keeping daily rollups/pruning on `15 0 * * *`.
   - Added `GET /api/fleet`, Settings → Alerts (Discord / Telegram / Generic JSON), Channel Recommendations + 2.4 GHz ↔ Zigbee/Thread overlap detection, BSSID/channel roaming markers, 30d/90d BLE sensor rollups, full remote config parity (power toggles, backup AP, regulatory country code, custom dwell), and CSV-injection-safe multi-dataset exports.

4. **CI & Release Hygiene**
   - Added `.github/workflows/ci.yml` for PR/push verification (`tsc --noEmit`, `build:docs` drift check, `node --test`).
   - Extended `build-release.yml` to upload all 5 architectures + checksums to R2 and auto-sync `docs/firmware/*`, `docs/manifest*.json`, and `docs/version.json`.

## Consequences

- Existing deployed `v1.1.12`–`v1.3.3` nodes continue functioning unchanged because wire formats remain backward-compatible.
- Operators must configure `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and `MASTER_PHRASE` via `wrangler secret put` (and optionally `CONFIG_KEK` and `TELEGRAM_BOT_TOKEN`), apply D1 migration `0018`, deploy with `--keep-vars`, and set `MONITOR_SECRET` on `monitor-worker`.
- See [docs/v1.4.0-reference.md](../v1.4.0-reference.md) for full implementation notes and the porting checklist for `flynn0/T18`.
