# Changelog

All notable changes to the `kreier/wifi` platform will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

> **Version Note:** The platform maintains synchronized semantic versioning across all components:
> - **Firmware:** Embedded application (`v1.4.x`) for ESP32, ESP32-C3, ESP32-S3, ESP32-C5, and ESP32-C6
> - **Web & Worker:** Cloudflare Worker edge backend and Web Dashboard (`v1.4.x`)

---

## [Unreleased]

---

## [1.4.0] - 2026-12-29

Full reference & porting guide for `flynn0/T18`: [docs/v1.4.0-reference.md](docs/v1.4.0-reference.md) and [ADR 0007](docs/adr/0007-v140-security-reliability-and-fleet-features.md).

### Security
- **Authenticated OTA Target Override (`ota.ts`, `index.ts`)**: Protected `POST /api/station/:id/target-version` with admin Bearer / `X-Admin-Token` authentication, `https://` URL validation, and cache invalidation.
- **Removed Plaintext Credentials & Added Fail-Closed Auth (`wrangler.toml`, `admin.ts`, `register.ts`, `monitor-worker/src/index.ts`)**: Removed hardcoded `ADMIN_PASSWORD` from `wrangler.toml`; eliminated weak fallback secrets; added constant-time `timingSafeEqual` for `MASTER_PHRASE` and `MONITOR_SECRET`; added D1-backed IP login rate limiting (5 fails / 15m); failed closed (`503`/`401`) when required secrets are missing.
- **Device Token Isolation & Optional `CONFIG_KEK` Wrapping (`db.ts`, `crypto.ts`, `station_config.ts`, `admin.ts`)**: Excluded `device_token`, `config_enc`, and `pending_config_enc` from `getStationStats()` and `listStations()`. Added optional `CONFIG_KEK` at-rest envelope wrapping in D1 while preserving ESP32 wire compatibility.
- **Root CA TLS Verification & SHA-256 OTA Verification (`trusted_ca.h`, `api_client.h`, `ota_manager.h`, `ota.ts`)**: Replaced `client.setInsecure()` with an embedded root CA bundle covering Cloudflare Workers, Let's Encrypt, GitHub Releases, and GitHub Pages (~9.2 KB PROGMEM). `/api/ota` now attaches release `sha256` hashes from `checksums.txt`, and firmware stream-verifies SHA-256 before calling `Update.end(true)`.
- **Path Traversal, CORS & CSV Injection (`ota.ts`, `index.ts`, `api.ts`)**: Validated OTA download filenames against strict regex, added `X-Admin-Token` to `OPTIONS` CORS preflight headers, and mitigated CSV formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`) + quote escaping in `escapeCsvCell()`.

### Fixed & Optimized
- **Deferred BT-Release Restart (`app_main.h`)**: Fixed `btMemReleased` restarting before offline spool persistence and before Deep Sleep / Light Sleep (preventing data loss and reboot loops on ESP32-C5/low-heap boards).
- **Timestamp Monotonicity Guards (`db.ts`)**: Added `WHERE excluded.timestamp >= <table>.timestamp` across `station_latest_measurements`, `station_latest_scan`, `station_latest_bluetooth`, `station_latest_ble_sensors`, and `station_latest_802154` so older backlog drains never overwrite fresh snapshots. Fixed stale non-zero Bluetooth counts.
- **Cron Rollup & Cache Integrity (`cron.ts`, `api.ts`, `db.ts`)**: Prevented `cron.ts` from clobbering real-time `channel_max_airtime` (incl. 5 GHz) when a slot lacked channel scans; added `z154_max_pkts` rollup & cache patching; fixed `deleteOutlierItems()` to zero only `ble_max_unique` on the targeted 30-min slot; fixed `getYearlyActivity()` UTC boundaries; deduplicated retried `ble_sensor_history` and `discovered_154_nodes` packet counts; parallelized `getRecentBluetoothBundle()`.
- **Offline Ring Buffer v3 (`spool_manager.h`)**: Fixed ring wrap-around data loss, added strict bounds checking, verified XOR checksums on read, expanded SSIDs to 32 bytes and latencies to `int32_t`, and preserved `rssi`, `gateway_ms`, DNS v4/v6, HTTP targets, and BLE 4/5/sensor counts.
- **Removed Hardcoded Backup AP & Preserved 5 GHz Survey Capacity (`app_state.h`, `app_config.h`, `captive_portal.h`, `app_main.h`)**: Removed `"S24"`/`"12345678"` hardcoded defaults; reserved up to 12 of 30 survey slots for 5 GHz APs on low-heap boards; gated `markSlotTransmitted` on split-upload success using `cycle.timestamp`.
- **Real Diagnostics & Probe Accuracy (`latency_prober.h`, `captive_portal.h`, `channel_analyzer.h`, `wifi_scanner.h`)**: Implemented real ICMP Echo MTU probes (`1472`/`1464`/`1392`), DNS rebinding test (`localtest.me`), random-TXID validated DNS AAAA queries, UDP 123 NTP egress probe, `ArduinoJson` escaping, HTTP 4xx/5xx filtering, `apple_ms` end-to-end, `rssi` at probe time, captive portal disconnect grace timeout, and hash-assisted ISR MAC deduplication.
- **Admin Validation, SemVer 2.0.0 & Manifest Deduplication (`admin.ts`, `ota.ts`, `ota_manager.h`, `index.ts`)**: Validated all fields before mutating D1 in `station/update`, preserved omitted `description`, rejected unknown delete `mode`, fixed pre-release SemVer ordering (`canary.1 < canary.2 < canary.10`), and replaced duplicated manifest routes with data-driven `BUILD_SPECS`/`MANIFEST_ROUTES`.

### Added
- **Migration `0018_v140_health_alerts_and_rollups.sql`**: Added station health columns, `measurements.rssi`, `daily_sensor_summaries`, `alert_config`, `alert_state`, and `admin_login_attempts`.
- **Automated Alerts & Webhooks (`worker/src/alerts.ts`, `admin.ts`, `frontend.ts`)**: Discord, Telegram, and Generic JSON webhooks with cooldown/recovery state; real-time triggers on `/data` + `*/15 * * * *` offline cron; Settings → **🔔 Alerts** tab with test button & state table.
- **Fleet Overview Grid (`GET /api/fleet`, `#fleetModal`)**: Side-by-side status, firmware drift, battery, worst latency, peak 2.4/5 GHz airtime, sensor temp/humidity, heap, reset reason, and spool backlog.
- **Device Health & Extended Remote Config**: Reports `reset_reason`, `boot_count`, `free_heap`, `max_alloc_heap`, `spool_pending`, and `country_code`; remote config now covers `powerbank_keepalive`, `light_sleep_enabled`, backup AP, ISO country code (`VN`/`DE`/`GB`/`FR`/`US`/`CA`/`JP`/`AU`/`SG`), and custom 2.4/5 GHz dwell times.
- **BLE Sensor Long-Term Rollups & Multi-Dataset Export**: Nightly `daily_sensor_summaries` rollup with **`30d`/`90d`** UI toggles (`type=sensor_daily`); `/api/export` supports `measurements|sensors|channels|bluetooth`, `from`/`to`, `limit` (up to `10000`), CSV/JSON.
- **Channel Recommendations & Overlap Warnings**: Recommends cleanest 2.4 GHz (1/6/11), 5 GHz Non-DFS, and Zigbee/Thread (15/20/25/26) channels and highlights 2.4 GHz Wi-Fi ↔ 802.15.4 overlap.
- **BSSID / Channel Roaming Markers**: Vertical dashed markers and event summary strip on `trendChart` whenever an SSID switches BSSID or channel.
- **CI, Tests & Automated Web Flasher Sync**: Added `.github/workflows/ci.yml` and `worker/tests/v140.test.mjs`; updated `build-release.yml` to upload all 5 architectures + `checksums.txt` to R2 and auto-sync `docs/firmware/*`, `docs/manifest*.json`, and `docs/version.json` on release tags.
- **Note**: `docs/firmware/*.bin` will be rebuilt and synced automatically by GitHub Actions when the `v1.4.0` tag is pushed (PlatformIO was not installed in the authoring environment).

### Added — Post-Release Update (2026-12-31, Firmware unchanged at v1.4.0)
- **Public Opt-In Environmental Sensor API & OpenAPI 3.1.0 (`worker/src/sensors.ts`, `db.ts`, `admin.ts`, `index.ts`, `frontend.ts`)**:
  - **Migration `0020_ble_sensor_api_share.sql`**: Added `api_enabled INTEGER NOT NULL DEFAULT 0` to `station_ble_sensor_names`; `setBleSensorName()` now preserves `api_enabled = 1` when clearing a custom display name.
  - **Admin Toggle Endpoint**: Added `POST /api/admin/sensor/api-access` (Bearer token protected) to publish or unpublish individual BLE environmental sensors per station and invalidate isolate/D1 overview caches.
  - **Public Read-Only Endpoints (no password required for published sensors)**:
    - `GET /api/sensors/openapi.json` — OpenAPI 3.1.0 specification with RFC 3339 timestamps and explicit units (`°C`, `%RH`).
    - `GET /api/sensors` and `GET /api/sensors/:station_id` — Directory of explicitly enabled (`api_enabled = 1`) sensors with resolved names, slugs, latest readings, and direct URLs.
    - `GET /api/sensors/:station_id/:sensor` (and `/latest`) — Temperature & humidity averaged into exact 10-minute (`600s`) UTC buckets, matched by MAC, custom name, slug, or advertised name (`409` on ambiguous name, `404` when unpublished/missing); supports `hours` (`1..720`, default `24`), `days` (`1..30`), or `from`/`to` (Unix seconds or ISO 8601).
  - **Dashboard Sharing UI (`worker/src/frontend.ts`)**: Added **`Enable API` / `API On`** toggle and **`🔗 API`** button on BLE sensor cards, opening `#sensorApiModal` with copyable 10-min history URL, latest URL, OpenAPI 3.1.0 URL, and `curl` example.
  - **Tests**: Added `worker/tests/sensors.test.mjs` covering opt-in filtering, MAC/name/slug/ambiguity resolution, 10-minute bucketing, and OpenAPI 3.1.0 output.
  - **Firmware unchanged**: Remains at `v1.4.0`.

---

## [1.3.4] - 2026-12-29

### Added & Fixed (Web UI — Heatmap Auto-Floor Scaling & Safari Label Wrap Fix)
- **Adjustable Heatmap Zero-Offset (`worker/src/frontend.ts`)**:
  - Added a synced `0-Base` / `Auto Floor` toggle switch (persisted in `localStorage` as `wifi_heatmap_floor_offset`) to both the 24-Hour Spectrum & BLE Heatmap and the 7d/14d/28d Historical Heatmaps.
  - In `Auto Floor` mode, each field (2.4 GHz airtime, 5 GHz airtime, 24h BLE, and each historical band/BLE matrix) maps its lowest observed value to the bottom color stop and its peak to the top color stop, while missing/no-data cells remain neutral gray. Legends update dynamically to show the exact floor and peak values, and hover tooltips continue to report true unshifted measurements.
- **Safari 5 GHz Channel Label Wrap Fix (`worker/src/frontend.ts`)**:
  - Widened `.heatmap-row-label` from `44px` to `54px` and added `white-space: nowrap; flex-shrink: 0;` (plus explicit `minWidth: "78px"` on historical heatmap labels). Under `box-sizing: border-box`, `44px` minus `6px` right padding left only `38px`, causing 3-digit 5 GHz labels (e.g., `Ch 149`, `Ch 153`, `Ch 157`, `Ch 161`, `Ch 165`) to wrap and double row height in Safari.
- **Environmental BLE Sensor Selection & Comparison (`worker/src/frontend.ts`)**:
  - Made sensor cards clickable with color-coded selection rings and dots synced to the chart line colors (`event.stopPropagation()` preserved on the ✏️ rename button).
  - Added a **`Single` | `Compare`** mode switch in `#bleSensorsSection`, with a **`Temp (°C)` | `Humidity (%)` | `Battery (%)`** metric selector and **`All` / `Clear`** quick actions in Compare mode.
  - Replaced the category X-axis with an equidistant linear timestamp scale (`min: cutoffSec`, `max: nowSec`) and explicit gap markers (`> 90 min` without interpolation) so asynchronous sensor broadcasts align accurately over time.
  - Persisted view mode, selected metric, and per-station sensor selection in `localStorage` (`wifi_ble_sensor_mode`, `wifi_ble_sensor_metric`, `wifi_ble_sensor_selected_<stationId>`).
- **Firmware unchanged**: Remains at `v1.3.3`.

---

## [1.3.3] - 2026-12-23

### Added & Fixed (Immediate Cold-Start Upload, Compact TLS Payloads & OTA URL Encoding)
- **Immediate Cold-Start Snapshot & Backlog Upload (`app_main.h`)**:
  - Added `_isFirstBootCycle` so Powered Mode executes an immediate initial scan, NTP sync, OTA check, network probe, and telemetry/history/spool upload right after boot before entering the 2-minute subcycle cadence.
- **Compact TLS Payloads on Non-PSRAM / Fragmented Heap Boards (`app_main.h`, `channel_history.h`)**:
  - Batched `ChannelHistory::submitPendingHistory()` and `SpoolManager` backlog uploads to `1` record per POST when `!psramFound() || ESP.getMaxAllocHeap() < 49152`.
  - Capped `scan_survey` to the top 30 strongest APs and `ble_devices` to the top 25 devices (prioritizing sensors, then strongest RSSI; preserving all full-scan summary counts) on low-heap boards, eliminating `(-32512) SSL - Memory allocation failed` errors on ESP32-C5.
- **BLE Controller Release & OTA URL Encoding (`bluetooth_scanner.h`, `ota_manager.h`)**:
  - Updated `BluetoothScanner::releaseControllerMemory()` to explicitly disable/deinit the BT controller and call `esp_bt_mem_release()`, and wrapped the core upload in `tryUploadCore` with reactive BT-memory-release retry on non-PSRAM TLS failure.
  - URL-encoded `station_id`, `version`, and `board` in `OtaManager::checkForUpdate()` so station names with spaces (e.g., `esp32c5 Mini`) no longer trigger `HTTP 400`.

---

## [1.3.2] - 2026-12-12

### Added
- **Selectable Power Modes & Remote Sync (`app_state.h`, `app_config.h`, `app_main.h`, `captive_portal.h`, `api_client.h`, `admin.ts`, `frontend.ts`)**:
  - Added 4 power operating modes (`POWER_AUTO = 0`, `POWER_DEEP_SLEEP_30M = 1`, `POWER_LIGHT_SLEEP_10M = 2`, `POWER_ALWAYS_ON_2M = 3`) selectable in the Captive Portal and remotely via the Edit Station modal in the Web UI (encrypted end-to-end).
  - Persisted Deep Sleep cycle counters, active BLE timestamps, OTA/daily check timestamps (`s_rtc*` in `app_main.h`), and NTP sync epoch (`s_rtcLastNtpSyncTime` in `ntp_sync.h`) in `RTC_DATA_ATTR` so 30-minute Deep Sleep wakes preserve cadence.
  - Added `enterDeepSleep()` with BOOT button wakeup (`EXT0` / `GPIO`) and `light_sleep_enabled` toggle (`ls_en`).
- **ESP32-C5 Board Presets & Active-Low LED (`board_pins.h`, `captive_portal.h`, `led_controller.h`, `app_config.h`)**:
  - Updated `BOARD_ESP32C5` preset for ESP32-C5 Mini (GPIO 23 active-low LED, no battery) and added `BOARD_ESP32C5_WAVESHARE` (RGB GPIO 27, Battery ADC GPIO 6 with `0.333f` divider).
  - Persisted `led_active_low` (`led_inv`) in NVS, exposed `rgb_led_pin` in Captive Portal, and enabled `rgbLedWrite` for ESP32-C5.

### Fixed
- **ESP32-C5 `wifi_set_country()` Panic (`wifi_scanner.h`, `channel_analyzer.h`)**: Moved `wifi_country_t vnCountry` (`VN`, channels 1–13) into stack RAM because `esp_wifi_set_country()` mutates fields in-place.
- **ESP32-C5 TLS Heap Exhaustion (`app_main.h`, `bluetooth_scanner.h`)**: Added `BluetoothScanner::releaseControllerMemory()`, split-core telemetry upload when contiguous heap is low (`< 32 KB` or no PSRAM), OTA heap guard (`>= 32 KB`), and post-upload `ESP.restart()` when BT memory was released.
- **ESP32 `esp32dev` OTA Binary Size (`bluetooth_scanner.h`, `platformio.ini`)**: Replaced `BluetoothSerial` with raw ESP-IDF Bluedroid GAP discovery APIs, added `lib_ignore = BluetoothSerial`, and enabled `-fno-exceptions` to keep binaries within the `0x1E0000` OTA partition limit.
- **CI Workflow (`build-release.yml`)**: Upgraded `actions/checkout` and `actions/setup-python` to `@v6` (Node 24).

---

## [1.3.0] - 2026-12-10

### Added & Fixed (Dual-Band 2.4 GHz + 5 GHz Spectrum Support & ESP32-C5 Flash/Boot)
- **ESP32-C5 Dual-Band 2.4 GHz + 5 GHz Scanning & Promiscuous Channel Analysis (`wifi_scanner.h`, `channel_analyzer.h`, `channel_history.h`, `spool_manager.h`, `app_main.h`)**:
  - Explicitly enabled `WiFi.setBandMode(WIFI_BAND_MODE_AUTO)` on `SOC_WIFI_SUPPORT_5G` targets (`ESP32-C5`) for scanning, probing, and promiscuous channel sweeps, logging separate `2.4 GHz` and `5 GHz` AP counts and reserving survey capacity so dense 2.4 GHz environments do not evict 5 GHz APs.
  - Extended `ChannelAnalyzer` on 5 GHz-capable boards to sweep 25 standard 5 GHz channels (UNII-1/2/2e/3: `36–64`, `100–144`, `149–165`) alongside 2.4 GHz channels `1–13`, skipping disallowed regulatory channels gracefully.
  - Added Wi-Fi 5 (`802.11ac` / `WIFI_5`) and Wi-Fi 2 (`802.11a` / `WIFI_2`) PHY detection, 5 GHz channel averages in `ChannelHistoryManager` (Sectors 1–4, 16 KB), and band detection in `SpoolManager`.
  - Fixed pre-init GPIO 5 warning (`AppMain::_led(-1)` / `LedController::_initialized`), pre-init `WiFi.disconnect()` `ESP_ERR_WIFI_NOT_INIT` logs, and `BOARD_ESP32C5` `has_802154 = true`.
- **ESP32-C5 Build & Bootloader Offset (`0x2000`) (`platformio.ini`, `build-release.yml`, `index.ts`, `frontend.ts`, `docs/manifest*.json`)**:
  - Switched `[env:esp32c5]` to `pioarduino` `55.03.312-1` (`Arduino-ESP32 3.3.12` / `ESP-IDF v5.5.5`), removing `lib_ignore = BluetoothSerial` so `bt` NimBLE headers remain intact.
  - Fixed ESP32-C5 2nd-stage bootloader flash offset from `0x0` to `0x2000` (`8192`) across all Web Flasher manifests, Worker `/manifest*.json` routes, `frontend.ts`, and `build-release.yml`.
- **Backend & Web Dashboard 5 GHz Visualization (`telemetry.ts`, `cron.ts`, `db.ts`, `frontend.ts`)**:
  - Updated `telemetry.ts` and `cron.ts` to index both 2.4 GHz (`1–13`) and 5 GHz (`36–165`) airtime into `daily_30min_summaries.channel_max_airtime` and raised scan duration ceiling to `30000 ms`.
  - Added 5 GHz channel view filters (`2.4 GHz Combined`, `5 GHz Combined`, `5 GHz Non-DFS`, `5 GHz Individual`), 5 GHz rows in the 24h spectrum heatmap, a dedicated 5 GHz 7/14/28-day historical heatmap matrix, `2.4 GHz` / `5 GHz` band pills, `Wi-Fi 5 (ac)` badges, and a Survey band filter.

---

## [1.2.2] - 2026-12-04

### Fixed & Improved (Web UI)
- **Equidistant Time Axis & Gap Handling on Battery Voltage Graph (`frontend.ts`)**:
  - Replaced the category X-axis on the **Battery Voltage & Discharge Profile** chart with a linear timestamp axis (`min: cutoffSec`, `max: nowSec`) and aligned local-time ticks so equal horizontal pixel distances represent equal time intervals across 10-minute raw samples and 30-minute summaries.
  - Disabled `spanGaps` and inserted explicit `null` gap markers whenever consecutive telemetry points are separated by a transmission gap (>40 min in the last 48h, >70 min in older 30-min summaries), leaving unsubmitted intervals blank instead of interpolating across them.
  - Added **Last Two Weeks (14d)** to the timeframe selector alongside Last Day (24h), Last Week (7d), and Last Month (30d).
  - Firmware remains on `v1.2.1`.

---

## [1.2.1] - 2026-12-04

### Fixed & Improved
- **BLE 4.x vs. BLE 5.x Classification & Payload Length on NimBLE / ESP32-C6 (`bluetooth_scanner.h`)**:
  - Updated `BluetoothScanner` for Arduino-ESP32 `3.3.12` NimBLE hosts (`CONFIG_NIMBLE_ENABLED`, covering ESP32-C6, ESP32-C3, ESP32-S3) where `CONFIG_BLUEDROID_ENABLED` extended-scan APIs are inactive: classifies ecosystem BLE 5.x protocols (Apple Continuity/Nearby/Find My/AirPods/AirPlay/Handoff/Find My Accessory, Samsung SmartThings/Continuity/Beacon, Microsoft Windows CDP/Swift Pair, Google Fast Pair, Matter BLE `0xFFF6`) alongside extended/periodic/>31 B payloads as `BLE 5.x`, while keeping environmental sensors (`0xFE95` Xiaomi, `0xFDCD` Qingping, `0x181A` PVVX/ATC, `0xFCD2` BTHome), Apple `iBeacon`, and `0xFFE0` devices accurately classified as `BLE 4.x`.
  - Enabled NimBLE controller duplicate filtering (`setDuplicateFilter(true)`) to prevent repeated `SCAN_RSP` packets from inflating reported payload lengths (`306B`–`527B`) during a scan window.
- **Station Header Hardware Pill & Editable BLE Sensor Names (`frontend.ts`, `admin.ts`, `db.ts`, `api.ts`, `types.ts`, `0016_ble_sensor_names.sql`)**:
  - Displayed each station's hardware target pill (e.g., `ESP32-C6`, `LILYGO T18`, `ESP32-C3`, `ESP32-S3`, `ESP32 DevKit`) right next to the firmware version pill in the dashboard header banner.
  - Added D1 table `station_ble_sensor_names`, protected admin endpoint `POST /api/admin/sensor/rename`, and inline `✏️` rename modal on Environmental BLE Sensor cards (and propagated custom names to the Discovered Bluetooth Devices table).

---

## [1.2.0] - 2026-12-04

### Added & Enhanced (ESP32-C6 Multi-Protocol Firmware, Wi-Fi 6, BLE 4/5 & Sensors, Zigbee & Thread/Matter)
- **Dedicated ESP32-C6 Target & Hardware Profile (`platformio.ini`, `board_pins.h`, `app_config.h`, `led_controller.h`, `captive_portal.h`, `build-release.yml`, `ota.ts`, `index.ts`)**:
  - Added `[env:esp32c6]` (`esp32-c6-devkitm-1`, `min_spiffs` dual-1.9MB OTA) and `BOARD_ESP32C6` preset with GPIO 8 WS2812 RGB status LED support (`rgbLedWrite`) and `has_wifi6` / `has_802154` capability flags.
  - Added `esp32c6` OTA routing (`ota.ts`), Web Flasher manifests (`manifest-c6.json`, `manifest-c6-update.json`), and GitHub Release binary/merged-image packaging (`build-release.yml`).
- **True Wi-Fi 6 (802.11ax) PHY Detection & HE Channel Analysis (`wifi_scanner.h`, `channel_analyzer.h`, `frontend.ts`)**:
  - Upgraded `WifiScanner` to inspect `wifi_ap_record_t` (`phy_11ax`, `phy_11n`, `phy_11g`, `phy_11b`) via `WiFi.getScanInfoByIndex(i)`, reporting `WIFI_6` / `WIFI_4` / `WIFI_3` / `WIFI_1` and 2.4/5 GHz bands.
  - Updated `ChannelAnalyzer` `wifi_pkt_rx_ctrl_t` guard to support ESP32-C6 802.11ax HE RX metadata.
  - Added color-coded `Wi-Fi 6 (ax)` badges and Wi-Fi generation breakdown counts in the Web Dashboard.
- **BLE 4.x vs BLE 5.x Detection, Hourly Active `SCAN_RSP` Enrichment & Environmental Sensor Decoding (`bluetooth_scanner.h`, `app_main.h`, `db.ts`, `frontend.ts`)**:
  - Added `SOC_BLE_50_SUPPORTED` extended BLE scanning (`esp_ble_gap_set_ext_scan_params` / `BLEExtAdvertisingCallbacks`) to distinguish **BLE 4.x** (Legacy 31B 1M PDUs) from **BLE 5.x** (Extended/Periodic PDUs, >31B payloads, 2M/Coded PHYs) on ESP32-C6/C5/C3/S3 while merging `ADV_IND` + `SCAN_RSP` packets per MAC.
  - Switched regular 10-minute BLE cycles to **Passive Eco** (`BLE_SCAN_TYPE_PASSIVE`, 4s) and added an **Hourly Active BLE Scan** (`BLE_SCAN_TYPE_ACTIVE`, 5s on boot and every 3600s) to harvest `SCAN_RSP` device names, TX Power, and GATT Service UUIDs, preserving learned names across subsequent passive cycles in D1.
  - Added environmental sensor decoders for **Xiaomi MiBeacon (`0xFE95`, e.g. `58:2D:34:32:17:33`)**, **Qingping (`0xFDCD`)**, **PVVX/ATC (`0x181A`)**, and **BTHome v2 (`0xFCD2`)**, storing temperature, humidity, and battery readings in `station_ble_sensor_readings` / `station_latest_ble_sensors` and rendering per-sensor cards + 24h/48h/7d temperature & humidity charts in the Web UI.
- **IEEE 802.15.4 (Zigbee & Thread/Matter) RF Scanner & Wi-Fi LAN mDNS Thread/Matter Probe (`ieee802154_scanner.h`, `matter_mdns_probe.h`, `0015_c6_ble5_sensors_and_802154.sql`, `frontend.ts`)**:
  - Added time-multiplexed promiscuous IEEE 802.15.4 scanning across channels **11–26** on ESP32-C6 (`esp_ieee802154.h`, zero-stack overhead), classifying Zigbee vs Thread/Matter frames, PAN IDs, source/destination addresses, RSSI, and LQI.
  - Added lightweight POSIX BSD UDP multicast DNS-SD probe (`224.0.0.251:5353`) for `_meshcop._udp.local` (Thread Border Routers), `_matter._tcp.local`, and `_matterc._udp.local` on the connected Wi-Fi LAN.
  - Added D1 migration `0015_c6_ble5_sensors_and_802154.sql` and a dedicated **Zigbee, Thread & Matter Multi-Protocol Radio** dashboard panel with a Ch 11–26 bar chart, node registry table, and Wi-Fi mDNS service table.

---

## [1.1.14] - 2026-12-03

### Added & Enhanced (Web Dashboard & Worker Backend; Firmware remains v1.1.13)
- **Stale Network Detection & Last-Seen Indicator (`frontend.ts`)**:
  - Updated monitored Wi-Fi network cards so entries not seen for more than 45 minutes no longer display a misleading green `connected` badge, switching instead to `Not Seen` (amber warning up to 24 hours, red offline after 24 hours) with full timestamp tooltips.
  - Added a `Last seen: ...` indicator directly in each monitored network card header.
- **Dashboard & Database Removal with Automatic Re-Add (`frontend.ts`, `admin.ts`, `db.ts`, `telemetry.ts`, `api.ts`, `0014_station_visibility.sql`)**:
  - Added a remove button (`✕`) on each monitored Wi-Fi network card with a modal to remove the network from the dashboard (`station_latest_measurements`) and optionally purge all historical measurements, daily summaries, and diagnostics for that SSID from the database; any future telemetry submitted for that network (or a newly monitored network) automatically adds it back.
  - Added a `🗑️ Remove` button on the station banner and a 3-mode removal modal (also used in **Settings → Stations**) to hide a station from the dashboard (keeping historical data), hide and purge all telemetry data while retaining its device token for automatic rejoin on future `POST /data` uploads, or permanently delete the station and revoke its token.
  - Added a **Removed / Archived Stations** drawer in **Settings → Stations** with one-click **Restore** or permanent deletion.

## [1.1.13] - 2026-12-02

### Fixed (ESP32 Heap Safety, TLS Upload Reliability & USB Inspector)
- **Eliminated TLS Heap Exhaustion (`HTTP -1`) on Large Telemetry Payloads (`app_main.h`, `api_client.h`)**:
  - Moved scan vectors into `CycleTelemetry` via `std::move` and released RAM accumulators (`clearRamAccumulators()`) *before* opening HTTPS/TLS connections, freeing ~15–25 KB of contiguous heap ahead of mbedTLS buffer allocation.
  - Split cycle uploads into compact sequential POSTs (core measurements/channels/BLE, Wi-Fi survey, and daily diagnostics separately) with `http.setReuse(false)` so individual payloads stay well below the 16 KB TLS record size even in dense RF environments.
  - Replaced misleading `(no internet access)` failure logs with live `freeHeap` and `maxAlloc` telemetry diagnostics on upload errors.
- **USB Inspect Device Boot Partition Selector & Protocol Sync (`frontend.ts`)**:
  - Added an explicit **Boot Partition** dropdown (`app0` / `app1`) with **Set Boot** and **Set & Reboot** buttons inside **Inspect Device → OTA Banks & Firmware**.
  - Added `safeReadFlash()` to consume the ESP32 stub flasher's trailing 16-byte MD5 SLIP packet after every `readFlash()`, preventing stream desync errors on multi-bank inspections.
- **Web Flasher Cache-Busting (`index.ts`, `ota.ts`, `frontend.ts`)**:
  - Added `?v=<version>` query parameters to all manifest and firmware download URLs and disabled sticky caching on unversioned/fallback endpoints.
- **CI OTA Partition Size Guard (`build-release.yml`)**:
  - Added a hard `<= 1,966,080` byte (`0x1E0000`) check on every compiled `firmware.bin` so oversized images cannot be released.

---

## [1.1.12] - 2026-12-02

### Added & Enhanced (Encrypted Remote Station Configuration & Fleet Admin)
- **Dedicated Inspect Device Modal (OTA Bank Inspector & USB Serial Monitor) & UI Declutter (`frontend.ts`)**:
  - Decluttered the top navigation bar by removing the Refresh button, relocating **Export JSON** into the Settings modal header, and adding a dedicated **🔍 Inspect Device** button separate from **⚡ Flash Device**.
  - Replaced the 4 hardware target cards and 4 stacked firmware download blocks in **Flash Device** with synchronized model dropdown selectors (`ESP32`, `ESP32-C3`, `ESP32-S3`, `ESP32-C5`).
  - Added the standalone **Inspect Device** modal with two USB Web Serial tools: **OTA Banks & Firmware** (reads partition table, `otadata`, and `app0`/`app1` versions with one-click bank switching) and **Serial Monitor** (live console with baud selector, timestamps, auto-scroll, Transmit input with line-ending selector, and hardware RTS/EN Reset).
- **End-to-End Encrypted Remote Station Configuration (`crypto.ts`, `station_config.ts`, `config_crypto.h`)**:
  - Derived a per-station 256-bit AES-GCM key (`SHA-256("kreier-wifi-config-v1:" + device_token)`) from the existing exchanged device token so monitored Wi-Fi SSIDs, passwords, and station metadata are never transmitted or stored in plaintext in D1.
  - Added `/api/station/config` (`GET` pending encrypted config, `POST` encrypted report/ack) and piggybacked `config_changed` / `config_report_needed` flags on the `POST /data` telemetry response for zero-overhead polling.
  - Added AES-256-GCM encryption/decryption using ESP32 hardware-backed mbedTLS (`config_crypto.h`) with NVS persistence and automatic stale key cleanup (`app_config.h`, `api_client.h`, `app_main.h`).
- **Enhanced "Configure Station" Modal (`frontend.ts`, `admin.ts`, `db.ts`)**:
  - Added **Station Name (ID)** editing with full multi-table cascade rename across all D1 telemetry and summary tables (`db.renameStation`), plus **Location / Description** editing.
  - Added **Monitored Wi-Fi Networks** editor displaying current decrypted networks with per-row password show/hide (`👁️` / `🙈`) toggles, add/remove controls (1–5 networks), and sync status indicator.
  - Prevented telemetry auto-sync from reverting queued admin station renames or description changes prior to station sync.

### Fixed
- **Station Delete Button (`frontend.ts`, `admin.ts`)**:
  - Defined the missing `onDeleteStationBtnClick(btn)` handler referenced by the fleet table's Delete button, cleared `currentStationId` when deleting the active station, and invalidated Worker in-memory cache upon deletion.

---

## [1.1.11] - 2026-11-29

### Added & Enhanced (Web Dashboard & Historical Heatmaps)
- **Historical Heatmaps Expanded by Default with 7d / 14d / 28d Timeframes (`frontend.ts`, `api.ts`)**:
  - Historical Heatmaps drawer (`#weeklyHeatmapDrawer`) is now expanded (`display: block`) on initial page load instead of collapsed.
  - Added interactive **7d / 14d / 28d** timeframe selector alongside the **Max (Peak) / Average** aggregation mode toggle, both persisted in `localStorage` (`wifi_weekly_heatmap_days` and `wifi_weekly_heatmap_mode`).
  - Expanded backend `/api/station/:id` `daily_30min_summaries` query window from 7 days to **28 days**, enabling 14-day and 28-day Wi-Fi and Bluetooth matrices without inflating raw payload sizes.
  - Expanded `recent_history` query limit from 1000 to **2500** rows (full 7-day coverage across monitored SSIDs) and added `all_discovered_aps` to the station overview API payload.
  - Fixed `daily_30min_summaries` Average mode calculations to average across all 13 channels (rather than only the peak channel), populate Bluetooth `sumUnique` in both `latest_bluetooth` and summary fallbacks, ignore unmeasured `[0,...,0]` cron placeholder rows, and align UTC `start_timestamp` accurately to local day boundaries.
  - Updated Web Flasher instructions to list **ESP32-S3** and **ESP32-C5** board profiles alongside ESP32 and ESP32-C3.

### Fixed & Enhanced (Backend, Admin, OTA & Firmware Parity)
- **Multi-Station Outlier Cache Invalidation (`admin.ts`)**:
  - Fixed outlier deletion cache invalidation to clear the full isolate cache when deleted outlier items span multiple stations instead of only invalidating the first item's station.
- **OTA Cleanup & ESP32-C5 Static Mirror Fallback (`ota.ts`)**:
  - Removed duplicate `currentVersion === targetVersion` check in OTA update evaluation.
  - Added `partitions-c5.bin` and `bootloader-c5.bin` filename mappings to the GitHub Pages static fallback proxy.
- **Captive Portal & Build Configuration Polish (`captive_portal.h`, `platformio.ini`, `wifi.ino`)**:
  - Fixed HTML entity escaping (`&amp;`) for the ESP32-C5 dual-band board option in the captive portal setup page and updated PlatformIO / Arduino IDE header comments to include ESP32-S3 and ESP32-C5 targets.

---

## [1.1.10] - 2026-11-22

### Fixed & Enhanced (OTA Distribution & Zero-Redirect Streaming Proxy)
- **Zero-Redirect GitHub Pages OTA Fallback (`ota.ts`)**:
  - Added architecture-aware binary mapping (`firmware-esp32(-v*).bin` -> `firmware.bin`, `esp32c3` -> `firmware-c3.bin`, `esp32s3` -> `firmware-s3.bin`) for GitHub Pages static mirror fallback.
  - Replaced HTTP 302 redirects with direct 200 octet-stream responses, preventing ESP32 `HTTPUpdate` TLS re-negotiation aborts when GitHub Releases assets are pending or unavailable.
  - Eliminated redirect loops on unmapped release assets.
- **CI/CD Firmware Build & Release Resiliency (`build-release.yml`)**:
  - Made ESP32-C5 build non-blocking (`|| true`) until upstream PlatformIO package registry support is published, preventing build workflow failures from blocking GitHub Releases publication for ESP32, ESP32-C3, and ESP32-S3.
  - Switched release asset upload pattern to wildcard `release_assets/*.bin`.

### Enhanced (Network Probing & Socket Lifecycle)
- **Isolated HTTP Probe Sockets (`latency_prober.h`)**:
  - Dedicated ephemeral `WiFiClient` instances per global probe target with explicit socket closure (`client.stop()`), eliminating stale TCP state between probe targets.
- **Optimized Multi-Port Gateway Latency Probing**:
  - Reset latency timer `t0` per port attempt across ports 80, 443, and 53 with 400ms per-port timeout, preventing TCP SYN timeout on filtered port 80 from distorting RTT on port 443.

---

## [1.1.9] - 2026-11-21

### Added & Enhanced (Web Dashboard & 7-Day Heatmaps)
- **7-Day Historical Heatmap Mode Toggle (Max / Average)**:
  - Added interactive `[Max (Peak)]` / `[Average]` toggle button group to the 7-Day Historical Heatmaps header.
  - User preference is automatically saved to browser `localStorage` (`wifi_weekly_heatmap_mode`) and preserved across visits.
  - **Wi-Fi Spectrum Matrix**: In Average mode, calculates true arithmetic mean channel airtime per 30-minute interval across the 7-day period with adjusted color scaling and rich tooltips (`Avg: X.X% | Peak: Y.Y% (Ch Z)`).
  - **Bluetooth Matrix**: In Average mode, computes dynamic scale thresholds and colors cells by average device density rather than burst peak, updating the legend and badge (`Scale: Peak Avg N devices`).
  - Filtered unmeasured placeholder channel entries (`airtime_pct == 0 && data_frames == 0 && mgmt_frames == 0 && ctrl_frames == 0 && !scan_duration_ms`) across 24h spectrum survey tables and weekly matrix renderers.

### Fixed (Firmware Channel History & Battery Cadence)
- **Resolved Periodic Zero-Airtime Dip & Half-Averaging Anomaly (`channel_history.h`)**:
  - Fixed battery-cadence intermediate cycles (`is30mBoundary == false`) where 13-channel promiscuous scans are skipped: `sample_count` is no longer incremented for empty intermediate cycles, preventing premature generation of dummy 0% airtime records.
  - Fixed rolling slot seeding: the first real measurement on a 30-minute boundary directly initializes the slot values rather than averaging against zero (which previously caused real 15.4% airtime measurements to be halved into 7.7% / 7.5%).
  - Guarded `submitPendingHistory()` to require `sample_count > 0`, ensuring only valid measured channel data is staged and transmitted.

### Enhanced (Network Probing & Firewall Compatibility)
- **HTTP Probe Redirect Handling (`latency_prober.h`)**:
  - Switched `HTTPClient` redirect policy to `HTTPC_DISABLE_FOLLOW_REDIRECTS`.
  - When probe targets (such as `facebook.com` or `fast.com`) return HTTP 301/302 redirects to HTTPS, the probe records the valid TCP and HTTP response round-trip time without throwing an unencrypted SSL protocol error.
- **Gateway Probe Firewall Traversal**:
  - Expanded gateway latency probing to attempt TCP port **443** (HTTPS) in addition to port 80 and 53, enabling latency measurement on routers that restrict LAN management to HTTPS or drop plaintext HTTP SYN packets.
- **DNS Resolver Robustness**:
  - Updated POSIX `getaddrinfo()` socket type hints from `SOCK_STREAM` to `0` (any socket type) with automated fallback to `WiFi.hostByName()`, preventing lookup failures on strict router DNS implementations.

---

## [1.1.8] - 2026-11-20

### Added & Enhanced (Multi-Architecture Firmware & Hardware Support)
- **Multi-Architecture Build Matrix (ESP32, ESP32-C3, ESP32-S3, ESP32-C5)**:
  - Added distinctive, optimized builds across 4 microcontroller architectures:
    1. **Standard ESP32** (`[env:esp32dev]`): Xtensa dual-core (LILYGO T18, T8, DevKit V1, custom boards) with dual 2.4 GHz Classic Bluetooth (BR/EDR) and BLE.
    2. **ESP32-C3 Super Mini** (`[env:esp32c3]`): RISC-V single-core, active-low GPIO 8 status LED, native USB CDC, lightweight build without Classic BT (`lib_ignore = BluetoothSerial`).
    3. **ESP32-S3** (`[env:esp32s3]`): Xtensa dual-core, native USB CDC, BLE (Classic BT omitted).
    4. **ESP32-C5** (`[env:esp32c5]`): RISC-V single-core, **Wi-Fi 6 (802.11ax)** with **Dual-Band 2.4 GHz and 5 GHz spectrum support**, and BLE (Classic BT omitted).
  - Classic Bluetooth (`BluetoothSerial.h`) is physically absent from ESP32-C3, ESP32-S3, and ESP32-C5 silicon; conditional compilation guards (`HAS_CLASSIC_BT`) eliminate unused code, saving >400 KB flash space and reducing RAM footprint across all three modern chips.
  - Adapted deep sleep and light sleep wakeups for RISC-V targets using `gpio_wakeup_enable` and `esp_sleep_enable_gpio_wakeup()`.
  - Added hardware presets for ESP32-C3, ESP32-S3, and ESP32-C5 to the captive portal Soft-AP configuration interface (`captive_portal.h`).

### Added & Enhanced (Power Efficiency & Offline Storage)
- **Automatic Energy-Preserving Switch on Power Bank Keep-Alive**:
  - When `powerbank_keepalive` is enabled (even on boards without battery voltage sensing like the ESP32-C3 Super Mini where Vbat appears permanently powered), the firmware automatically switches from 2-minute cadence to battery-optimized 10-minute cadence.
  - Promiscuous channel congestion surveys and network latency probing are automatically throttled to the 30-minute boundary (`is30mBoundary`), reducing radio active duty cycle from 27.7% to only ~3%.
  - Optimized dwell time per channel: reduced from 2000 ms to 800 ms per channel in battery/power bank modes, saving 15.6 seconds of active radio time per 30 minutes.
  - Extended keep-alive wake pulse interval to 20 seconds with a 120 ms high-current burst, boosting ESP32-C3 power bank runtime to **62.7+ days** on a 10,000 mAh power bank.
- **18-Day Zero-Wear Offline 30-Minute Ring Buffer**:
  - Intermediate cycles accumulate solely in RAM; only once every 30 minutes at the boundary is a consolidated slot persisted to flash ring buffer (`spool_manager.h` and `channel_history.h`).
  - Streamlined binary serialization: 30-minute offline records retain essential 30-minute metrics (airtimes, unique transmitters, monitored network reliability, BLE unique devices, and battery mV), shrinking records to ~110-120 bytes.
  - 176 KB circular flash buffer holds **1,500+ records**, guaranteeing **over 31 days** (well exceeding the 18 days requirement) of offline telemetry during network blackouts while limiting flash wear to at most 48 writes/day.
  - Transactional batch confirmation: `SpoolManager::confirmBatchUploaded()` advances `read_offset` only after HTTP 200 ingestion confirmation, retrying safely across network dropouts.
- **Comprehensive Power Model Documentation**:
  - Added `docs/power-consumption.md` detailing mathematical modeling, measured light sleep benchmarks, and hardware runtime projections.

### Added & Enhanced (Web Dashboard & Worker Backend)
- **Randomized BLE MACs Periodic Drop Fix**:
  - `ble_random_macs` is now tracked, stored, and serialized across 30-minute intervals in `channel_history.h`, resolving cyclical zero-dips in time-series charts.
  - Client-side interpolation in `frontend.ts` and database `ON CONFLICT` preservation for legacy records.
- **Dynamic BLE Heatmap Color Scaling**:
  - Replaced the hard-coded `> 25 devices` saturation ceiling with runtime peak-detection (`dynamicBleMax = Math.max(10, Math.ceil(maxBle / 5) * 5)`).
  - Dynamically computes thresholds across color palettes (Spectrum, Inferno, Viridis, Plasma), providing high-contrast visual distribution for both quiet and dense RF areas.
- **Outlier Detection & Telemetry Cleanup Engine**:
  - Added backend SQL anomaly scanning engine (`db.scanOutliers()`) and dedicated **🛡️ Outliers** tab in Settings & Fleet Management.
  - One-click fleet-wide or per-station scanning with multi-select checkbox deletion and atomic batch purge (`/api/admin/outliers/delete`).
- **Web Serial Flasher & Architecture Selector**:
  - Added interactive hardware target selector to the Web Flasher modal supporting Standard ESP32, ESP32-C3, ESP32-S3, and ESP32-C5.
  - Added dedicated manifests (`manifest-esp32.json`, `manifest-c3.json`, `manifest-s3.json`, `manifest-c5.json` and `-update` variants) for one-click in-browser flashing.
- **Dedicated Station Configuration Modal & Canary Gating**:
  - Added `#editStationModal` dialog with "⚙️ Configure" shortcut button on station header.
  - Added semantic version comparison to gate Canary enrollment on eligible firmware versions with direct controls for description modification and OTA version pinning.
- **Architecture-Aware OTA Streaming Proxy**:
  - Updated `/api/ota` and binary streaming proxy to inspect `board` query parameter and deliver architecture-specific binaries (`esp32`, `esp32c3`, `esp32s3`, `esp32c5`).

---

## [1.1.4] - 2026-11-19

### Added & Enhanced (Canary Release Channel & Fleet Management)
- **Canary Firmware Enrollment & NVS State**:
  - Added persistent `is_canary` flag to `AppConfig` and `AppConfigManager` (`setCanaryTrack`, `isCanaryTrack`) stored in ESP32 NVS.
  - Added "Canary / Beta Release Channel" enrollment checkbox to captive portal setup UI (`captive_portal.h`) and serialized `is_canary` into telemetry cycle payloads.
- **Unified OTA Firmware Update Check & Dual-Verification**:
  - Combined OTA check (`GET /api/ota`) with canary entitlement verification and bidirectional synchronization.
  - Server reports station canary entitlement (`is_canary`) and targeted release channel (`track: "canary" | "stable"`).
  - Firmware automatically synchronizes local NVS `is_canary` preference if updated by administrator in Cloudflare D1.
  - Independent firmware verification safeguard: firmware refuses to flash canary / beta candidate binaries unless device is explicitly enrolled in the canary channel.
  - Enhanced semantic version parsing and comparison in both Cloudflare Worker backend (`worker/src/ota.ts`) and embedded firmware (`ota_manager.h`) to support pre-release tags (e.g. `1.1.4-canary.1`).
- **Dashboard & Admin Visual Indicators**:
  - Displayed prominent amber `CANARY` badge on station header and fleet management overview table when a station is enrolled in canary testing.
  - Added `CANARY_VERSION` environment configuration to `wrangler.toml` enabling independent canary fleet deployments alongside `STABLE_VERSION = "1.1.4"`.

---

## [1.1.3] - 2026-11-19

### Fixed & Optimized (Firmware)
- **Wi-Fi Spectrum Scan Duration**:
  - Corrected `_ramScanDurationMs` in `app_main.h` to record individual scan duration (~4000 ms) instead of cumulatively summing durations across 5 two-minute subcycles (~20,000–25,000 ms) in powered mode.
  - Removed erroneous hardcoded `scan_duration_ms: 26000` from 30-minute promiscuous airtime batches in `channel_history.h`.
- **Bluetooth Scan Count & Discovered Device List**:
  - Increased linear unique device tracking buffer in `BluetoothScanner::scanBle` from 25 to 60 records, resolving fixed 25-device saturation and restoring true RF count accuracy (20–45+ devices).
  - Increased reported device details from 15 to 20 in `BluetoothScanner` and allowed up to 25 detailed records in `_ramBt.ble_devices`.

### Fixed & Enhanced (Worker Backend & CI/CD)
- **Bluetooth Device Retention in D1**:
  - Updated `saveBluetoothTelemetry` in `db.ts` with conditional coalesce logic so that 30-minute aggregate rollup slots (which do not carry individual MAC lists) never overwrite or zero out `devices_json` in `station_latest_bluetooth` or `station_bluetooth_summary`.
  - Added upper-bound validation (`< 15000 ms`) in `telemetry.ts` to prevent anomalous scan times from overwriting `latestScanDuration`.
- **Release Documentation & Flash Sizing**:
  - Enhanced GitHub Actions release workflow (`build-release.yml`) to automatically parse and publish exact Flash memory utilization (bytes and percentage of 1.9 MB OTA partition), dynamic RAM usage, release highlights, and flashing guides in GitHub Releases.

---

## [1.1.2] - 2026-11-19

### Added & Enhanced (Web Dashboard & Worker Backend)
- **Timeframe Selector for Channel Utilisation**:
  - Renamed section to **Channel Utilisation & Spectrum Congestion**.
  - Added timeframe selector pill buttons (`24h`, `48h`, `7d`) filtering measurement history to user-selected duration and formatting X-axis timestamps appropriately (`HH:MM` for 24h, `MM/DD HH:MM` for 48h/7d).
- **7-Day Historical Heatmaps (Wi-Fi Bands & Bluetooth)**:
  - Added collapsible drawer under the main heatmap for the last 7 days partitioned into 48 discrete 30-minute intervals (00:00 to 24:00).
  - Displays two distinct 7x48 heatmaps: **All Wi-Fi Bands** (peak/average airtime %) and **Bluetooth** (unique detected BLE + Classic devices).
  - Interactive cell inspection showing exact date, 30-minute time window, and metrics on hover/click.
- **Dynamic Intensity Color Schemes**:
  - Added heatmap palette selector supporting 4 distinct color schemes:
    - **Spectrum** (Emerald / Amber / Red-Violet / Indigo)
    - **Inferno** (Black / Violet / Warm Orange / Yellow)
    - **Viridis** (Purple / Teal / Vibrant Green / Yellow)
    - **Plasma** (Navy / Magenta / Orange / Bright Yellow)
  - Color palettes dynamically update both 24h/multi-day utilization heatmaps, weekly summary heatmaps, and their respective legend swatches, persisting user choice to `localStorage`.
- **Database & Fleet Reliability**:
  - Applied migration `0011_daily_30min_summaries_and_diagnostics_history.sql` to remote D1 `wifi-mon-db` creating `daily_30min_summaries`.
  - Added defensive table querying and structured error messaging to `/api/admin/overview` and frontend admin loader to prevent UI hanging on database errors.
  - Extended API retention query for channel utilization and Bluetooth metrics from 24 hours to 168 hours (7 days).

---

## [1.1.1] - 2026-11-18

### Fixed & Optimized (Firmware)
- **Bluetooth Scan Heap Exhaustion & OOM Panic Resolution**:
  - Automatically shuts down the Wi-Fi radio (`WiFi.mode(WIFI_OFF)`) and frees scan memory immediately after the Wi-Fi spectrum survey completes, reclaiming >40 KB of internal DRAM for the Bluedroid BLE/Classic stack.
  - Added defensive free heap threshold guards in `BluetoothScanner::scanBle` (min 40 KB) and `BluetoothScanner::scanClassic` (min 35 KB) to eliminate fatal `std::bad_alloc` aborts in crowded 2.4 GHz RF environments.
  - Replaced associative heap containers (`std::map<String, BleDeviceRecord>` and `std::set<String>`) with linear deduplication in `std::vector` and zero-allocation 64-bit integer MAC hashing, eliminating >600 heap allocations and RB-tree node fragmentation per scan.
  - Strictly capped unique tracked BLE devices in scan phase to 25 records.
  - Capped RAM accumulation across 2-minute subcycles in powered mode: `_ramSurvey` capped at 60 APs, `_ramBt.ble_devices` capped at 15, and `_ramBt.classic_devices` capped at 10.
  - Added explicit scoping for Wi-Fi scan results vector in `app_main.h` ensuring deallocation before Bluetooth scanning initiates, and added `shrink_to_fit()` upon 10-minute cycle reset.

### Added & Enhanced (Web Dashboard & Worker Backend)
- **24-Hour Station Reliability Timeline (48 × 30-Minute Interval Bar)**:
  - Interactive 48-segment status bar embedded inside each network card below HTTP latency probes with color-coded failure categorization: healthy (green), HTTP probe timeout (purple), DNS resolution timeout (amber), gateway RTT timeout (orange), DHCP lease timeout (red), association failure (charcoal), or idle (gray).
- **Collapsible Scan Surveys**:
  - Surrounding 2.4 GHz Spectrum Survey and Previously Detected Networks tables are now collapsible with interactive expand/collapse headers, collapsed by default for streamlined viewing.
- **Settings & Fleet Management Console**:
  - Secure administrator suite with HMAC-SHA256 session tokens (`/api/admin/*`) backed by Cloudflare Worker environment secrets.
  - Dynamic D1 database sizing breakdown across all 13 tables with estimated row counts and storage metrics.
  - Station administration: modify node descriptions, toggle Canary OTA release tracks, or pin explicit target versions.
  - Selective historical data cleanup by station and timeframe.
  - 52-week annual activity heatmap (`.cal-*` namespace to avoid style collisions with 24h spectrum heatmaps).

---

## [1.1.0] - 2026-11-17

### Added
- **Firmware (v1.1.0)**: **Power-Aware Measurement Cadence Matrix** (`app_main.h`):
  - **Battery Powered Mode** ($\le 4.20\text{ V}$): Base 10-minute cycle. 13-channel airtime survey and monitored network latency/speed probing are executed every **30 minutes** to eliminate heavy radio drain and extend 18650 LiPo battery lifetime. Latency probes are strictly performed only for networks detected during the Wi-Fi scan survey.
  - **Permanently Powered Mode** ($> 4.20\text{ V}$ / no battery): 2-minute cycle with peak RSSI, max airtime %, and unique Bluetooth devices accumulated in RAM, uploading 10-minute maximums with latency probes run every 10 minutes.
- **Firmware (v1.1.0)**: **In-Memory 24-Hour 48-Slot Revolving Buffer** (`channel_history.h`):
  - Preserves 48 30-minute intervals of 13-channel airtime, unique BLE devices, Classic BT devices, and battery voltage.
  - **Zero Flash Wear When Online**: When internet connectivity and uploads succeed every 10 minutes, zero bytes are written to flash.
  - **Offline Resilience**: Automatically commits the 48-slot history buffer and spool records to raw flash sectors ONLY when offline or when upload attempts fail, transmitting the backlog once connectivity is restored.
- **Backend & Database (v1.1.0)**: **Migration 0011** (`0011_daily_30min_summaries_and_diagnostics_history.sql`):
  - `daily_30min_summaries`: Daily cron job (`00:15 UTC`) aggregates yesterday's 48 30-minute intervals (channel max airtime, unique BLE max, Classic BT max, battery voltage) per active station.
  - `station_network_diagnostics_history`: Records gateway security audits, PMTUD MTU tests, DNS rebind checks, and open ports long-term on first observation. Subsequent entries are inserted **strictly on configuration/audit changes**, ignoring DNS latency fluctuations.
- **Web UI (v1.1.0)**:
  - 24-Hour Spectrum & BLE Heatmap expanded by default.
  - Battery discharge chart expanded by default (for battery-equipped nodes).
  - Web Flasher dual-mode flashing: **Update Firmware Only (Keep Settings & Data)** via `manifest-update.json` and **Clean Install (Full Flash & Partitions)** via `manifest.json`.
  - Added live Bluetooth KPI metrics for Key Vendors (Apple, Microsoft, Samsung) and Device Types (Smartphone, Computer, Beacon).
  - Removed "Previous 24 Hours" device list in favor of real-time active device inspection.
  - Fixed footer styling, font inheritance, and centered flex layout.
- **Documentation**: Added [ADR 0006: Power-Aware Cadence and 30-Minute Aggregation](docs/adr/0006-power-aware-cadence-and-30min-aggregation.md).

---

## [2.0.8 / 1.0.8] - 2026-11-16

### Changed
- **Firmware (v1.0.8)**: Scan-aware intelligent NTP synchronization and early OTA update workflow in `firmware/include/app_main.h`. Cross-references the Wi-Fi scan survey results to connect only to visible monitored networks, or falls back immediately to the backup AP (e.g. "S24") when primary networks are unavailable. Bypasses connection attempts and 15-second timeouts entirely when neither is in the air.
- **Firmware (v1.0.8)**: Streamlined cycle upload workflow in `processCycleUploadAndOta` to connect directly to detected visible uplinks (monitored or backup AP), preventing delays on absent SSIDs.
- **Firmware (v1.0.8)**: Added backup AP failover in `ensureDeviceRegistered()` to allow initial zero-trust device provisioning via backup hotspot if primary monitored networks are unavailable.
- **Backend & OTA (v2.0.8)**: Updated stable production OTA fleet target (`STABLE_VERSION`) to `1.0.8` in `wrangler.toml` and `ota.ts`.
- **Web UI (v2.0.8)**: Updated brand badge and firmware modal installer targets to `v1.0.8 Stable` / `v2.0.8`.
- **Documentation**: Audited `README.md` and related docs, removing outdated `LittleFS` references and aligning architecture diagrams and descriptions with NVS `Preferences` persistence and 192 KB raw partition binary spooling (`raw_spool`).

---

## [2.0.7 / 1.0.7] - 2026-11-16

### Changed
- **Firmware (v1.0.7)**: Redesigned boot and wakeup sequence to eliminate unnecessary 60-second Soft-AP wait on boot and wake from light sleep.
- **Firmware (v1.0.7)**: Cycle immediately starts with a 13-channel promiscuous congestion survey (`ChannelAnalyzer::measureChannels`).
- **Firmware (v1.0.7)**: Dynamic LED visual feedback during channel scanning: LED is solid ON while dwelling on a channel, and blinks OFF for 100 ms when transitioning to the next channel.
- **Firmware (v1.0.7)**: Non-blocking BOOT button monitoring during the 13-channel scan: tapping or holding the BOOT button at any point immediately terminates the scan and launches the Soft-AP captive portal setup. If BOOT is not pressed, the cycle proceeds directly to spectrum survey, diagnostics, and telemetry transmission.

### Added
- **Firmware (v1.0.7)**: Backup Internet Uplink failover capability (configurable, default SSID: "S24", password: "12345678").
- **Firmware (v1.0.7)**: Automatic detection of backup AP in the Wi-Fi scan survey. If monitored primary Wi-Fi networks have no internet connection or fail to upload telemetry, the station automatically connects to the backup hotspot to transmit queued offline telemetry and current cycle data.
- **Setup Web Portal**: Added **Backup Internet Connection** configuration section in the Captive Portal setup UI to enable/disable backup failover and customize backup SSID and password.
- **Web & Backend (v2.0.7)**: Updated stable firmware version to `v1.0.7` across Worker OTA delivery, Web Serial installer modal, and manifest metadata.
- **Web UI (v2.0.7)**: Fixed hover indicator glitch and flickering on Channel 13 and BLE cells by giving `#heatmapHoverInfo` a dedicated, permanently allocated line below the color indicators, preventing text wrapping from shifting the heatmap.
- **Web UI (v2.0.7)**: Added dedicated **Unique BLE Devices** row to the 24-Hour Spectrum Heatmap, mapping detected BLE devices across 48 half-hour slots with density-based color scaling and detailed hover telemetry inspection.
- **Web UI (v2.0.7)**: Added interactive view switch in **Discovered Bluetooth Devices** drawer between **Current Cycle** and **Previous 24 Hours**, displaying historical BLE and Classic Bluetooth devices with "Active" badges and "Last Seen" timestamps.
- **Backend (v2.0.7)**: Added `getRecentBluetoothDevices` database query and API response payload to retrieve all Bluetooth devices discovered over the past 24 hours.
- **Backend (v2.0.7)**: Added unsynced timestamp fallback in `telemetry.ts` (`< 1700000000`) to guarantee nodes connecting via backup APs before NTP sync record valid 24-hour spectrum utilization.
- **Telemetry & UI (v2.0.7)**: Filtered out floating ADC noise (`< 2500 mV`) so AC/USB-powered nodes without batteries (e.g., DevKit V1) no longer display a false 0% battery indicator.
- **Firmware (v1.0.7)**: Added NTP time synchronization upon failover connection to the backup AP.

---

---

## [2.0.6 / 1.0.6] - 2026-11-16

### Added
- **Firmware (v1.0.6)**: 2.4 GHz **Bluetooth Low Energy (BLE)** active scan (3s) and **Bluetooth Classic (BR/EDR)** inquiry scan (3s) integrated into the scheduled 10-minute cycle (`firmware/include/bluetooth_scanner.h`).
- **Firmware (v1.0.6)**: Deep **BLE Advertising Payload Fingerprinting & De-Randomization Algorithm**:
  - Distinguishes address privacy types: IEEE Public, Random Static, Resolvable Private Address (RPA), and Non-Resolvable Private Address.
  - Inspects AD structures to identify Apple iBeacon (`UUID:Major:Minor`), Google Eddystone (`UID:Namespace:Instance`), Apple AirTags / Find My network beacons, and named BLE peripherals.
  - Clusters anonymous randomized RPAs by vendor company ID (Apple `0x004C`, Google `0x00E0`, Microsoft `0x0006`, Samsung `0x0075`), continuity payload sub-type, service UUIDs, and RSSI spatial zones to determine true unique device presence.
- **Firmware (v1.0.6)**: Decodes Classic Bluetooth Class of Device (COD) descriptors into human-readable device classifications (Audio / Headset, Smartphone, Laptop, Peripheral, Wearable).
- **Firmware (v1.0.6)**: Clean dual-radio sequential coordination and controller deinitialization (`BLEDevice::deinit(false)` and `serialBT.end()`), preserving heap and returning radio cleanly to Wi-Fi.
- **Firmware (v1.0.6)**: Spool manager (`spool_manager.h`) raw binary flash partition persistence for Bluetooth cycle summary when offline.
- **Database (Migration 0010)**: Added `station_bluetooth_summary` and `station_latest_bluetooth` tables tracking BLE unique device counts, total MACs, RPA vs Public distributions, category breakdowns, and device JSON.
- **Backend (v2.0.6)**: Cloudflare Worker API endpoints (`/api/station/:id`) return latest Bluetooth scan data and 24-hour historical records. Daily cron maintenance (`cron.ts`) automatically retains 30 days of Bluetooth history.
- **Web (v2.0.6)**: Dedicated **2.4 GHz Bluetooth & BLE Activity** card in Web UIs:
  - Quick KPI summary tiles: Unique BLE Devices, Total Observed MACs, Address Privacy ratio (RPA vs Public), Classic BT Devices, and Device Composition.
  - Interactive 24-Hour Trend Chart (Chart.js) comparing Unique BLE Devices, Randomized MACs, and Classic Bluetooth over time.
  - Collapsible device drawer listing discovered devices with type badges (`BLE` vs `Classic`), address privacy badges (`RPA`, `Public`, `Static`), friendly names, vendor ecosystem, category, and signal RSSI strength bars.
- **Documentation**: Added [ADR 0005: 2.4 GHz Bluetooth Classic & BLE Ingestion with Advertising Payload De-Randomization](docs/adr/0005-bluetooth-ble-spectrum-and-derandomization.md).

---

## [2.0.5 / 1.0.5] - 2026-11-15

### Added
- **Web (v2.0.5)**: Expandable **24-Hour Channel Utilization Heatmap** drawer displaying all 13 channels across 48 half-hour slots (2 boxes per hour) with an adaptive 13-step nuance color scale emphasizing 5%–30% airtime variation and distinctly highlighting outlier spikes (60% and 80%+).
- **Web (v2.0.5)**: Interactive hover inspector banner displaying time interval, airtime %, exact data/mgmt/ctrl frame counts, and active transmitter count per cell.
- **Database (Migration 0009)**: Deduplicated and normalized all BSSIDs to uppercase across `station_discovered_aps`, `measurements`, and `station_latest_measurements`.
- **Worker (v2.0.5)**: Added automatic exclusion of active scan BSSIDs in `getInactiveSurveys` query engine to prevent any casing or timing race conditions from flagging active APs as missing.

### Fixed
- **BSSID Normalization & Ghost Inactive APs**: Resolved case mismatch bug where mixed lowercase/uppercase hex BSSIDs caused identical physical APs to be split and falsely flagged as "absent" / "missing".
  - **Firmware (v1.0.5)**: Enforced uppercase conversion (`item.bssid.toUpperCase()`) in both `WifiScanner` (`wifi_scanner.h`) and `LatencyProber` (`latency_prober.h`).
  - **Backend (v2.0.5)**: Sanitized all incoming BSSIDs with `.trim().toUpperCase()` in `telemetry.ts` and `db.ts`.
  - **Web Frontend (v2.0.5)**: Normalized BSSIDs to uppercase and dynamically deduplicated inactive networks against active scan BSSIDs.

---

## [2.0.4 / 1.0.4] - 2026-11-15

### Added
- **Web (v2.0.4)**: Dynamic 4-bar SVG battery status icon with calculated percentage placed immediately to the left of the online badge in the station banner.
- **Web (v2.0.4)**: Automated battery discharge trend analysis and remaining runtime estimation:
  - `"Running on battery for XXXh (DD days X hours)"`
  - `"Estimated runtime YYYh (DD days Y hours)"`
- **Web (v2.0.4)**: Collapsible battery discharge graph drawer with interactive Chart.js line graph and timeframe selector buttons: **Day (24h)**, **Week (7d)**, and **Month (30d)**.
- **Web (v2.0.4)**: Summary KPI cards: Current Voltage, Battery Level %, Discharge Rate ($\text{mV/h}$), Estimated Runtime, and Voltage Range ($\text{Min} - \text{Max}$).
- **Database (Migration 0008)**: Added `station_battery_history` table (`station_id`, `timestamp`, `battery_mv`) and `battery_mv` column on `measurements` and `station_latest_measurements`.
- **Backend**: Daily cron maintenance (`cron.ts`) automatically prunes expired battery history records older than 30 days.
- **Firmware (v1.0.4)**: Configurable **Power Bank Keep-Alive** workaround: wakes for 500 ms with an active current draw every 20 seconds during light sleep, preventing commercial USB power banks from automatically shutting off between 10-minute cycles.
- **Firmware (v1.0.4)**: Opt-in Power Bank Keep-Alive toggle switch in captive portal setup UI, persisted via NVS (`Preferences`).
- **Firmware (v1.0.4)**: Instant BOOT button wake-up interrupt maintained across all keep-alive sleep sub-intervals.
- **Documentation**: Added [ADR 0004: Automated Fleet OTA Updates, Action Runner Modernization, and Battery Telemetry History](docs/adr/0004-fleet-ota-and-battery-monitoring.md).

### Changed
- **CI/CD**: Modernized GitHub Actions workflows (`build-release.yml` and `deploy-pages.yml`) to Node.js 24 (`actions/checkout@v5`, `actions/setup-python@v6`, `softprops/action-gh-release@v3`).
- **Documentation**: Replaced static hard-coded `1.0.0` version badge in `README.md` with dynamic Shields.io release tracking endpoint.

### Fixed
- **Firmware (v1.0.4)**: Added automatic 1-second retry backoff upon transient HTTPS socket failures (`httpCode < 0`) in `OtaManager::checkForUpdate`, preventing spurious `-1` connection drops during Wi-Fi association.
- **Firmware (v1.0.4)**: Explicitly disabled socket reuse (`http.setReuse(false)`) on ESP32 OTA check client to ensure clean TCP/TLS teardown.

---

## [2.0.3 / 1.0.3] - 2026-11-15

### Added
- **Firmware (v1.0.3)**: 60-second configuration captive portal window launched automatically on every boot/reset with soft-AP `WIFI-Mon-XXXX` at `192.168.4.1`.
- **Firmware (v1.0.3)**: Instant BOOT button press bypass during the 60s boot portal window to proceed directly to measurement cycle.
- **Web (v2.0.3)**: Single consolidated Network Environment & Firewall Diagnostics card with interactive monitored network dropdown selector.

### Changed
- **Web (v2.0.3)**: Connected utilization graph line across missing 30-minute polling gaps using `spanGaps: true`.

---

## [1.1.0 / 1.0.2] - 2026-11-15

### Added
- **Firmware (v1.0.2)**: Daily local network and firewall diagnostics extended across all configured monitored SSIDs sequentially.
- **Web (v1.1.0)**: Station banner box displays running firmware version badge (e.g. `v1.0.2`).
- **Telemetry**: Synchronized station location description from firmware config into backend D1 station records.

---

## [1.0.1] - 2026-11-15

### Added
- **Firmware**: Self-healing boot OTA update check executed immediately upon initial Wi-Fi connection prior to long measurement cycles.

### Fixed
- **Firmware**: Replaced Arduino `WiFiUdp` with thread-safe POSIX BSD sockets (`sys/socket.h`) inside dual-stack DNS probing, eliminating multithreaded lwip core lock assertion crashes.
- **Web**: Fixed embedded JavaScript syntax error affecting GitHub Pages mirror execution; added client-side station routing fallback.

---

## [1.0.0] - 2026-11-15

### Added
- **Firmware**: Station firmware version (`FIRMWARE_VERSION`) transmitted in cycle telemetry payloads.
- **Web**: Station header banner displays version badge; station select dropdown remains clean with station ID and location.

### Fixed
- **Backend**: Resolved station rename token reset bug where station ID changes in captive portal invalidated authentication tokens.

---

## [0.9.0] - 2026-11-15

### Added
- **Firmware**: Unified multi-board firmware into single compiled ESP32 binary (`esp32dev`).
- **Firmware**: Dynamic hardware profiles (LILYGO T18, T8, ESP32 DevKit V1, Custom) selectable via captive portal and saved in NVS (`Preferences`).
- **Firmware**: Partition scheme switched to `min_spiffs.csv`, providing two 1.9 MB application slots (`app0`, `app1`) for dual Over-The-Air (OTA) updates.
- **Firmware**: In-memory-first telemetry transmission to prevent flash wear; zero-flash-wear normal cycles with 192 KB raw partition binary buffer fallback.
- **Firmware**: `OtaManager` client with automated background flash updates.
- **Backend (Migration 0007)**: Added `stations.firmware_version`, `stations.target_version`, `stations.board_type`, `stations.battery_mv`, `stations.is_canary`, and `stations.ota_url`.
- **Backend**: Cloudflare Worker `/api/ota` endpoints supporting fleet defaults and per-station Canary targeting, serving binaries via streaming proxy.
- **CI/CD**: Added `.github/workflows/build-release.yml` automating firmware compilation and asset publishing on version tag pushes.

---

## [0.8.0] - 2026-11-15

### Added
- **Firmware**: 13-channel promiscuous 2.4 GHz spectrum analyzer (`ChannelAnalyzer`) with 2-second dwell per channel running every 30 minutes.
- **Firmware**: Frame classification (Management, Data, Control), 4-bracket RSSI histogram (`<-80`, `-80..-71`, `-70..-61`, `>=-60 dBm`), unique transmitter MAC tallies, and PHY airtime percentage modeling.
- **Firmware**: Full Wi-Fi spectrum scan duration tracking in milliseconds.
- **Database (Migration 0006)**: Added `station_channel_utilization` table and `scan_duration_ms` on measurements and scans.
- **Web**: 24-Hour Channel Utilization & Spectrum Congestion chart with view modes for All Channels Combined, Channels 1/6/11 (Non-Overlapping), and Channels 1–13 Individual.
- **Web**: Optional scan duration overlay curve and 13-channel breakdown table with stacked RSSI distribution bars.

---

## [0.7.0] - 2026-11-15

### Added
- **Firmware**: Automated daily network diagnostics (`LatencyProber::runDailyDiagnostics`):
  - Gateway TCP SYN RTT probe (port 80/443).
  - Dual-stack DNS benchmark comparing IPv4 vs. IPv6 lookup latency.
  - HTTP captive portal canary hijacking detection.
  - Gateway web admin exposure audit and port scanner.
- **Database (Migration 0005)**: Added `station_network_diagnostics` table; added `gateway_ms`, `dns_ipv4_ms`, and `dns_ipv6_ms` to `measurements`.
- **Web**: Expandable Detailed Audit drawer in network cards.

---

## [0.6.0] - 2026-11-15

### Added
- **Database (Migration 0002)**: Optimized storage schema with `station_overview_cache`, `station_latest_scan`, `station_discovered_aps`, and `station_latest_measurements`.
- **Backend**: Two-tier caching (Cloudflare isolate in-memory cache + D1 `station_overview_cache` with 10-minute validity) reducing D1 reads by >90%.
- **Database (Migration 0003 & 0004)**: Dropped legacy `scan_surveys` table; deduplicated measurements and enforced unique constraint on `(station_id, ssid, timestamp)`.

---

## [0.5.0] - 2026-11-14

### Added
- **Web**: Light and Dark mode theme toggle with instant stylesheet transition and `localStorage` persistence.

---

## [0.4.0] - 2026-11-14

### Added
- **Web**: Monitored network latency trend filtering (Combined view vs. individual SSID selection).
- **Web**: 6 individual probe latency cards: Gateway RTT, Cloudflare (1.1.1.1), Google (generate_204), Microsoft (connecttest), Netflix (fast.com), Facebook (connectivity).
- **Web**: Peak 24-hour signal strength and quality indicators for inactive/missing access points.

---

## [0.3.0] - 2026-11-14

### Added
- **Backend & Web**: Previously detected networks tracking for surrounding APs absent from the latest cycle.
- **Firmware**: Improved 802.11g PHY mode and WEP/WPA encryption detection in Wi-Fi scan engine.

---

## [0.2.0] - 2026-11-13

### Added
- **Web**: GitHub Pages automated static client deployment workflow (`deploy-pages.yml`).
- **Web**: Direct station deep-linking (`https://wifi.kreier.workers.dev/:stationId` and `?station=:stationId`).

---

## [0.1.0] - 2026-11-13

### Added
- Initial project architecture and telemetry fleet release.
- Dual-build layout for ESP32 in `firmware/` (PlatformIO and Arduino IDE).
- 10-minute automated measurement cycle with light sleep power management.
- Captive portal bootstrap commissioning via Soft-AP `WIFI-Mon-XXXX`.
- Zero-trust device token registration (`POST /register`) with one-time `MASTER_PHRASE`.
- Cloudflare Worker backend and D1 database initial schema (Migration 0001).
- Basic web dashboard with latency cards and 2.4 GHz spectrum scan survey table.
