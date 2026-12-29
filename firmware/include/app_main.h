#pragma once

#include <Arduino.h>
#include <algorithm>
#include <esp_sleep.h>
#include <esp_system.h>
#include "board_pins.h"
#include "app_state.h"
#include "led_controller.h"
#include "app_config.h"
#include "captive_portal.h"
#include "ntp_sync.h"
#include "wifi_scanner.h"
#include "latency_prober.h"
#include "spool_manager.h"
#include "api_client.h"
#include "channel_analyzer.h"
#include "channel_history.h"
#include "bluetooth_scanner.h"
#include "ieee802154_scanner.h"
#include "matter_mdns_probe.h"
#include "ota_manager.h"

#define MEASUREMENT_INTERVAL_SEC 600 // 10 minutes

// RTC memory survives Deep Sleep wakes (Mode 0)
RTC_DATA_ATTR static uint64_t s_rtcLastDailyCheckEpoch = 0;
RTC_DATA_ATTR static uint64_t s_rtcLastOtaCheckEpoch = 0;
RTC_DATA_ATTR static uint64_t s_rtcLastActiveBleEpoch = 0;
RTC_DATA_ATTR static uint8_t  s_rtcBlePassive10mCount = 0;
RTC_DATA_ATTR static uint32_t s_rtcBatteryCycleCount = 0;
RTC_DATA_ATTR static uint32_t s_rtcBootCount = 0;

static inline const char* resetReasonToString(esp_reset_reason_t r) {
    switch (r) {
        case ESP_RST_POWERON:   return "POWERON";
        case ESP_RST_EXT:       return "EXTERNAL";
        case ESP_RST_SW:        return "SW_RESET";
        case ESP_RST_PANIC:     return "PANIC";
        case ESP_RST_INT_WDT:   return "INT_WDT";
        case ESP_RST_TASK_WDT:  return "TASK_WDT";
        case ESP_RST_WDT:       return "WDT";
        case ESP_RST_DEEPSLEEP: return "DEEPSLEEP";
        case ESP_RST_BROWNOUT:  return "BROWNOUT";
        case ESP_RST_SDIO:      return "SDIO";
        default:                return "UNKNOWN";
    }
}

class AppMain {
public:
    AppMain() : _led(-1), _portal(_configMgr, _led) {}

    void applyLedProfile() {
        _led.setRgbPin(_config.hw.rgb_led_pin);
        _led.setPin(_config.hw.status_led_pin);
        _led.setActiveLow(_config.hw.led_active_low);
        _led.setColor(0, 24, 36);
    }

    void setup() {
        Serial.begin(115200);
        delay(500);

        _configMgr.begin();
        ChannelHistory::instance().begin();
        SpoolManager::begin();

        _configMgr.loadConfig(_config);
        _bootResetReason = resetReasonToString(esp_reset_reason());
        s_rtcBootCount++;

        // Configure LED pin from saved hardware profile
        applyLedProfile();
        _led.begin();
        pinMode(BOOT_BUTTON_PIN, INPUT_PULLUP);

        Serial.println(F("\n========================================"));
        Serial.printf(" kreier/wifi Unified Firmware v%s (%s)\n", FIRMWARE_VERSION, _config.hw.board_name);
        Serial.printf(" Boot #%u | Reset Reason: %s | Region: %s\n",
                      (unsigned)s_rtcBootCount, _bootResetReason.c_str(), _config.country_code);
        Serial.printf(" Target LED: GPIO %d (RGB: %d) | Battery Pin: GPIO %d\n",
                      _config.hw.status_led_pin, _config.hw.rgb_led_pin, _config.hw.battery_pin);
        Serial.printf(" Power Mode: %s\n", powerModeName(_config.power_mode));
        Serial.printf(" Power Bank Keep-Alive: %s\n", _config.powerbank_keepalive ? "ENABLED (120ms Wi-Fi/20s)" : "DISABLED");
        Serial.printf(" Light Sleep (Battery): %s\n", _config.light_sleep_enabled ? "ENABLED" : "DISABLED");
        Serial.printf(" Backup Internet: %s (SSID: %s)\n", _config.backup_enabled ? "ENABLED" : "DISABLED", _config.backup_ssid);
#if defined(BOARD_HAS_PSRAM)
        Serial.printf(" PSRAM: %s (%u KB free)\n", psramFound() ? "ENABLED" : "NONE", (unsigned)(ESP.getFreePsram() / 1024));
#endif
        Serial.println(F("========================================"));

        // If not configured, launch captive portal immediately
        if (!_config.is_configured) {
            Serial.println(F("[Main] Device not configured. Launching setup captive portal (120s window)..."));
            openSetupPortal(120, false);
        }

        // If woken from Deep Sleep by BOOT button, open captive portal immediately
#if defined(CONFIG_IDF_TARGET_ESP32C3) || defined(TARGET_C3_SUPERMINI) || defined(CONFIG_IDF_TARGET_ESP32C5) || defined(TARGET_ESP32C5) || defined(CONFIG_IDF_TARGET_ESP32C6) || defined(TARGET_ESP32C6)
        if (esp_sleep_get_wakeup_cause() == ESP_SLEEP_WAKEUP_GPIO) {
            handleBootWakePortal();
        }
#else
        if (esp_sleep_get_wakeup_cause() == ESP_SLEEP_WAKEUP_EXT0) {
            handleBootWakePortal();
        }
#endif

        // Attempt zero-trust token registration if needed
        ensureDeviceRegistered();
    }

    void loop() {
        uint32_t cycleStartMs = millis();

        // 1. Read battery voltage and determine power mode
        uint16_t batteryMv = BatteryReader::readBatteryMilliVolts(_config.hw);
        bool useDeepSleep = (_config.power_mode == POWER_DEEP_SLEEP_30M);
        bool onBattery = false;
        if (_config.power_mode == POWER_DEEP_SLEEP_30M || _config.power_mode == POWER_LIGHT_SLEEP_10M) {
            onBattery = true;
        } else if (_config.power_mode == POWER_ALWAYS_ON_2M) {
            onBattery = false;
        } else {
            // POWER_AUTO: Automatic switch via battery ADC (<= 4.2V) or Power Bank Keep-Alive
            onBattery = (_config.hw.battery_pin >= 0 && batteryMv > 0 && batteryMv <= 4200) || _config.powerbank_keepalive;
        }

        uint32_t targetIntervalSec = useDeepSleep ? 1800 : (onBattery ? 600 : 120);
        bool is10mBoundary = false;
        bool is30mBoundary = false;

        if (useDeepSleep) {
            is10mBoundary = true;
            is30mBoundary = true;
            Serial.printf("\n>>> [Mode 0: Deep Sleep 30m | Bat: %u mV] Starting 30-Min Cycle #%u <<<\n",
                          batteryMv, (unsigned)s_rtcBatteryCycleCount);
        } else if (onBattery) {
            // Every cycle on battery or power bank is a 10-minute cycle
            is10mBoundary = true;
            is30mBoundary = (s_rtcBatteryCycleCount % 3 == 0);
            if (_config.powerbank_keepalive && (_config.hw.battery_pin < 0 || batteryMv > 4200)) {
                Serial.printf("\n>>> [Power Bank Energy Preserving Mode: Keep-Alive 20s] Starting 10-Min Cycle #%u (30-Min Cadence: %s) <<<\n",
                              (unsigned)s_rtcBatteryCycleCount, is30mBoundary ? "YES" : "NO");
            } else {
                Serial.printf("\n>>> [Mode 1: Battery %u mV] Starting 10-Min Cycle #%u (30-Min Cadence: %s) <<<\n",
                              batteryMv, (unsigned)s_rtcBatteryCycleCount, is30mBoundary ? "YES" : "NO");
            }
        } else if (_isFirstBootCycle) {
            // Cold start / reboot in powered mode: run immediate initial snapshot + NTP + backlog upload
            is10mBoundary = true;
            is30mBoundary = true;
            Serial.printf("\n>>> [Powered Mode: %u mV] Initial Boot Snapshot (Immediate Sync & Upload) <<<\n",
                          batteryMv);
        } else {
            // Powered mode: 2-minute cycle, accumulating into 10-minute interval
            _usbSubcycle++;
            is10mBoundary = (_usbSubcycle >= 5);
            if (is10mBoundary) {
                is30mBoundary = (_powered10mCount % 3 == 0);
            }
            Serial.printf("\n>>> [Powered Mode: %u mV] 2-Min Subcycle %u/5 (10-Min Boundary: %s) <<<\n",
                          batteryMv, (unsigned)_usbSubcycle, is10mBoundary ? "YES" : "NO");
        }

        // 2. Check BOOT button
        if (digitalRead(BOOT_BUTTON_PIN) == LOW && checkBootButtonHold(1500)) {
            Serial.println(F("[Main] BOOT button pressed! Launching setup portal..."));
            openSetupPortal(60);
            return;
        }

        // 3. Promiscuous channel congestion survey (Task 3)
        // On battery/power bank: every 30 minutes with 800ms dwell; Powered: every 2 minutes with 2000ms dwell
        bool shouldScanChannels = onBattery ? is30mBoundary : true;
        std::vector<ChannelUtilizationItem> chanResults;
        if (shouldScanChannels) {
            bool bootPressed = false;
            uint32_t defaultDwell = onBattery ? 800 : 2000;
            uint32_t dwellMs = (_config.dwell_ms_2g > 0) ? _config.dwell_ms_2g : defaultDwell;
            _led.setColor(0, 30, 36);
            chanResults = ChannelAnalyzer::measureChannels(dwellMs, &_led, &bootPressed, _config.country_code, _config.dwell_ms_5g);
            if (bootPressed) {
                Serial.println(F("[Main] BOOT button pressed during channel scan! Launching setup portal..."));
                openSetupPortal(60);
                return;
            }
            accumulateChannels(chanResults);
        } else {
            Serial.println(F("[Main] Skipping channel congestion survey to conserve battery (30-min cadence)."));
        }

        // 4. Wi-Fi scan survey (Task 1)
        // On battery: every 10 min; Powered: every 2 min
        _led.setColor(0, 30, 36);
        _led.setSolid(true);
        uint32_t scanDurationMs = 0;
        {
            std::vector<SurveyItem> scanResults = WifiScanner::performScan(scanDurationMs, _config.country_code);
            _led.setOff();
            _ramScanDurationMs = scanDurationMs; // Record single scan duration (not cumulative sum across subcycles)
            accumulateSurvey(scanResults);
        }

        // 5. Bluetooth 2.4 GHz Scan (Task 2: BLE 4/5 + Sensors & Classic)
        // Passive 10-min scans save battery/airtime; Active scan runs on boot + hourly to enrich SCAN_RSP names & TX Power
        {
            uint64_t nowEpoch = _ntp.getCurrentEpoch();
            bool shouldRunActiveBle = (s_rtcLastActiveBleEpoch == 0) ||
                                      (nowEpoch > 1700000000 && nowEpoch >= s_rtcLastActiveBleEpoch + 3600) ||
                                      (s_rtcBlePassive10mCount >= 6);
            bool runActiveNow = shouldRunActiveBle && (is10mBoundary || s_rtcLastActiveBleEpoch == 0);
            _led.setColor(0, 0, 48);
            _led.setSolid(true);
            BluetoothScanResult btScan = BluetoothScanner::performScan(runActiveNow ? 5 : 4, 2000, runActiveNow);
            _led.setOff();
            accumulateBt(btScan);
            if (runActiveNow) {
                s_rtcLastActiveBleEpoch = (nowEpoch > 1700000000) ? nowEpoch : 1;
                s_rtcBlePassive10mCount = 0;
            } else if (is10mBoundary) {
                s_rtcBlePassive10mCount++;
            }
        }

#if defined(CONFIG_IDF_TARGET_ESP32C6) || defined(TARGET_ESP32C6) || (defined(SOC_IEEE802154_SUPPORTED) && SOC_IEEE802154_SUPPORTED)
        // 6. IEEE 802.15.4 Promiscuous Scan (ESP32-C6: Zigbee & Thread/Matter CH 11-26)
        {
            _led.setColor(36, 0, 44);
            _led.setSolid(true);
            I154CycleTelemetry z154 = Ieee802154Scanner::performScan(onBattery ? 60 : 90);
            _led.setOff();
            accumulate154(z154);
        }
#endif

        // If in powered mode and not yet at 10-minute boundary, wait without hardware sleep
        // so Native USB CDC stays connected and externally powered boards never stall in light sleep.
        if (!onBattery && !is10mBoundary) {
            uint32_t elapsedMs = millis() - cycleStartMs;
            uint32_t sleepMs = 10000;
            if (elapsedMs < (targetIntervalSec * 1000)) {
                sleepMs = (targetIntervalSec * 1000) - elapsedMs;
            }
            if (enterLightSleep(sleepMs, false)) {
                handleBootWakePortal();
            }
            return;
        }

        // =========================================================================
        // 10-MINUTE INTERVAL PROCESSING (Triggered every 10m on battery or powered)
        // =========================================================================

        // Identify visible monitored networks and backup AP from 10-minute accumulated scan
        std::vector<uint8_t> visibleMonitoredIndices;
        for (uint8_t i = 0; i < _config.network_count; i++) {
            for (const auto &item : _ramSurvey) {
                if (item.ssid.length() > 0 && item.ssid == _config.networks[i].ssid) {
                    visibleMonitoredIndices.push_back(i);
                    break;
                }
            }
        }

        // Only treat backup AP as visible when backup failover is explicitly enabled & configured
        bool backupApVisible = false;
        if (_config.backup_enabled && strlen(_config.backup_ssid) > 0) {
            for (const auto &item : _ramSurvey) {
                if (item.ssid == _config.backup_ssid) {
                    backupApVisible = true;
                    break;
                }
            }
            if (backupApVisible) {
                Serial.printf("[Main] Configured backup AP '%s' detected in Wi-Fi scan.\n", _config.backup_ssid);
            }
        }

        // Check NTP time synchronization if needed
        if (_ntp.shouldSync() && (!visibleMonitoredIndices.empty() || backupApVisible)) {
            bool ntpConnected = false;
            for (uint8_t idx : visibleMonitoredIndices) {
                if (connectWifiSpecific(_config.networks[idx].ssid, _config.networks[idx].password, 15000)) {
                    ntpConnected = true;
                    break;
                }
            }
            if (!ntpConnected && backupApVisible) {
                if (connectWifiSpecific(_config.backup_ssid, _config.backup_pass, 15000)) {
                    ntpConnected = true;
                }
            }
            if (ntpConnected) {
                _ntp.syncTime();
                uint64_t ntpEpoch = _ntp.getCurrentEpoch();
                if ((s_rtcLastOtaCheckEpoch == 0 || (ntpEpoch >= s_rtcLastOtaCheckEpoch + 3600)) &&
                    (psramFound() || ESP.getMaxAllocHeap() >= 32768)) {
                    s_rtcLastOtaCheckEpoch = ntpEpoch;
                    bool updating = OtaManager::checkForUpdate(_config.worker_url, _config.station_id,
                                                               FIRMWARE_VERSION, _config.hw,
                                                               &_config.is_canary, &_configMgr);
                    if (updating) return;
                }
                WiFi.disconnect(true);
            }
        }
        uint64_t currentEpoch = _ntp.getCurrentEpoch();

        // Task 4: Connection speed & latencies
        // On battery: every 30m; Powered: every 10m
        // STRICT REQUIREMENT: Only test defined wifi stations that appeared in 1) (visibleMonitoredIndices)
        bool shouldProbeSpeed = onBattery ? is30mBoundary : true;
        std::vector<NetworkMeasurement> measurements;
        std::vector<NetworkDiagnostics> dailyDiags;
        bool shouldRunDaily = (s_rtcLastDailyCheckEpoch == 0 || (currentEpoch > s_rtcLastDailyCheckEpoch + 86400));

        if (shouldProbeSpeed) {
            for (uint8_t idx : visibleMonitoredIndices) {
                Serial.printf("[Main] Probing visible station '%s'...\n", _config.networks[idx].ssid);
                NetworkMeasurement m = LatencyProber::probeNetwork(_config.networks[idx], 15000);
                measurements.push_back(m);

                if (shouldRunDaily && m.status == "connected") {
                    dailyDiags.push_back(LatencyProber::runDailyDiagnostics(_config.networks[idx]));
                }
                delay(200);
            }
            if (shouldRunDaily && !dailyDiags.empty()) {
                s_rtcLastDailyCheckEpoch = currentEpoch;
            }
        } else {
            Serial.println(F("[Main] Skipping station latency probing to conserve battery (30-min cadence)."));
        }
        _led.setOff();

        // Record cycle into 30-minute revolving slot in ChannelHistory buffer (kept in RAM; written to flash only if offline)
        ChannelHistory::instance().recordCycle(_ramChan, _ramBt.ble_unique_devices, _ramBt.ble_random_macs, _ramBt.classic_total, batteryMv, currentEpoch);

        // Package cycle telemetry (move vectors & free RAM accumulators before TLS handshake!)
        CycleTelemetry cycle;
        cycle.station_id = _config.station_id;
        cycle.timestamp = currentEpoch;
        cycle.scan_duration_ms = _ramScanDurationMs;
        cycle.battery_mv = batteryMv;
        cycle.board_type = _config.hw.board_name;
        cycle.reset_reason = _bootResetReason;
        cycle.boot_count = s_rtcBootCount;
        cycle.free_heap = ESP.getFreeHeap();
        cycle.max_alloc_heap = ESP.getMaxAllocHeap();
        cycle.spool_pending = SpoolManager::getRecordCount();
        cycle.country_code = _config.country_code;
        cycle.measurements = std::move(measurements);
        cycle.survey = std::move(_ramSurvey);
        cycle.has_diagnostics = !dailyDiags.empty();
        cycle.diagnostics = std::move(dailyDiags);
        cycle.has_channel_utilization = !_ramChan.empty();
        cycle.channel_utilization = std::move(_ramChan);

        // Bluetooth telemetry
        cycle.has_bluetooth = true;
        cycle.bluetooth.scan_duration_ms = _ramBt.scan_duration_ms;
        cycle.bluetooth.scan_mode = _ramBt.scan_mode;
        cycle.bluetooth.ble_total_packets = _ramBt.ble_total_packets;
        cycle.bluetooth.ble_total_macs = _ramBt.ble_total_macs;
        cycle.bluetooth.ble_unique_devices = _ramBt.ble_unique_devices;
        cycle.bluetooth.ble_random_macs = _ramBt.ble_random_macs;
        cycle.bluetooth.ble_public_macs = _ramBt.ble_public_macs;
        cycle.bluetooth.ble_4_count = _ramBt.ble_4_count;
        cycle.bluetooth.ble_5_count = _ramBt.ble_5_count;
        cycle.bluetooth.ble_sensors = _ramBt.ble_sensors;
        cycle.bluetooth.ble_beacons = _ramBt.ble_beacons;
        cycle.bluetooth.ble_smartphones = _ramBt.ble_smartphones;
        cycle.bluetooth.ble_wearables = _ramBt.ble_wearables;
        cycle.bluetooth.ble_audio = _ramBt.ble_audio;
        cycle.bluetooth.ble_other = _ramBt.ble_other;
        for (auto &bd : _ramBt.ble_devices) {
            BleDeviceTelemetry dt;
            dt.address = std::move(bd.address);
            dt.addr_type = std::move(bd.addr_type);
            dt.name = std::move(bd.name);
            dt.vendor = std::move(bd.vendor);
            dt.category = std::move(bd.category);
            dt.rssi = bd.rssi;
            dt.fingerprint = std::move(bd.fingerprint);
            dt.ble_ver = std::move(bd.ble_ver);
            dt.pdu = std::move(bd.pdu);
            dt.phy = std::move(bd.phy);
            dt.plen = bd.plen;
            dt.tx_power = bd.tx_power;
            dt.svc_uuid = std::move(bd.svc_uuid);
            dt.has_temp = bd.has_temp;
            dt.temp_c = bd.temp_c;
            dt.has_hum = bd.has_hum;
            dt.humidity = bd.humidity;
            dt.has_batt = bd.has_batt;
            dt.battery = bd.battery;
            dt.sensor_text = std::move(bd.sensor_text);
            cycle.bluetooth.ble_devices.push_back(std::move(dt));
        }
        cycle.bluetooth.classic_total = _ramBt.classic_total;
        for (auto &cd : _ramBt.classic_devices) {
            ClassicBtDeviceTelemetry ct;
            ct.address = std::move(cd.address);
            ct.name = std::move(cd.name);
            ct.cod = cd.cod;
            ct.dev_class = std::move(cd.dev_class);
            ct.rssi = cd.rssi;
            cycle.bluetooth.classic_devices.push_back(std::move(ct));
        }

#if defined(CONFIG_IDF_TARGET_ESP32C6) || defined(TARGET_ESP32C6) || (defined(SOC_IEEE802154_SUPPORTED) && SOC_IEEE802154_SUPPORTED)
        if (_hasRam154) {
            cycle.has_ieee802154 = true;
            cycle.ieee802154 = std::move(_ram154);
        }
#endif

        // Release RAM accumulators BEFORE opening TLS connections to maximize contiguous heap
        clearRamAccumulators();

        // Upload Attempt every 10 minutes if monitored networks or configured backup AP visible
        bool uploadCandidate = (!visibleMonitoredIndices.empty() || backupApVisible);
        bool uploadSuccess = false;
        bool needRestartAfterBtRelease = false;
        if (uploadCandidate) {
            uploadSuccess = processCycleUploadAndOta(cycle, currentEpoch, visibleMonitoredIndices, backupApVisible, needRestartAfterBtRelease);
        } else {
            Serial.println(F("[Main] No monitored networks or backup AP visible; skipping Wi-Fi connect to preserve battery."));
        }

        // Flash persistence ONLY if upload failed/impossible and at 30-minute boundary (BEFORE any BT-release restart!)
        if (!uploadSuccess) {
            if (is30mBoundary) {
                Serial.println(F("[Main] Offline / Upload not possible: Persisting 30-min consolidated history slot to flash ring buffer."));
                ChannelHistory::instance().saveToFlash();
                SpoolManager::appendCycle(cycle);
            } else {
                Serial.println(F("[Main] Offline / Upload not possible: Accumulating intermediate metrics in RAM until 30-min boundary to preserve flash & battery."));
            }
        }

        // Reset 10-minute RAM accumulators
        clearRamAccumulators();

        if (onBattery) {
            s_rtcBatteryCycleCount++;
        } else {
            _usbSubcycle = 0;
            if (!_isFirstBootCycle) {
                _powered10mCount++;
            }
            _isFirstBootCycle = false;
        }

        // Calculate sleep duration and enter Deep Sleep (Mode 0) or Light Sleep / Active Wait
        uint32_t elapsedMs = millis() - cycleStartMs;
        uint32_t sleepMs = 10000;
        if (elapsedMs < (targetIntervalSec * 1000)) {
            sleepMs = (targetIntervalSec * 1000) - elapsedMs;
        }

        if (_config.power_mode == POWER_DEEP_SLEEP_30M) {
            // Deep Sleep already resets RAM and BT controller on wake — never restart before sleeping!
            enterDeepSleep(sleepMs);
        } else {
            bool wokeByBoot = enterLightSleep(sleepMs, onBattery && _config.light_sleep_enabled);
            if (wokeByBoot) {
                handleBootWakePortal();
            } else if (needRestartAfterBtRelease) {
                // Only restart to restore BT controller memory AFTER the scheduled sleep window completes
                Serial.println(F("[Main] Restarting after sleep window to restore Bluetooth controller memory..."));
                delay(150);
                ESP.restart();
            }
        }
    }

private:
    void handleBootWakePortal() {
        Serial.println(F("[Main] Woken up by BOOT button!"));
        if (checkBootButtonHold(2500)) {
            Serial.println(F("[Main] BOOT button held! Launching captive portal..."));
            openSetupPortal(60);
        }
    }
    void openSetupPortal(uint32_t timeoutSec, bool registerAfter = true) {
        _led.setColor(40, 18, 0);
        _portal.startPortal(_config, timeoutSec);
        _configMgr.loadConfig(_config);
        applyLedProfile();
        _configDirtyToReport = true;
        if (registerAfter) {
            ensureDeviceRegistered();
        }
    }

    template <typename Vec>
    static void releaseVector(Vec &v) {
        Vec().swap(v);
    }

    void clearRamAccumulators() {
        releaseVector(_ramSurvey);
        _ramScanDurationMs = 0;
        releaseVector(_ramChan);
        _ramBt = BluetoothScanResult();
#if defined(CONFIG_IDF_TARGET_ESP32C6) || defined(TARGET_ESP32C6) || (defined(SOC_IEEE802154_SUPPORTED) && SOC_IEEE802154_SUPPORTED)
        _ram154 = I154CycleTelemetry();
        _hasRam154 = false;
#endif
    }

    void accumulateSurvey(const std::vector<SurveyItem> &scanResults) {
        for (const auto &item : scanResults) {
            bool found = false;
            for (auto &existing : _ramSurvey) {
                if ((existing.bssid.length() > 0 && existing.bssid == item.bssid) ||
                    (existing.bssid.isEmpty() && existing.ssid == item.ssid)) {
                    if (item.rssi > existing.rssi) {
                        existing.rssi = item.rssi;
                        existing.quality = item.quality;
                    }
                    found = true;
                    break;
                }
            }
            if (!found && _ramSurvey.size() < 75) {
#if defined(SOC_WIFI_SUPPORT_5G) && SOC_WIFI_SUPPORT_5G
                if (item.channel <= 14) {
                    size_t count2g = 0;
                    for (const auto &s : _ramSurvey) {
                        if (s.channel <= 14) count2g++;
                    }
                    if (count2g < 50) {
                        _ramSurvey.push_back(item);
                    }
                } else {
                    _ramSurvey.push_back(item);
                }
#else
                if (_ramSurvey.size() < 60) {
                    _ramSurvey.push_back(item);
                }
#endif
            }
        }
    }

    void accumulateBt(const BluetoothScanResult &bt) {
        _ramBt.scan_duration_ms += bt.scan_duration_ms;
        if (bt.scan_mode == "active") _ramBt.scan_mode = "active";
        _ramBt.ble_total_packets += bt.ble_total_packets;
        if (bt.ble_total_macs > _ramBt.ble_total_macs) _ramBt.ble_total_macs = bt.ble_total_macs;
        if (bt.ble_unique_devices > _ramBt.ble_unique_devices) _ramBt.ble_unique_devices = bt.ble_unique_devices;
        if (bt.ble_random_macs > _ramBt.ble_random_macs) _ramBt.ble_random_macs = bt.ble_random_macs;
        if (bt.ble_public_macs > _ramBt.ble_public_macs) _ramBt.ble_public_macs = bt.ble_public_macs;
        if (bt.ble_4_count > _ramBt.ble_4_count) _ramBt.ble_4_count = bt.ble_4_count;
        if (bt.ble_5_count > _ramBt.ble_5_count) _ramBt.ble_5_count = bt.ble_5_count;
        if (bt.ble_sensors > _ramBt.ble_sensors) _ramBt.ble_sensors = bt.ble_sensors;
        if (bt.ble_beacons > _ramBt.ble_beacons) _ramBt.ble_beacons = bt.ble_beacons;
        if (bt.ble_smartphones > _ramBt.ble_smartphones) _ramBt.ble_smartphones = bt.ble_smartphones;
        if (bt.ble_wearables > _ramBt.ble_wearables) _ramBt.ble_wearables = bt.ble_wearables;
        if (bt.ble_audio > _ramBt.ble_audio) _ramBt.ble_audio = bt.ble_audio;
        if (bt.ble_other > _ramBt.ble_other) _ramBt.ble_other = bt.ble_other;
        if (bt.classic_total > _ramBt.classic_total) _ramBt.classic_total = bt.classic_total;

        for (const auto &dev : bt.ble_devices) {
            bool found = false;
            for (auto &existing : _ramBt.ble_devices) {
                if (existing.address == dev.address || (!existing.fingerprint.isEmpty() && existing.fingerprint == dev.fingerprint)) {
                    if (dev.rssi > existing.rssi) existing.rssi = dev.rssi;
                    if (existing.name.isEmpty() && !dev.name.isEmpty()) existing.name = dev.name;
                    if (existing.tx_power == 127 && dev.tx_power != 127) existing.tx_power = dev.tx_power;
                    if (existing.svc_uuid.isEmpty() && !dev.svc_uuid.isEmpty()) existing.svc_uuid = dev.svc_uuid;
                    if (dev.has_temp) { existing.has_temp = true; existing.temp_c = dev.temp_c; }
                    if (dev.has_hum) { existing.has_hum = true; existing.humidity = dev.humidity; }
                    if (dev.has_batt) { existing.has_batt = true; existing.battery = dev.battery; }
                    if (!dev.sensor_text.isEmpty()) existing.sensor_text = dev.sensor_text;
                    if (dev.ble_ver == "BLE 5.x") {
                        existing.ble_ver = dev.ble_ver;
                        existing.pdu = dev.pdu;
                        existing.phy = dev.phy;
                    }
                    if (dev.plen > existing.plen) existing.plen = dev.plen;
                    found = true;
                    break;
                }
            }
            if (!found && _ramBt.ble_devices.size() < 60) {
                _ramBt.ble_devices.push_back(dev);
            }
        }

        for (const auto &cdev : bt.classic_devices) {
            bool found = false;
            for (auto &existing : _ramBt.classic_devices) {
                if (existing.address == cdev.address) {
                    if (cdev.rssi > existing.rssi) existing.rssi = cdev.rssi;
                    if (existing.name.isEmpty() && !cdev.name.isEmpty()) existing.name = cdev.name;
                    found = true;
                    break;
                }
            }
            if (!found && _ramBt.classic_devices.size() < 10) {
                _ramBt.classic_devices.push_back(cdev);
            }
        }
    }

#if defined(CONFIG_IDF_TARGET_ESP32C6) || defined(TARGET_ESP32C6) || (defined(SOC_IEEE802154_SUPPORTED) && SOC_IEEE802154_SUPPORTED)
    void accumulate154(const I154CycleTelemetry &z154) {
        _hasRam154 = true;
        _ram154.scan_duration_ms += z154.scan_duration_ms;
        _ram154.total_packets += z154.total_packets;
        for (int i = 0; i < 16; i++) {
            _ram154.channels_154[i] += z154.channels_154[i];
        }
        for (const auto &nd : z154.nodes) {
            bool found = false;
            for (auto &ex : _ram154.nodes) {
                if (ex.ch == nd.ch && ex.proto == nd.proto && ex.pan == nd.pan && ex.src == nd.src) {
                    ex.pkts += nd.pkts;
                    if (nd.rssi > ex.rssi) ex.rssi = nd.rssi;
                    ex.lqi = nd.lqi;
                    ex.type_label = nd.type_label;
                    found = true;
                    break;
                }
            }
            if (!found && _ram154.nodes.size() < 24) {
                _ram154.nodes.push_back(nd);
            }
        }
        _ram154.zigbee_count = 0;
        _ram154.thread_count = 0;
        for (const auto &nd : _ram154.nodes) {
            if (nd.proto == "Zigbee") _ram154.zigbee_count++;
            else _ram154.thread_count++;
        }
    }
#endif

    void accumulateChannels(const std::vector<ChannelUtilizationItem> &items) {
        if (_ramChan.empty()) {
            _ramChan = items;
            return;
        }
        for (const auto &it : items) {
            bool found = false;
            for (auto &existing : _ramChan) {
                if (existing.channel == it.channel) {
                    if (it.airtime_pct > existing.airtime_pct) existing.airtime_pct = it.airtime_pct;
                    if (it.unique_transmitters > existing.unique_transmitters) existing.unique_transmitters = it.unique_transmitters;
                    if (it.mgmt_frames > existing.mgmt_frames) existing.mgmt_frames = it.mgmt_frames;
                    if (it.data_frames > existing.data_frames) existing.data_frames = it.data_frames;
                    if (it.ctrl_frames > existing.ctrl_frames) existing.ctrl_frames = it.ctrl_frames;
                    for (int h = 0; h < 4; h++) {
                        if (it.rssi_hist[h] > existing.rssi_hist[h]) existing.rssi_hist[h] = it.rssi_hist[h];
                    }
                    found = true;
                    break;
                }
            }
            if (!found) {
                _ramChan.push_back(it);
            }
        }
    }

    bool processCycleUploadAndOta(CycleTelemetry &cycle, uint64_t currentEpoch,
                                  const std::vector<uint8_t> &visibleMonitoredIndices,
                                  bool backupApVisible, bool &outBtMemReleased) {
        bool uploadSuccess = false;
        bool btMemReleased = false;
        outBtMemReleased = false;

        // Lambda to execute upload and OTA check once connected to an AP
        auto doUpload = [&](const char *apName) -> bool {
            if (!psramFound() && ESP.getMaxAllocHeap() < 24576 && !btMemReleased) {
                Serial.printf("[Main] Low contiguous heap (free=%u, maxAlloc=%u); releasing BT controller memory...\n",
                              (unsigned)ESP.getFreeHeap(), (unsigned)ESP.getMaxAllocHeap());
                BluetoothScanner::releaseControllerMemory();
                btMemReleased = true;
                delay(50);
            }

            if (!_configMgr.hasDeviceToken()) {
                ensureDeviceRegistered();
            }

            if (!_configMgr.hasDeviceToken()) {
                return false;
            }

            String token = _configMgr.getDeviceToken();

            // 1. Transmit current cycle first, freeing each heavy vector immediately to maximize contiguous heap
            TelemetryResponseFlags respFlags;
            bool ok = false;
            bool usedSplitCore = false;
            auto tryUploadCore = [&]() -> bool {
                usedSplitCore = (!psramFound() || ESP.getMaxAllocHeap() < 32768);
                if (!usedSplitCore) {
                    String corePayload = serializeCycleJson(cycle, true, false, false, false, true, true);
                    return ApiClient::uploadTelemetry(_config.worker_url, token, corePayload, &respFlags);
                }
                String measPayload = serializeCycleJson(cycle, true, false, false, false, false, false);
                return ApiClient::uploadTelemetry(_config.worker_url, token, measPayload, &respFlags);
            };

            ok = tryUploadCore();
            if (!ok && !psramFound() && !btMemReleased) {
                Serial.printf("[Main] TLS upload failed (free=%u, maxAlloc=%u); releasing BT controller memory and retrying...\n",
                              (unsigned)ESP.getFreeHeap(), (unsigned)ESP.getMaxAllocHeap());
                BluetoothScanner::releaseControllerMemory();
                btMemReleased = true;
                delay(50);
                Serial.printf("[Main] Heap after BT release: free=%u, maxAlloc=%u\n",
                              (unsigned)ESP.getFreeHeap(), (unsigned)ESP.getMaxAllocHeap());
                ok = tryUploadCore();
            }

            bool chanOk = true;
            bool btOk = true;
            if (ok && usedSplitCore) {
                releaseVector(cycle.measurements);
                if (cycle.has_channel_utilization && !cycle.channel_utilization.empty()) {
                    String chanPayload = serializeCycleJson(cycle, false, false, false, false, true, false);
                    chanOk = ApiClient::uploadTelemetry(_config.worker_url, token, chanPayload);
                    releaseVector(cycle.channel_utilization);
                }
                if (cycle.has_bluetooth) {
                    if ((!psramFound() || ESP.getMaxAllocHeap() < 49152) && cycle.bluetooth.ble_devices.size() > 25) {
                        std::sort(cycle.bluetooth.ble_devices.begin(), cycle.bluetooth.ble_devices.end(),
                                  [](const BleDeviceTelemetry &a, const BleDeviceTelemetry &b) {
                                      bool aSens = (a.has_temp || a.has_hum || a.category == "sensor");
                                      bool bSens = (b.has_temp || b.has_hum || b.category == "sensor");
                                      if (aSens != bSens) return aSens > bSens;
                                      return a.rssi > b.rssi;
                                  });
                        cycle.bluetooth.ble_devices.resize(25);
                    }
                    String btPayload = serializeCycleJson(cycle, false, false, false, false, false, true);
                    btOk = ApiClient::uploadTelemetry(_config.worker_url, token, btPayload);
                    releaseVector(cycle.bluetooth.ble_devices);
                    releaseVector(cycle.bluetooth.classic_devices);
                }
            }

            auto uploadPart = [&](bool sur, bool diag, bool rad) -> bool {
                String p = serializeCycleJson(cycle, false, sur, diag, rad);
                return ApiClient::uploadTelemetry(_config.worker_url, token, p);
            };
            if (ok) {
                releaseVector(cycle.measurements);
                releaseVector(cycle.channel_utilization);
                releaseVector(cycle.bluetooth.ble_devices);
                releaseVector(cycle.bluetooth.classic_devices);

                // Only mark ChannelHistory slot transmitted if channel & BT uploads succeeded
                if (chanOk && btOk) {
                    ChannelHistory::instance().markSlotTransmitted(cycle.timestamp > 1700000000 ? cycle.timestamp : currentEpoch);
                } else {
                    Serial.printf("[Main] Partial split upload (chanOk=%d, btOk=%d); retaining slot in ChannelHistory.\n",
                                  chanOk ? 1 : 0, btOk ? 1 : 0);
                }
                if (!cycle.survey.empty()) {
                    if ((!psramFound() || ESP.getMaxAllocHeap() < 49152) && cycle.survey.size() > 30) {
                        // Reserve up to 12 slots for 5 GHz APs so dense 2.4 GHz APs never evict weaker 5 GHz APs
                        std::vector<SurveyItem> s2g, s5g;
                        for (auto &it : cycle.survey) {
                            if (it.channel > 14) s5g.push_back(std::move(it));
                            else s2g.push_back(std::move(it));
                        }
                        auto byRssiDesc = [](const SurveyItem &a, const SurveyItem &b) { return a.rssi > b.rssi; };
                        std::sort(s2g.begin(), s2g.end(), byRssiDesc);
                        std::sort(s5g.begin(), s5g.end(), byRssiDesc);
                        size_t keep5 = std::min((size_t)12, s5g.size());
                        size_t keep2 = std::min((size_t)30 - keep5, s2g.size());
                        if (keep5 + keep2 < 30 && s5g.size() > keep5) {
                            keep5 = std::min(s5g.size(), (size_t)30 - keep2);
                        }
                        std::vector<SurveyItem> merged;
                        merged.reserve(keep2 + keep5);
                        for (size_t i = 0; i < keep2; i++) merged.push_back(std::move(s2g[i]));
                        for (size_t i = 0; i < keep5; i++) merged.push_back(std::move(s5g[i]));
                        cycle.survey = std::move(merged);
                    }
                    uploadPart(true, false, false);
                    releaseVector(cycle.survey);
                }
                if (cycle.has_diagnostics && !cycle.diagnostics.empty()) {
                    uploadPart(false, true, false);
                    releaseVector(cycle.diagnostics);
                }
#if defined(CONFIG_IDF_TARGET_ESP32C6) || defined(TARGET_ESP32C6) || (defined(SOC_IEEE802154_SUPPORTED) && SOC_IEEE802154_SUPPORTED)
                bool hasRadio154 = cycle.has_ieee802154 || !cycle.matter_mdns.empty();
#else
                bool hasRadio154 = !cycle.matter_mdns.empty();
#endif
                if (hasRadio154) {
                    uploadPart(false, false, true);
                }
                Serial.printf("[Main] Telemetry uploaded directly from RAM via '%s'.\n", apName);

                // 2. Encrypted Remote Config Sync (piggybacked on telemetry response)
                if (respFlags.config_changed) {
                    int appliedVer = 0;
                    if (ApiClient::fetchPendingConfig(_config.worker_url, token, _config, _configMgr, appliedVer)) {
                        if (ApiClient::reportStationConfig(_config.worker_url, token, _config, "ack", appliedVer)) {
                            _configDirtyToReport = false;
                        }
                    }
                } else if (respFlags.config_report_needed || _configDirtyToReport) {
                    if (ApiClient::reportStationConfig(_config.worker_url, token, _config, "report", 0)) {
                        _configDirtyToReport = false;
                    }
                }

                // 3. Submit un-transmitted 30-minute channel utilization history & flash spool backlog (after RAM vectors freed)
                ChannelHistory::instance().calibrateTimestamps(currentEpoch);
                ChannelHistory::instance().submitPendingHistory(_config.worker_url, token, _config.station_id);

                if (SpoolManager::hasPendingData()) {
                    Serial.printf("[Main] Found %u pending offline records in flash spool. Uploading backlog in chunks...\n",
                                  (unsigned)SpoolManager::getRecordCount());
                    const size_t batchLimit = (!psramFound() || ESP.getMaxAllocHeap() < 49152) ? 1 :
#if defined(SOC_WIFI_SUPPORT_5G) && SOC_WIFI_SUPPORT_5G
                        3;
#else
                        8;
#endif
                    while (SpoolManager::hasPendingData()) {
                        uint32_t nextOffset = 0;
                        uint32_t batchCount = 0;
                        String spooledBatch = SpoolManager::readNextBatchJson(_config.station_id, batchLimit, nextOffset, batchCount);
                        if (batchCount == 0 || spooledBatch.length() <= 2) break;

                        Serial.printf("[Main] Uploading backlog chunk (%u records, remaining: %u)...\n",
                                      (unsigned)batchCount, (unsigned)SpoolManager::getRecordCount());
                        if (ApiClient::uploadTelemetry(_config.worker_url, token, spooledBatch)) {
                            SpoolManager::confirmBatchUploaded(nextOffset, batchCount);
                            Serial.printf("[Main] Chunk of %u records uploaded successfully.\n", (unsigned)batchCount);
                            delay(50);
                        } else {
                            Serial.println(F("[Main] Backlog chunk upload failed; will retry remaining data on next cycle."));
                            break;
                        }
                    }
                }

                // 4. Check for OTA firmware updates once telemetry heap is freed
                if (s_rtcLastOtaCheckEpoch == 0 || (currentEpoch >= s_rtcLastOtaCheckEpoch + 3600)) {
                    s_rtcLastOtaCheckEpoch = currentEpoch;
                    OtaManager::checkForUpdate(_config.worker_url, _config.station_id,
                                               FIRMWARE_VERSION, _config.hw,
                                               &_config.is_canary, &_configMgr);
                }
            } else {
                Serial.printf("[Main] Upload failed via '%s' (freeHeap=%u, maxAlloc=%u).\n",
                              apName, (unsigned)ESP.getFreeHeap(), (unsigned)ESP.getMaxAllocHeap());
            }
            return ok;
        };

        // 1. Try visible monitored networks first
        for (uint8_t idx : visibleMonitoredIndices) {
            if (connectWifiSpecific(_config.networks[idx].ssid, _config.networks[idx].password, 15000)) {
                if (cycle.matter_mdns.empty()) {
                    cycle.matter_mdns = MatterMdnsProbe::discover(350);
                }
                uploadSuccess = doUpload(_config.networks[idx].ssid);
                WiFi.disconnect(true);
                if (uploadSuccess) break;
            }
        }

        // 2. Failover: If upload failed and backup AP is enabled and was seen in the scan
        if (!uploadSuccess && _config.backup_enabled && backupApVisible && strlen(_config.backup_ssid) > 0) {
            Serial.printf("[Main] Monitored networks unavailable or without internet. Attempting failover to backup AP '%s'...\n",
                          _config.backup_ssid);

            if (connectWifiSpecific(_config.backup_ssid, _config.backup_pass, 15000)) {
                Serial.printf("[Main] Connected to backup AP '%s'! Uploading telemetry...\n", _config.backup_ssid);

                if (_ntp.shouldSync()) {
                    _ntp.syncTime();
                    cycle.timestamp = _ntp.getCurrentEpoch();
                }
                if (cycle.matter_mdns.empty()) {
                    cycle.matter_mdns = MatterMdnsProbe::discover(350);
                }

                uploadSuccess = doUpload(_config.backup_ssid);
                WiFi.disconnect(true);
            } else {
                Serial.printf("[Main] Failed to connect to backup AP '%s'.\n", _config.backup_ssid);
            }
        }

        // 3. Fallback: If no visible networks succeeded and backup AP was not visible, attempt blind connect fallback (e.g. hidden SSID)
        if (!uploadSuccess && visibleMonitoredIndices.empty() && _config.network_count > 0 && !backupApVisible) {
            Serial.println(F("[Main] No visible networks detected; attempting blind connect fallback..."));
            for (uint8_t i = 0; i < _config.network_count; i++) {
                if (connectWifiSpecific(_config.networks[i].ssid, _config.networks[i].password, 10000)) {
                    if (cycle.matter_mdns.empty()) {
                        cycle.matter_mdns = MatterMdnsProbe::discover(350);
                    }
                    uploadSuccess = doUpload(_config.networks[i].ssid);
                    WiFi.disconnect(true);
                    if (uploadSuccess) break;
                }
            }
        }

        outBtMemReleased = btMemReleased;
        return uploadSuccess;
    }

    String serializeCycleJson(const CycleTelemetry &cycle, bool includeCore = true,
                              bool includeSurvey = true, bool includeDiag = true,
                              bool includeRadio154 = true, bool includeChan = true,
                              bool includeBt = true) {
        JsonDocument doc;
        doc["station_id"] = cycle.station_id;
        doc["timestamp"] = cycle.timestamp;
        doc["scan_duration_ms"] = cycle.scan_duration_ms;
        if (includeCore && cycle.battery_mv > 0) doc["battery_mv"] = cycle.battery_mv;
        doc["board_type"] = cycle.board_type;
        doc["firmware_version"] = FIRMWARE_VERSION;
        if (includeCore) {
            doc["is_canary"] = _config.is_canary;
            if (strlen(_config.station_desc) > 0) doc["description"] = _config.station_desc;
            if (!cycle.reset_reason.isEmpty()) doc["reset_reason"] = cycle.reset_reason;
            doc["boot_count"] = cycle.boot_count;
            doc["free_heap"] = cycle.free_heap;
            doc["max_alloc_heap"] = cycle.max_alloc_heap;
            doc["spool_pending"] = cycle.spool_pending;
            doc["country_code"] = cycle.country_code;
        }

        if (includeCore && !cycle.measurements.empty()) {
            JsonArray arrNet = doc["networks"].to<JsonArray>();
            for (const auto &net : cycle.measurements) {
                JsonObject o = arrNet.add<JsonObject>();
                o["ssid"] = net.ssid;
                o["bssid"] = net.bssid;
                o["channel"] = net.channel;
                if (net.rssi < 0) o["rssi"] = net.rssi;
                o["assoc_ms"] = net.assoc_ms;
                o["dhcp_ms"] = net.dhcp_ms;
                o["gateway_ms"] = net.gateway_ms;
                o["dns_ipv4_ms"] = net.dns_ipv4_ms;
                o["dns_ipv6_ms"] = net.dns_ipv6_ms;
                o["captive_detected"] = net.captive_detected;

                JsonObject lat = o["http_latencies"].to<JsonObject>();
                lat["google"] = net.google_ms;
                lat["cloudflare"] = net.cloudflare_ms;
                lat["microsoft"] = net.microsoft_ms;
                lat["facebook"] = net.facebook_ms;
                lat["netflix"] = net.netflix_ms;
                lat["apple"] = net.apple_ms;

                o["status"] = net.status;
            }
        }

        if (includeSurvey && !cycle.survey.empty()) {
            JsonArray arrSurvey = doc["scan_survey"].to<JsonArray>();
            for (const auto &item : cycle.survey) {
                JsonObject s = arrSurvey.add<JsonObject>();
                s["ssid"] = item.ssid;
                s["bssid"] = item.bssid;
                s["rssi"] = item.rssi;
                s["quality"] = item.quality;
                s["encryption"] = item.encryption;
                s["phy_mode"] = item.phy_mode;
                s["channel"] = item.channel;
                s["band"] = item.band;
            }
        }

        if (includeDiag && cycle.has_diagnostics && !cycle.diagnostics.empty()) {
            JsonArray arrDiag = doc["diagnostics"].to<JsonArray>();
            for (const auto &dItem : cycle.diagnostics) {
                JsonObject d = arrDiag.add<JsonObject>();
                d["ssid"] = dItem.ssid;
                d["gateway_ip"] = dItem.gateway_ip;
                d["gateway_vendor"] = dItem.gateway_vendor;
                d["web_exposed"] = dItem.web_exposed;
                d["login_url"] = dItem.login_url;
                d["https_redirect"] = dItem.https_redirect;
                d["mtu_1500_ok"] = dItem.mtu_1500_ok;
                d["mtu_1492_ok"] = dItem.mtu_1492_ok;
                d["mtu_1420_ok"] = dItem.mtu_1420_ok;
                d["dns_ipv4_ms"] = dItem.dns_ipv4_ms;
                d["dns_ipv6_ms"] = dItem.dns_ipv6_ms;
                d["dns_ipv6_timeout"] = dItem.dns_ipv6_timeout;
                d["dns_rebind_blocked"] = dItem.dns_rebind_blocked;
                d["captive_portal_detected"] = dItem.captive_portal_detected;
                d["open_ports"] = dItem.open_ports;
                d["details_json"] = dItem.details_json;
            }
        }

        if (includeChan && cycle.has_channel_utilization) {
            JsonArray arrChan = doc["channel_utilization"].to<JsonArray>();
            for (const auto &item : cycle.channel_utilization) {
                JsonObject co = arrChan.add<JsonObject>();
                co["channel"] = item.channel;
                co["mgmt_frames"] = item.mgmt_frames;
                co["data_frames"] = item.data_frames;
                co["ctrl_frames"] = item.ctrl_frames;
                JsonArray rh = co["rssi_hist"].to<JsonArray>();
                rh.add(item.rssi_hist[0]);
                rh.add(item.rssi_hist[1]);
                rh.add(item.rssi_hist[2]);
                rh.add(item.rssi_hist[3]);
                co["unique_transmitters"] = item.unique_transmitters;
                co["airtime_pct"] = round(item.airtime_pct * 10.0f) / 10.0f;
            }
        }

        if (includeBt && cycle.has_bluetooth) {
            JsonObject bt = doc["bluetooth"].to<JsonObject>();
            bt["scan_duration_ms"] = cycle.bluetooth.scan_duration_ms;
            bt["scan_mode"] = cycle.bluetooth.scan_mode;
            bt["ble_total_packets"] = cycle.bluetooth.ble_total_packets;
            bt["ble_total_macs"] = cycle.bluetooth.ble_total_macs;
            bt["ble_unique_devices"] = cycle.bluetooth.ble_unique_devices;
            bt["ble_random_macs"] = cycle.bluetooth.ble_random_macs;
            bt["ble_public_macs"] = cycle.bluetooth.ble_public_macs;
            bt["ble_4_count"] = cycle.bluetooth.ble_4_count;
            bt["ble_5_count"] = cycle.bluetooth.ble_5_count;
            bt["ble_sensors"] = cycle.bluetooth.ble_sensors;

            JsonObject cat = bt["ble_categories"].to<JsonObject>();
            cat["beacons"] = cycle.bluetooth.ble_beacons;
            cat["smartphones"] = cycle.bluetooth.ble_smartphones;
            cat["wearables"] = cycle.bluetooth.ble_wearables;
            cat["audio"] = cycle.bluetooth.ble_audio;
            cat["other"] = cycle.bluetooth.ble_other;

            JsonArray bleArr = bt["ble_devices"].to<JsonArray>();
            for (const auto &bd : cycle.bluetooth.ble_devices) {
                JsonObject o = bleArr.add<JsonObject>();
                o["address"] = bd.address;
                o["addr_type"] = bd.addr_type;
                if (!bd.name.isEmpty()) o["name"] = bd.name;
                o["vendor"] = bd.vendor;
                o["category"] = bd.category;
                o["rssi"] = bd.rssi;
                if (!bd.fingerprint.isEmpty()) o["fingerprint"] = bd.fingerprint;
                o["ble_ver"] = bd.ble_ver;
                o["pdu"] = bd.pdu;
                o["phy"] = bd.phy;
                o["plen"] = bd.plen;
                if (bd.tx_power != 127) o["tx_power"] = bd.tx_power;
                if (!bd.svc_uuid.isEmpty()) o["svc"] = bd.svc_uuid;
                if (bd.has_temp) o["temp_c"] = roundf(bd.temp_c * 100.0f) / 100.0f;
                if (bd.has_hum) o["humidity"] = roundf(bd.humidity * 10.0f) / 10.0f;
                if (bd.has_batt && bd.battery >= 0) o["battery"] = bd.battery;
                if (!bd.sensor_text.isEmpty()) o["sensor"] = bd.sensor_text;
            }

            bt["classic_total"] = cycle.bluetooth.classic_total;
            JsonArray btArr = bt["classic_devices"].to<JsonArray>();
            for (const auto &cd : cycle.bluetooth.classic_devices) {
                JsonObject o = btArr.add<JsonObject>();
                o["address"] = cd.address;
                if (!cd.name.isEmpty()) o["name"] = cd.name;
                o["cod"] = cd.cod;
                o["dev_class"] = cd.dev_class;
                o["rssi"] = cd.rssi;
            }
        }

#if defined(CONFIG_IDF_TARGET_ESP32C6) || defined(TARGET_ESP32C6) || (defined(SOC_IEEE802154_SUPPORTED) && SOC_IEEE802154_SUPPORTED)
        if (includeRadio154 && cycle.has_ieee802154) {
            JsonObject z154 = doc["ieee802154"].to<JsonObject>();
            z154["scan_duration_ms"] = cycle.ieee802154.scan_duration_ms;
            z154["zigbee_count"] = cycle.ieee802154.zigbee_count;
            z154["thread_count"] = cycle.ieee802154.thread_count;
            z154["total_packets"] = cycle.ieee802154.total_packets;
            JsonArray chArr = z154["channels"].to<JsonArray>();
            for (int i = 0; i < 16; i++) {
                chArr.add(cycle.ieee802154.channels_154[i]);
            }
            JsonArray nodesArr = z154["nodes"].to<JsonArray>();
            for (const auto &nd : cycle.ieee802154.nodes) {
                JsonObject o = nodesArr.add<JsonObject>();
                o["ch"] = nd.ch;
                o["proto"] = nd.proto;
                o["type"] = nd.type_label;
                o["pan"] = nd.pan;
                o["src"] = nd.src;
                o["dst"] = nd.dst;
                o["rssi"] = nd.rssi;
                o["lqi"] = nd.lqi;
                o["pkts"] = nd.pkts;
            }
        }
#endif

        if (includeRadio154 && !cycle.matter_mdns.empty()) {
            JsonArray mdnsArr = doc["matter_mdns"].to<JsonArray>();
            for (const auto &md : cycle.matter_mdns) {
                JsonObject o = mdnsArr.add<JsonObject>();
                o["service"] = md.service;
                o["proto"] = md.proto;
                o["name"] = md.name;
                o["host"] = md.host;
                if (!md.network_name.isEmpty()) o["network_name"] = md.network_name;
                if (!md.vendor.isEmpty()) o["vendor"] = md.vendor;
            }
        }

        String jsonPayload;
        serializeJson(doc, jsonPayload);
        return jsonPayload;
    }

    bool checkBootButtonHold(uint32_t holdTimeMs) {
        if (digitalRead(BOOT_BUTTON_PIN) != LOW) {
            return false;
        }

        Serial.printf("[Main] Checking BOOT button hold (%u ms)...\n", (unsigned)holdTimeMs);
        uint32_t start = millis();
        while (digitalRead(BOOT_BUTTON_PIN) == LOW) {
            if (millis() - start >= holdTimeMs) {
                Serial.println(F("[Main] BOOT button hold confirmed!"));
                return true;
            }
            delay(50);
        }
        return false;
    }

    void ensureDeviceRegistered() {
        if (!_config.is_configured) return;
        if (_configMgr.hasDeviceToken()) return;

        if (strlen(_config.master_phrase) == 0) {
            Serial.println(F("[Main] No device token and no MASTER_PHRASE present. Re-run portal to configure."));
            return;
        }

        Serial.println(F("[Main] Starting Zero-Trust token registration..."));

        bool alreadyConnected = (WiFi.status() == WL_CONNECTED);
        if (!alreadyConnected) {
            if (!connectFirstAvailableWifi()) {
                if (_config.backup_enabled && strlen(_config.backup_ssid) > 0) {
                    Serial.printf("[Main] Monitored networks failed, attempting registration via backup AP '%s'...\n", _config.backup_ssid);
                    if (!connectWifiSpecific(_config.backup_ssid, _config.backup_pass, 15000)) {
                        Serial.println(F("[Main] Cannot register: Backup AP also failed."));
                        return;
                    }
                } else {
                    Serial.println(F("[Main] Cannot register: No Wi-Fi connection available."));
                    return;
                }
            }
        }

        _ntp.syncTime();

        String receivedToken;
        bool ok = ApiClient::registerStation(_config.worker_url, _config.station_id,
                                            _config.station_desc, _config.master_phrase,
                                            receivedToken);

        if (ok) {
            _configMgr.saveDeviceToken(receivedToken);
            _configMgr.eraseMasterPhrase(_config);
            Serial.println(F("[Main] Zero-Trust provisioning complete. Device token secured."));
        } else {
            Serial.println(F("[Main] Registration failed. Retaining MASTER_PHRASE for next cycle retry."));
        }

        if (!alreadyConnected) {
            WiFi.disconnect(true);
        }
    }

    bool connectWifiSpecific(const char *ssid, const char *pass, uint32_t timeoutMs = 15000) {
        if (WiFi.getMode() != WIFI_MODE_NULL) {
            WiFi.disconnect(true);
            delay(100);
        }
        WiFi.mode(WIFI_STA);
#if defined(SOC_WIFI_SUPPORT_5G) && SOC_WIFI_SUPPORT_5G
        WiFi.setBandMode(WIFI_BAND_MODE_AUTO);
#endif

        Serial.printf("[Main] Connecting to Wi-Fi '%s'...\n", ssid);
        if (pass && strlen(pass) > 0) {
            WiFi.begin(ssid, pass);
        } else {
            WiFi.begin(ssid);
        }

        uint32_t start = millis();
        while (WiFi.status() != WL_CONNECTED && (millis() - start < timeoutMs)) {
            delay(200);
        }

        if (WiFi.status() == WL_CONNECTED) {
            Serial.printf("[Main] Connected to '%s' (IP: %s)\n", ssid, WiFi.localIP().toString().c_str());
            return true;
        } else {
            Serial.printf("[Main] Failed to connect to '%s'\n", ssid);
            WiFi.disconnect(true);
            delay(100);
            return false;
        }
    }

    bool connectFirstAvailableWifi(uint32_t timeoutMs = 15000) {
        for (uint8_t i = 0; i < _config.network_count; i++) {
            if (connectWifiSpecific(_config.networks[i].ssid, _config.networks[i].password, timeoutMs)) {
                return true;
            }
        }
        return false;
    }

    static const char* powerModeName(uint8_t mode) {
        switch (mode) {
            case POWER_DEEP_SLEEP_30M:  return "Mode 0: Deep Sleep (30m)";
            case POWER_LIGHT_SLEEP_10M: return "Mode 1: Light Sleep (10m)";
            case POWER_ALWAYS_ON_2M:    return "Mode 2: Always-On (2m)";
            case POWER_AUTO:
            default:                    return "Auto (ADC / Keep-Alive)";
        }
    }

    void enterDeepSleep(uint32_t sleepDurationMs) {
        if (WiFi.getMode() != WIFI_MODE_NULL) {
            WiFi.disconnect(true);
            WiFi.mode(WIFI_OFF);
        }
        _led.setOff();

        Serial.printf("[Main] Entering Deep Sleep for %u seconds (30-min cycle, BOOT pin %d wakes)...\n",
                      (unsigned)(sleepDurationMs / 1000), BOOT_BUTTON_PIN);
        Serial.flush();

        uint64_t sleepUs = ((uint64_t)sleepDurationMs) * 1000ULL;
        esp_sleep_enable_timer_wakeup(sleepUs);

#if defined(CONFIG_IDF_TARGET_ESP32C3) || defined(TARGET_C3_SUPERMINI) || defined(CONFIG_IDF_TARGET_ESP32C5) || defined(TARGET_ESP32C5) || defined(CONFIG_IDF_TARGET_ESP32C6) || defined(TARGET_ESP32C6)
        esp_deep_sleep_enable_gpio_wakeup(1ULL << BOOT_BUTTON_PIN, ESP_GPIO_WAKEUP_GPIO_LOW);
#else
        esp_sleep_enable_ext0_wakeup((gpio_num_t)BOOT_BUTTON_PIN, 0);
#endif

        esp_deep_sleep_start();
    }

    bool enterLightSleep(uint32_t sleepDurationMs, bool useHardwareSleep) {
        if (WiFi.getMode() != WIFI_MODE_NULL) {
            WiFi.disconnect(true);
            WiFi.mode(WIFI_OFF);
        }
        _led.setOff();

        if (!useHardwareSleep) {
            Serial.printf("[Main] Active wait for %u seconds (Light Sleep disabled)...\n",
                          (unsigned)(sleepDurationMs / 1000));
            Serial.flush();
            uint32_t waitStart = millis();
            while (millis() - waitStart < sleepDurationMs) {
                if (digitalRead(BOOT_BUTTON_PIN) == LOW) {
                    return true;
                }
                delay(50);
            }
            return false;
        }

        Serial.printf("[Main] Entering Light Sleep for %u seconds (Power Bank Keep-Alive: %s)...\n",
                      (unsigned)(sleepDurationMs / 1000),
                      _config.powerbank_keepalive ? "ENABLED (120ms Wi-Fi burst / 20s)" : "DISABLED");
        Serial.flush();

#if defined(CONFIG_IDF_TARGET_ESP32C5) || defined(TARGET_ESP32C5)
        // Keep CPU domain powered on ESP32-C5 to avoid ECO3 SW retention / PSRAM halfsleep wake hangs
        esp_sleep_pd_config(ESP_PD_DOMAIN_CPU, ESP_PD_OPTION_ON);
#endif

#if defined(CONFIG_IDF_TARGET_ESP32C3) || defined(TARGET_C3_SUPERMINI) || defined(CONFIG_IDF_TARGET_ESP32C5) || defined(TARGET_ESP32C5) || defined(CONFIG_IDF_TARGET_ESP32C6) || defined(TARGET_ESP32C6)
        gpio_wakeup_enable((gpio_num_t)BOOT_BUTTON_PIN, GPIO_INTR_LOW_LEVEL);
        esp_sleep_enable_gpio_wakeup();
#else
        esp_sleep_enable_ext0_wakeup((gpio_num_t)BOOT_BUTTON_PIN, 0);
#endif

        bool wokeByBoot = false;
        if (!_config.powerbank_keepalive) {
            uint64_t sleepUs = ((uint64_t)sleepDurationMs) * 1000ULL;
            esp_sleep_enable_timer_wakeup(sleepUs);
            esp_light_sleep_start();
#if defined(CONFIG_IDF_TARGET_ESP32C3) || defined(TARGET_C3_SUPERMINI) || defined(CONFIG_IDF_TARGET_ESP32C5) || defined(TARGET_ESP32C5) || defined(CONFIG_IDF_TARGET_ESP32C6)
            wokeByBoot = (esp_sleep_get_wakeup_cause() == ESP_SLEEP_WAKEUP_GPIO);
#else
            wokeByBoot = (esp_sleep_get_wakeup_cause() == ESP_SLEEP_WAKEUP_EXT0);
#endif
        } else {
            uint32_t remainingMs = sleepDurationMs;
            const uint32_t INTERVAL_SLEEP_MS = 20000; // 20 seconds (energy-optimized keep-alive pulse)
            const uint32_t WAKE_PULSE_MS = 120;       // 120 ms high-current burst

            while (remainingMs > 0) {
                uint32_t chunkSleepMs = (remainingMs > INTERVAL_SLEEP_MS) ? INTERVAL_SLEEP_MS : remainingMs;
                uint64_t chunkSleepUs = ((uint64_t)chunkSleepMs) * 1000ULL;
                esp_sleep_enable_timer_wakeup(chunkSleepUs);
#if defined(CONFIG_IDF_TARGET_ESP32C3) || defined(TARGET_C3_SUPERMINI) || defined(CONFIG_IDF_TARGET_ESP32C5) || defined(TARGET_ESP32C5) || defined(CONFIG_IDF_TARGET_ESP32C6)
                gpio_wakeup_enable((gpio_num_t)BOOT_BUTTON_PIN, GPIO_INTR_LOW_LEVEL);
                esp_sleep_enable_gpio_wakeup();
#else
                esp_sleep_enable_ext0_wakeup((gpio_num_t)BOOT_BUTTON_PIN, 0);
#endif

                esp_light_sleep_start();

                // If woken up by BOOT button, exit sleep immediately
#if defined(CONFIG_IDF_TARGET_ESP32C3) || defined(TARGET_C3_SUPERMINI) || defined(CONFIG_IDF_TARGET_ESP32C5) || defined(TARGET_ESP32C5) || defined(CONFIG_IDF_TARGET_ESP32C6)
                if (esp_sleep_get_wakeup_cause() == ESP_SLEEP_WAKEUP_GPIO) {
                    wokeByBoot = true;
                    break;
                }
#else
                if (esp_sleep_get_wakeup_cause() == ESP_SLEEP_WAKEUP_EXT0) {
                    wokeByBoot = true;
                    break;
                }
#endif

                if (remainingMs > chunkSleepMs) {
                    remainingMs -= chunkSleepMs;
                } else {
                    break;
                }

                // Keep-alive pulse:
                // Baseline draw without Wi-Fi is only ~18mA on ESP32-C3, which causes USB power banks to auto shut-off.
                // We spike consumption to ~120-180mA by turning on LED, activating Wi-Fi modem,
                // triggering active RF probe transmissions, and running a busy CPU burn loop for 120 ms.
                _led.setSolid(true);
                WiFi.mode(WIFI_STA);
                WiFi.scanNetworks(true, false);

                uint32_t pulseStart = millis();
                volatile uint32_t burnCounter = 0;
                while (millis() - pulseStart < WAKE_PULSE_MS) {
                    burnCounter += 1;
                }

                WiFi.scanDelete();
                WiFi.disconnect(true);
                WiFi.mode(WIFI_OFF);
                _led.setOff();

                if (remainingMs > WAKE_PULSE_MS) {
                    remainingMs -= WAKE_PULSE_MS;
                } else {
                    break;
                }

                // If BOOT button is pressed during pulse, break immediately
                if (digitalRead(BOOT_BUTTON_PIN) == LOW) {
                    wokeByBoot = true;
                    break;
                }
            }
        }

        Serial.println(F("[Main] Woke up from Light Sleep."));
        return wokeByBoot;
    }

    AppConfigManager _configMgr;
    AppConfig _config;
    LedController _led;
    CaptivePortalManager _portal;
    NtpSyncManager _ntp;

    // Power-aware measurement matrix state & RAM accumulators
    bool _configDirtyToReport = false;
    bool _isFirstBootCycle = true;
    String _bootResetReason = "UNKNOWN";
    uint8_t  _usbSubcycle = 0;
    uint32_t _powered10mCount = 0;
    std::vector<SurveyItem> _ramSurvey;
    BluetoothScanResult _ramBt;
#if defined(CONFIG_IDF_TARGET_ESP32C6) || defined(TARGET_ESP32C6) || (defined(SOC_IEEE802154_SUPPORTED) && SOC_IEEE802154_SUPPORTED)
    I154CycleTelemetry _ram154;
    bool _hasRam154 = false;
#endif
    std::vector<ChannelUtilizationItem> _ramChan;
    uint32_t _ramScanDurationMs = 0;
};

// Global singleton helper for setup & loop
inline AppMain& getAppInstance() {
    static AppMain instance;
    return instance;
}

inline void app_setup() {
    getAppInstance().setup();
}

inline void app_loop() {
    getAppInstance().loop();
}

