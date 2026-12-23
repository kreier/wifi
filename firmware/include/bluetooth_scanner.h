#pragma once

#include <Arduino.h>
#include <WiFi.h>
#include <vector>
#include <BLEDevice.h>
#include <BLEScan.h>
#include <BLEAdvertisedDevice.h>
#if defined(CONFIG_BT_ENABLED)
#include <esp_bt.h>
#endif
#if !defined(CONFIG_IDF_TARGET_ESP32C3) && !defined(CONFIG_IDF_TARGET_ESP32S3) && !defined(CONFIG_IDF_TARGET_ESP32C5) && !defined(CONFIG_IDF_TARGET_ESP32C6) && !defined(TARGET_C3_SUPERMINI) && !defined(TARGET_ESP32S3) && !defined(TARGET_ESP32C5) && !defined(TARGET_ESP32C6)
#define HAS_CLASSIC_BT 1
#include <esp_bt_main.h>
#include <esp_gap_bt_api.h>
#endif

struct BleDeviceRecord {
    String address;       // "AA:BB:CC:DD:EE:FF"
    String addr_type;     // "public", "random_static", "random_rpa", "random_nrpa"
    String name;          // e.g. "LYWSD03MMC", "Apple AirTag", or empty
    String vendor;        // "Apple", "Google", "Microsoft", "Samsung", "Xiaomi/Qingping", etc.
    String category;      // "sensor", "smartphone", "wearable", "beacon", "audio", "peripheral", "other"
    int16_t rssi;
    String fingerprint;   // Dedup signature
    String ble_ver;       // "BLE 4.x" or "BLE 5.x"
    String pdu;           // "Legacy", "Extended", "Periodic"
    String phy;           // "1M", "1M/2M", "Coded/Coded", etc.
    uint16_t plen;        // Payload length in bytes
    int8_t tx_power;      // 127 = N/A
    String svc_uuid;      // Primary 16-bit Service UUID hex (e.g. "fe95", "fff6")
    bool has_temp;
    float temp_c;
    bool has_hum;
    float humidity;
    bool has_batt;
    int16_t battery;
    String sensor_text;

    BleDeviceRecord() :
        rssi(-100), ble_ver("BLE 4.x"), pdu("Legacy"), phy("1M"),
        plen(0), tx_power(127), has_temp(false), temp_c(0.0f),
        has_hum(false), humidity(0.0f), has_batt(false), battery(-1) {}
};

struct ClassicBtDeviceRecord {
    String address;       // "AA:BB:CC:DD:EE:FF"
    String name;          // Device friendly name
    uint32_t cod;         // Class of Device (24-bit)
    String dev_class;     // Decoded class (e.g. "Audio / Headset", "Phone", "Computer")
    int16_t rssi;
};

struct BluetoothScanResult {
    uint32_t scan_duration_ms;
    String scan_mode;     // "passive" or "active"
    uint32_t ble_total_packets;
    uint16_t ble_total_macs;
    uint16_t ble_unique_devices;
    uint16_t ble_random_macs;
    uint16_t ble_public_macs;
    uint16_t ble_4_count;
    uint16_t ble_5_count;
    uint16_t ble_sensors;
    uint16_t ble_beacons;
    uint16_t ble_smartphones;
    uint16_t ble_wearables;
    uint16_t ble_audio;
    uint16_t ble_other;
    std::vector<BleDeviceRecord> ble_devices;
    uint16_t classic_total;
    std::vector<ClassicBtDeviceRecord> classic_devices;

    BluetoothScanResult() :
        scan_duration_ms(0), scan_mode("passive"), ble_total_packets(0), ble_total_macs(0),
        ble_unique_devices(0), ble_random_macs(0), ble_public_macs(0),
        ble_4_count(0), ble_5_count(0), ble_sensors(0),
        ble_beacons(0), ble_smartphones(0), ble_wearables(0),
        ble_audio(0), ble_other(0), classic_total(0) {}
};

class BluetoothScanner {
public:
    static void releaseControllerMemory() {
        BLEDevice::deinit(true);
#if defined(CONFIG_BT_ENABLED)
        if (esp_bt_controller_get_status() == ESP_BT_CONTROLLER_STATUS_ENABLED) {
            esp_bt_controller_disable();
        }
        if (esp_bt_controller_get_status() == ESP_BT_CONTROLLER_STATUS_INITED) {
            esp_bt_controller_deinit();
        }
#if defined(HAS_CLASSIC_BT)
        esp_bt_mem_release(ESP_BT_MODE_BTDM);
#else
        esp_bt_mem_release(ESP_BT_MODE_BLE);
#endif
#endif
    }

    static BluetoothScanResult performScan(uint32_t bleDurationSec = 4, uint32_t classicDurationMs = 2000, bool activeBleScan = false) {
        BluetoothScanResult result;
        result.scan_mode = activeBleScan ? "active" : "passive";
        uint32_t startMs = millis();

        // Ensure Wi-Fi radio is off to maximize available DRAM for Bluetooth stack
        WiFi.mode(WIFI_OFF);
        delay(30);

        Serial.printf("[Bluetooth] Initiating 2.4 GHz BLE (%s, %us) %sScan (Free Heap: %u bytes)...\n",
                      activeBleScan ? "ACTIVE" : "PASSIVE", (unsigned)bleDurationSec,
#if defined(HAS_CLASSIC_BT)
                      "& Classic ",
#else
                      "",
#endif
                      (unsigned)ESP.getFreeHeap());

        // 1. BLE Scan Phase
        scanBle(result, bleDurationSec, activeBleScan);

        // 2. Bluetooth Classic Inquiry Phase (if supported)
#if defined(HAS_CLASSIC_BT)
        scanClassic(result, classicDurationMs);
#else
        (void)classicDurationMs;
#endif

        result.scan_duration_ms = millis() - startMs;
        Serial.printf("[Bluetooth] Complete in %lu ms (%s): BLE %lu pkts, %u MACs, %u unique (BLE4:%u BLE5:%u Sensors:%u); Classic: %u. Free Heap: %u bytes.\n",
                      (unsigned long)result.scan_duration_ms, result.scan_mode.c_str(),
                      (unsigned long)result.ble_total_packets,
                      (unsigned)result.ble_total_macs, (unsigned)result.ble_unique_devices,
                      (unsigned)result.ble_4_count, (unsigned)result.ble_5_count,
                      (unsigned)result.ble_sensors, (unsigned)result.classic_total,
                      (unsigned)ESP.getFreeHeap());
        return result;
    }

    static String decodeCod(uint32_t cod) {
        if (cod == 0) return "Unknown";
        uint8_t major = (cod >> 8) & 0x1F;
        uint8_t minor = (cod >> 2) & 0x3F;

        switch (major) {
            case 1:
                if (minor == 1) return "Desktop Computer";
                if (minor == 2) return "Server";
                if (minor == 3) return "Laptop";
                if (minor == 4) return "Handheld PC/PDA";
                return "Computer";
            case 2:
                if (minor == 1) return "Cellular Phone";
                if (minor == 2) return "Cordless Phone";
                if (minor == 3) return "Smartphone";
                return "Phone";
            case 3: return "Network AP";
            case 4:
                if (minor == 1) return "Audio / Headset";
                if (minor == 2) return "Audio / Handsfree";
                if (minor == 4) return "Audio / Microphone";
                if (minor == 5) return "Audio / Loudspeaker";
                if (minor == 6) return "Audio / Headphones";
                if (minor == 7) return "Portable Audio";
                if (minor == 8) return "Car Audio";
                if (minor == 10) return "HiFi Audio";
                return "Audio / Video";
            case 5:
                if (minor & 0x10) return "Keyboard";
                if (minor & 0x20) return "Mouse / Pointing";
                return "Peripheral";
            case 6: return "Imaging / Printer";
            case 7: return (minor == 1) ? "Smartwatch" : "Wearable";
            case 8: return "Toy";
            case 9: return "Health Device";
            default: return "Bluetooth Device";
        }
    }

private:
    struct ParseContext {
        String devName;
        String vendor = "Generic";
        String category = "other";
        String beaconId;
        uint16_t companyId = 0;
        uint8_t mfrSubType = 0;
        uint16_t primaryServiceUuid = 0;
        int8_t txPower = 127;
        uint16_t appearance = 0;
        bool hasAppearance = false;
        bool hasTemp = false;
        float tempC = 0.0f;
        bool hasHum = false;
        float humidity = 0.0f;
        bool hasBatt = false;
        int16_t battery = -1;
        String sensorText;
        int8_t protoBle5Hint = 0; // 1: BLE 5.x profile, -1: BLE 4.x legacy/sensor, 0: neutral
    };

    static String formatAddrType(uint8_t addrType, const uint8_t* nativeAddr) {
        if (addrType == 0 || addrType == 2) return "public"; // Public or Public ID
        uint8_t topByte = nativeAddr ? nativeAddr[0] : 0;
        if ((topByte & 0xC0) == 0xC0) return "random_static";
        if ((topByte & 0xC0) == 0x40) return "random_rpa";
        return "random_nrpa";
    }

#if defined(SOC_BLE_50_SUPPORTED) && defined(CONFIG_BLUEDROID_ENABLED)
    struct RawBleCapture {
        uint8_t addr[6];
        uint8_t addrType;
        uint8_t eventType;
        uint8_t primaryPhy;
        uint8_t secondaryPhy;
        uint16_t perAdvInterval;
        int8_t txPower;
        int8_t rssi;
        uint8_t len;
        uint8_t data[251];
    };

    class ExtScanHandler : public BLEExtAdvertisingCallbacks, public BLEPeriodicScanCallbacks {
    public:
        SemaphoreHandle_t mutex = nullptr;
        std::vector<RawBleCapture> reports;
        volatile uint32_t totalPackets = 0;
        volatile bool stopped = false;

        ExtScanHandler() {
            mutex = xSemaphoreCreateMutex();
            reports.reserve(80);
        }
        ~ExtScanHandler() {
            if (mutex) vSemaphoreDelete(mutex);
        }

        void onResult(esp_ble_gap_ext_adv_report_t report) override {
            totalPackets++;
            if (!mutex || xSemaphoreTake(mutex, pdMS_TO_TICKS(20)) != pdTRUE) return;
            if (reports.size() < 200) {
                RawBleCapture cap;
                memcpy(cap.addr, report.addr, 6);
                cap.addrType = report.addr_type;
                cap.eventType = report.event_type;
                cap.primaryPhy = report.primary_phy;
                cap.secondaryPhy = report.secondly_phy;
                cap.perAdvInterval = report.per_adv_interval;
                cap.txPower = (report.tx_power == 127) ? 127 : (int8_t)report.tx_power;
                cap.rssi = report.rssi;
                cap.len = report.adv_data_len;
                if (cap.len > sizeof(cap.data)) cap.len = sizeof(cap.data);
                if (cap.len > 0) memcpy(cap.data, report.adv_data, cap.len);
                reports.push_back(cap);
            }
            xSemaphoreGive(mutex);
        }

        void onStop(esp_bt_status_t status) override {
            (void)status;
            stopped = true;
        }
    };

    static const char* blePhyStr(uint8_t phy) {
        switch (phy) {
            case ESP_BLE_GAP_PHY_2M:    return "2M";
            case ESP_BLE_GAP_PHY_CODED: return "Coded";
            case ESP_BLE_GAP_PHY_1M:    return "1M";
            default:                    return "";
        }
    }
#endif

    static void scanBle(BluetoothScanResult &result, uint32_t durationSec, bool activeBleScan) {
        if (ESP.getFreeHeap() < 40000) {
            Serial.printf("[Bluetooth] Warning: Low heap (%u bytes), skipping BLE scan.\n",
                          (unsigned)ESP.getFreeHeap());
            return;
        }

        std::vector<uint64_t> observedMacs;
        observedMacs.reserve(64);
        std::vector<BleDeviceRecord> uniqueDevices;
        uniqueDevices.reserve(60);

        BLEDevice::init("WIFI-Mon");
        BLEScan* pBLEScan = BLEDevice::getScan();
        if (!pBLEScan) {
            Serial.println(F("[Bluetooth] Warning: Failed to obtain BLEScan instance."));
            BLEDevice::deinit(false);
            return;
        }

#if defined(SOC_BLE_50_SUPPORTED) && defined(CONFIG_BLUEDROID_ENABLED)
        ExtScanHandler extHandler;
        pBLEScan->setExtendedScanCallback(&extHandler);
        pBLEScan->setPeriodicScanCallback(&extHandler);

        esp_ble_ext_scan_params_t extParams = {
            .own_addr_type = BLE_ADDR_TYPE_PUBLIC,
            .filter_policy = BLE_SCAN_FILTER_ALLOW_ALL,
            .scan_duplicate = BLE_SCAN_DUPLICATE_DISABLE,
            .cfg_mask = ESP_BLE_GAP_EXT_SCAN_CFG_UNCODE_MASK | ESP_BLE_GAP_EXT_SCAN_CFG_CODE_MASK,
            .uncoded_cfg = { activeBleScan ? BLE_SCAN_TYPE_ACTIVE : BLE_SCAN_TYPE_PASSIVE, 160, 158 },
            .coded_cfg = { activeBleScan ? BLE_SCAN_TYPE_ACTIVE : BLE_SCAN_TYPE_PASSIVE, 160, 158 },
        };

        if (pBLEScan->setExtScanParams(&extParams) == ESP_OK &&
            pBLEScan->startExtScan(durationSec * 100, 0) == ESP_OK) {
            uint32_t waitStart = millis();
            uint32_t maxWaitMs = (durationSec * 1000) + 350;
            while (!extHandler.stopped && (millis() - waitStart < maxWaitMs)) {
                delay(25);
            }
            if (!extHandler.stopped) {
                pBLEScan->stopExtScan();
                delay(40);
            }
            pBLEScan->setExtendedScanCallback(nullptr);
            pBLEScan->setPeriodicScanCallback(nullptr);

            result.ble_total_packets = extHandler.totalPackets;

            // Merge ADV_IND + SCAN_RSP reports per MAC address
            struct MergedMac {
                uint8_t addr[6];
                String addrStr;
                String addrType;
                int16_t rssi = -127;
                bool isLegacy = true;
                bool isPeriodic = false;
                uint8_t priPhy = 1;
                uint8_t secPhy = 0;
                uint16_t maxPlen = 0;
                ParseContext ctx;
            };
            std::vector<MergedMac> merged;
            merged.reserve(64);

            if (extHandler.mutex && xSemaphoreTake(extHandler.mutex, pdMS_TO_TICKS(100)) == pdTRUE) {
                for (const auto &cap : extHandler.reports) {
                    uint64_t macKey = 0;
                    for (int b = 0; b < 6; b++) macKey = (macKey << 8) | cap.addr[b];
                    bool macSeen = false;
                    for (uint64_t m : observedMacs) {
                        if (m == macKey) { macSeen = true; break; }
                    }
                    if (!macSeen) observedMacs.push_back(macKey);

                    int mIdx = -1;
                    for (size_t k = 0; k < merged.size(); k++) {
                        if (memcmp(merged[k].addr, cap.addr, 6) == 0) {
                            mIdx = (int)k;
                            break;
                        }
                    }
                    if (mIdx < 0) {
                        if (merged.size() >= 120) continue;
                        MergedMac mm;
                        memcpy(mm.addr, cap.addr, 6);
                        char buf[18];
                        snprintf(buf, sizeof(buf), "%02X:%02X:%02X:%02X:%02X:%02X",
                                 cap.addr[0], cap.addr[1], cap.addr[2], cap.addr[3], cap.addr[4], cap.addr[5]);
                        mm.addrStr = String(buf);
                        mm.addrType = formatAddrType(cap.addrType, cap.addr);
                        merged.push_back(mm);
                        mIdx = (int)merged.size() - 1;
                    }

                    MergedMac &mm = merged[mIdx];
                    if (cap.rssi > mm.rssi) mm.rssi = cap.rssi;
                    if (cap.len > mm.maxPlen) mm.maxPlen = cap.len;
                    if (cap.txPower != 127 && mm.ctx.txPower == 127) mm.ctx.txPower = cap.txPower;

                    bool pktLegacy = (cap.eventType & ESP_BLE_GAP_SET_EXT_ADV_PROP_LEGACY) != 0;
                    if (!pktLegacy) mm.isLegacy = false;
                    if (cap.perAdvInterval > 0) mm.isPeriodic = true;
                    if (cap.primaryPhy > mm.priPhy) mm.priPhy = cap.primaryPhy;
                    if (cap.secondaryPhy > mm.secPhy) mm.secPhy = cap.secondaryPhy;

                    parseBlePayload(cap.data, cap.len, mm.addrStr, mm.ctx);
                }
                xSemaphoreGive(extHandler.mutex);
            }

            for (const auto &mm : merged) {
                bool hwBle5 = (!mm.isLegacy ||
                               mm.priPhy == ESP_BLE_GAP_PHY_CODED ||
                               mm.secPhy == ESP_BLE_GAP_PHY_2M ||
                               mm.secPhy == ESP_BLE_GAP_PHY_CODED ||
                               mm.isPeriodic);

                BleDeviceRecord rec = buildRecord(mm.addrStr, mm.addrType, mm.rssi, mm.maxPlen, mm.ctx);
                bool isBle5 = hwBle5 || (mm.ctx.protoBle5Hint > 0) || (mm.ctx.protoBle5Hint == 0 && mm.maxPlen > 31);
                rec.ble_ver = isBle5 ? "BLE 5.x" : "BLE 4.x";
                rec.pdu = mm.isLegacy ? "Legacy" : (mm.isPeriodic ? "Periodic" : "Extended");
                if (mm.isLegacy && mm.priPhy == ESP_BLE_GAP_PHY_1M && mm.secPhy == 0) {
                    rec.phy = "1M";
                } else {
                    String p1 = blePhyStr(mm.priPhy);
                    String p2 = blePhyStr(mm.secPhy);
                    rec.phy = p2.length() > 0 ? (p1 + "/" + p2) : (p1.length() > 0 ? p1 : "1M");
                }
                dedupPush(uniqueDevices, rec);
            }
        } else {
            pBLEScan->setExtendedScanCallback(nullptr);
            pBLEScan->setPeriodicScanCallback(nullptr);
        }
#else
        pBLEScan->setActiveScan(activeBleScan);
#if defined(CONFIG_NIMBLE_ENABLED)
        pBLEScan->setDuplicateFilter(true);
#endif
        pBLEScan->setInterval(100);
        pBLEScan->setWindow(99);

        BLEScanResults* pResults = pBLEScan->start(durationSec, false);
        if (pResults) {
            int count = pResults->getCount();
            result.ble_total_packets = count;

            for (int i = 0; i < count; i++) {
                BLEAdvertisedDevice dev = pResults->getDevice(i);
                uint8_t* nativeAddr = dev.getAddress().getNative();
                if (nativeAddr) {
                    uint64_t macKey = 0;
                    for (int b = 0; b < 6; b++) macKey = (macKey << 8) | nativeAddr[b];
                    bool macSeen = false;
                    for (uint64_t m : observedMacs) {
                        if (m == macKey) { macSeen = true; break; }
                    }
                    if (!macSeen) observedMacs.push_back(macKey);
                }

                String addrStr = dev.getAddress().toString().c_str();
                addrStr.toUpperCase();
                String addrTypeStr = formatAddrType(dev.getAddressType(), nativeAddr);

                ParseContext ctx;
                if (dev.haveName()) ctx.devName = dev.getName().c_str();
                if (dev.haveTXPower()) ctx.txPower = dev.getTXPower();
                if (dev.haveAppearance()) {
                    ctx.appearance = dev.getAppearance();
                    ctx.hasAppearance = true;
                }

                uint8_t* payload = dev.getPayload();
                size_t payloadLen = dev.getPayloadLength();
                parseBlePayload(payload, payloadLen, addrStr, ctx);

                BleDeviceRecord rec = buildRecord(addrStr, addrTypeStr, dev.getRSSI(), (uint16_t)payloadLen, ctx);
                bool hwBle5 = !dev.isLegacyAdvertisement();
                bool isBle5 = hwBle5 || (ctx.protoBle5Hint > 0) || (ctx.protoBle5Hint == 0 && payloadLen > 31);
                rec.ble_ver = isBle5 ? "BLE 5.x" : "BLE 4.x";
                rec.pdu = hwBle5 ? "Extended" : "Legacy";
                rec.phy = "1M";
                dedupPush(uniqueDevices, rec);
            }
            pBLEScan->clearResults();
        }
#endif

        BLEDevice::deinit(false);

        result.ble_total_macs = observedMacs.size();
        result.ble_unique_devices = uniqueDevices.size();

        for (const auto &d : uniqueDevices) {
            if (d.addr_type == "public" || d.addr_type == "random_static") {
                result.ble_public_macs++;
            } else {
                result.ble_random_macs++;
            }

            if (d.ble_ver == "BLE 5.x") result.ble_5_count++;
            else result.ble_4_count++;

            if (d.has_temp || d.has_hum || d.category == "sensor") result.ble_sensors++;

            if (d.category == "beacon") result.ble_beacons++;
            else if (d.category == "smartphone") result.ble_smartphones++;
            else if (d.category == "wearable") result.ble_wearables++;
            else if (d.category == "audio") result.ble_audio++;
            else result.ble_other++;

            result.ble_devices.push_back(d);
        }

        // Prioritize environmental sensors first, then strongest RSSI descending
        for (size_t i = 0; i < result.ble_devices.size(); i++) {
            size_t best = i;
            for (size_t j = i + 1; j < result.ble_devices.size(); j++) {
                const auto &a = result.ble_devices[j];
                const auto &b = result.ble_devices[best];
                bool aSens = (a.has_temp || a.has_hum || a.category == "sensor");
                bool bSens = (b.has_temp || b.has_hum || b.category == "sensor");
                if (aSens != bSens ? aSens : (a.rssi > b.rssi)) best = j;
            }
            if (best != i) std::swap(result.ble_devices[i], result.ble_devices[best]);
        }

        if (result.ble_devices.size() > 30) {
            result.ble_devices.resize(30);
        }
    }

    static BleDeviceRecord buildRecord(const String &addrStr, const String &addrTypeStr,
                                       int16_t rssi, uint16_t plen, ParseContext &ctx) {
        if (ctx.category == "other" && ctx.hasAppearance) {
            uint8_t appCat = (ctx.appearance >> 6) & 0x3F;
            if (appCat == 1) ctx.category = "smartphone";
            else if (appCat == 2) ctx.category = "computer";
            else if (appCat == 3) ctx.category = "wearable";
            else if (appCat == 8 || appCat == 9) ctx.category = "beacon";
        }

        // Fallback sensor vendor detection by Xiaomi/Qingping OUI (58:2D:34)
        if (addrStr.startsWith("58:2D:34") && (ctx.vendor == "Generic" || ctx.vendor == "Unknown")) {
            ctx.vendor = "Xiaomi/Qingping";
            if (ctx.category == "other") ctx.category = "sensor";
        }
        if (ctx.hasTemp || ctx.hasHum || addrStr.startsWith("58:2D:34")) {
            ctx.protoBle5Hint = -1;
        }

        char fpBuf[72];
        if (addrTypeStr == "public" || ctx.hasTemp || ctx.hasHum || addrStr.startsWith("58:2D:34")) {
            snprintf(fpBuf, sizeof(fpBuf), "PUB:%s", addrStr.c_str());
        } else if (!ctx.beaconId.isEmpty()) {
            snprintf(fpBuf, sizeof(fpBuf), "BEACON:%s", ctx.beaconId.c_str());
        } else if (!ctx.devName.isEmpty()) {
            snprintf(fpBuf, sizeof(fpBuf), "NAME:%s:%x:%x", ctx.devName.c_str(),
                     (unsigned)ctx.companyId, (unsigned)ctx.primaryServiceUuid);
        } else if (ctx.companyId != 0) {
            snprintf(fpBuf, sizeof(fpBuf), "RPA:%x:%x:%x:Z%d", (unsigned)ctx.companyId,
                     (unsigned)ctx.mfrSubType, (unsigned)ctx.primaryServiceUuid, (int)((rssi + 120) / 18));
        } else {
            snprintf(fpBuf, sizeof(fpBuf), "RAND:%s", addrStr.c_str());
        }

        BleDeviceRecord rec;
        rec.address = addrStr;
        rec.addr_type = addrTypeStr;
        rec.name = ctx.devName;
        rec.vendor = ctx.vendor;
        rec.category = ctx.category;
        rec.rssi = rssi;
        rec.fingerprint = fpBuf;
        rec.plen = plen;
        rec.tx_power = ctx.txPower;
        if (ctx.primaryServiceUuid != 0) {
            char ubuf[6];
            snprintf(ubuf, sizeof(ubuf), "%04x", ctx.primaryServiceUuid);
            rec.svc_uuid = String(ubuf);
        }
        rec.has_temp = ctx.hasTemp;
        rec.temp_c = ctx.tempC;
        rec.has_hum = ctx.hasHum;
        rec.humidity = ctx.humidity;
        rec.has_batt = ctx.hasBatt;
        rec.battery = ctx.battery;
        rec.sensor_text = ctx.sensorText;
        return rec;
    }

    static void dedupPush(std::vector<BleDeviceRecord> &uniqueDevices, const BleDeviceRecord &rec) {
        for (auto &existing : uniqueDevices) {
            if (existing.fingerprint == rec.fingerprint) {
                if (rec.rssi > existing.rssi) existing.rssi = rec.rssi;
                if (existing.name.isEmpty() && !rec.name.isEmpty()) existing.name = rec.name;
                if (existing.tx_power == 127 && rec.tx_power != 127) existing.tx_power = rec.tx_power;
                if (existing.svc_uuid.isEmpty() && !rec.svc_uuid.isEmpty()) existing.svc_uuid = rec.svc_uuid;
                if (!existing.has_temp && rec.has_temp) { existing.has_temp = true; existing.temp_c = rec.temp_c; }
                if (!existing.has_hum && rec.has_hum) { existing.has_hum = true; existing.humidity = rec.humidity; }
                if (!existing.has_batt && rec.has_batt) { existing.has_batt = true; existing.battery = rec.battery; }
                if (existing.sensor_text.isEmpty() && !rec.sensor_text.isEmpty()) existing.sensor_text = rec.sensor_text;
                if (rec.ble_ver == "BLE 5.x") {
                    existing.ble_ver = rec.ble_ver;
                    existing.pdu = rec.pdu;
                    existing.phy = rec.phy;
                }
                if (rec.plen > existing.plen) existing.plen = rec.plen;
                return;
            }
        }
        if (uniqueDevices.size() < 120) {
            uniqueDevices.push_back(rec);
        }
    }

    static void parseEnvironmentalServiceData(uint16_t sUuid, const uint8_t* buf, size_t len, ParseContext &ctx) {
        if (!buf || len == 0) return;

        // 1. Xiaomi MiBeacon (0xFE95)
        if (sUuid == 0xFE95 && len >= 5) {
            ctx.vendor = "Xiaomi/Qingping";
            ctx.category = "sensor";
            uint16_t frameCtrl = buf[0] | (buf[1] << 8);
            bool isEncrypted   = (frameCtrl & 0x0008) != 0;
            bool hasMac        = (frameCtrl & 0x0010) != 0;
            bool hasCapability = (frameCtrl & 0x0020) != 0;
            bool hasObject     = (frameCtrl & 0x0040) != 0;

            if (isEncrypted) { ctx.sensorText = "Encrypted"; return; }
            if (!hasObject) return;

            size_t idx = 5;
            if (hasMac) idx += 6;
            if (hasCapability) {
                if (idx >= len) return;
                uint8_t cap = buf[idx++];
                if ((cap & 0x20) != 0) idx += 2;
            }

            while (idx + 3 <= len) {
                uint16_t objId = buf[idx] | (buf[idx + 1] << 8);
                uint8_t objLen = buf[idx + 2];
                idx += 3;
                if (idx + objLen > len) break;

                if (objId == 0x1004 && objLen >= 2) {
                    ctx.hasTemp = true;
                    ctx.tempC = (int16_t)(buf[idx] | (buf[idx + 1] << 8)) / 10.0f;
                } else if (objId == 0x1006 && objLen >= 2) {
                    ctx.hasHum = true;
                    ctx.humidity = (buf[idx] | (buf[idx + 1] << 8)) / 10.0f;
                } else if (objId == 0x100A && objLen >= 1) {
                    ctx.hasBatt = true;
                    ctx.battery = buf[idx];
                } else if (objId == 0x100D && objLen >= 4) {
                    ctx.hasTemp = true;
                    ctx.tempC = (int16_t)(buf[idx] | (buf[idx + 1] << 8)) / 10.0f;
                    ctx.hasHum = true;
                    ctx.humidity = (buf[idx + 2] | (buf[idx + 3] << 8)) / 10.0f;
                }
                idx += objLen;
            }
            return;
        }

        // 2. Qingping (0xFDCD)
        if (sUuid == 0xFDCD && len >= 8) {
            ctx.vendor = "Xiaomi/Qingping";
            ctx.category = "sensor";
            size_t idx = 8;
            while (idx + 2 <= len) {
                uint8_t dataId  = buf[idx];
                uint8_t dataLen = buf[idx + 1];
                idx += 2;
                if (idx + dataLen > len) break;

                if (dataId == 0x01 && dataLen >= 4) {
                    ctx.hasTemp = true;
                    ctx.tempC = (int16_t)(buf[idx] | (buf[idx + 1] << 8)) / 10.0f;
                    ctx.hasHum = true;
                    ctx.humidity = (buf[idx + 2] | (buf[idx + 3] << 8)) / 10.0f;
                } else if (dataId == 0x02 && dataLen >= 1) {
                    ctx.hasBatt = true;
                    ctx.battery = buf[idx];
                }
                idx += dataLen;
            }
            return;
        }

        // 3. PVVX / ATC (0x181A)
        if (sUuid == 0x181A) {
            ctx.vendor = "Xiaomi/Qingping";
            ctx.category = "sensor";
            if (len == 15) {
                ctx.hasTemp = true;
                ctx.tempC = (int16_t)(buf[6] | (buf[7] << 8)) / 100.0f;
                ctx.hasHum = true;
                ctx.humidity = (buf[8] | (buf[9] << 8)) / 100.0f;
                ctx.hasBatt = true;
                ctx.battery = buf[12];
            } else if (len == 13) {
                ctx.hasTemp = true;
                ctx.tempC = (int16_t)((buf[6] << 8) | buf[7]) / 10.0f;
                ctx.hasHum = true;
                ctx.humidity = buf[8];
                ctx.hasBatt = true;
                ctx.battery = buf[9];
            }
            return;
        }

        // 4. BTHome v2 (0xFCD2)
        if (sUuid == 0xFCD2 && len >= 3 && (buf[0] & 0x01) == 0 && (buf[0] & 0xE0) == 0x40) {
            ctx.category = "sensor";
            size_t idx = 1;
            while (idx < len) {
                uint8_t objId = buf[idx++];
                if (objId == 0x01 && idx < len) {
                    ctx.hasBatt = true;
                    ctx.battery = buf[idx++];
                } else if (objId == 0x02 && idx + 1 < len) {
                    ctx.hasTemp = true;
                    ctx.tempC = (int16_t)(buf[idx] | (buf[idx + 1] << 8)) / 100.0f;
                    idx += 2;
                } else if (objId == 0x03 && idx + 1 < len) {
                    ctx.hasHum = true;
                    ctx.humidity = (buf[idx] | (buf[idx + 1] << 8)) / 100.0f;
                    idx += 2;
                } else if (objId == 0x2E && idx < len) {
                    ctx.hasHum = true;
                    ctx.humidity = buf[idx++];
                } else if (objId == 0x45 && idx + 1 < len) {
                    ctx.hasTemp = true;
                    ctx.tempC = (int16_t)(buf[idx] | (buf[idx + 1] << 8)) / 10.0f;
                    idx += 2;
                } else {
                    break;
                }
            }
        }
    }

    static void parseBlePayload(const uint8_t* payload, size_t payloadLen, const String &addrStr, ParseContext &ctx) {
        if (!payload || payloadLen == 0) return;
        (void)addrStr;

        size_t idx = 0;
        while (idx < payloadLen) {
            uint8_t adLen = payload[idx];
            if (adLen == 0 || idx + 1 + adLen > payloadLen) break;
            uint8_t adType = payload[idx + 1];
            const uint8_t* adData = &payload[idx + 2];
            uint8_t dataLen = adLen - 1;

            if ((adType == 0x08 || adType == 0x09) && ctx.devName.isEmpty() && dataLen > 0) {
                char nameBuf[33];
                size_t cLen = (dataLen < 32) ? dataLen : 32;
                memcpy(nameBuf, adData, cLen);
                nameBuf[cLen] = '\0';
                ctx.devName = String(nameBuf);
            } else if (adType == 0x0A && dataLen >= 1 && ctx.txPower == 127) {
                ctx.txPower = (int8_t)adData[0];
            } else if (adType == 0x19 && dataLen >= 2 && !ctx.hasAppearance) {
                ctx.appearance = adData[0] | (adData[1] << 8);
                ctx.hasAppearance = true;
            } else if (adType == 0x02 || adType == 0x03) {
                for (size_t s = 0; s + 1 < dataLen; s += 2) {
                    uint16_t uuid = adData[s] | (adData[s + 1] << 8);
                    if (ctx.primaryServiceUuid == 0) ctx.primaryServiceUuid = uuid;
                    classifyServiceUuid(uuid, ctx.vendor, ctx.category, ctx.devName, ctx.protoBle5Hint);
                }
            } else if (adType == 0x16 && dataLen >= 2) {
                uint16_t sUuid = adData[0] | (adData[1] << 8);
                if (ctx.primaryServiceUuid == 0) ctx.primaryServiceUuid = sUuid;
                if (sUuid == 0xFEAA && dataLen >= 3) {
                    ctx.vendor = "Google";
                    ctx.category = "beacon";
                    if (adData[2] == 0x00 && dataLen >= 19) {
                        char buf[34];
                        snprintf(buf, sizeof(buf), "EDDY_%02X%02X%02X%02X%02X%02X",
                                 adData[13], adData[14], adData[15], adData[16], adData[17], adData[18]);
                        ctx.beaconId = String(buf);
                        if (ctx.devName.isEmpty()) ctx.devName = "Eddystone Beacon";
                    } else if (ctx.devName.isEmpty()) {
                        ctx.devName = "Eddystone URL/TLM";
                    }
                } else {
                    classifyServiceUuid(sUuid, ctx.vendor, ctx.category, ctx.devName, ctx.protoBle5Hint);
                    if (dataLen > 2) {
                        parseEnvironmentalServiceData(sUuid, adData + 2, dataLen - 2, ctx);
                    }
                }
            } else if (adType == 0xFF && dataLen >= 2) {
                ctx.companyId = adData[0] | (adData[1] << 8);
                if (dataLen >= 3) ctx.mfrSubType = adData[2];

                if (ctx.companyId == 0x004C) {
                    ctx.vendor = "Apple";
                    if (dataLen >= 4) {
                        uint8_t appleType = adData[2];
                        if (appleType == 0x02 && dataLen >= 25) {
                            ctx.category = "beacon";
                            ctx.protoBle5Hint = -1;
                            uint16_t major = (adData[20] << 8) | adData[21];
                            uint16_t minor = (adData[22] << 8) | adData[23];
                            char bBuf[32];
                            snprintf(bBuf, sizeof(bBuf), "IBEACON:%u:%u", major, minor);
                            ctx.beaconId = String(bBuf);
                            if (ctx.devName.isEmpty()) ctx.devName = "iBeacon";
                        } else {
                            if (ctx.protoBle5Hint == 0) ctx.protoBle5Hint = 1;
                            if (appleType == 0x12) {
                                ctx.category = "beacon";
                                if (ctx.devName.isEmpty()) ctx.devName = "Apple Find My / AirTag";
                                if (dataLen >= 7) {
                                    char bBuf[32];
                                    snprintf(bBuf, sizeof(bBuf), "AIRTAG:%02X%02X%02X%02X",
                                             adData[3], adData[4], adData[5], adData[6]);
                                    ctx.beaconId = String(bBuf);
                                }
                            } else if (appleType == 0x16) {
                                ctx.category = "beacon";
                                if (ctx.devName.isEmpty()) ctx.devName = "Apple Find My Accessory";
                            } else if (appleType == 0x10) {
                                ctx.category = "smartphone";
                                if (ctx.devName.isEmpty()) ctx.devName = "Apple Nearby Info";
                            } else if (appleType == 0x07) {
                                ctx.category = "audio";
                                if (ctx.devName.isEmpty()) ctx.devName = "AirPods / Beats";
                            } else if (appleType == 0x05) {
                                ctx.category = "smartphone";
                                if (ctx.devName.isEmpty()) ctx.devName = "Apple AirDrop";
                            } else if (appleType == 0x09) {
                                ctx.category = "audio";
                                if (ctx.devName.isEmpty()) ctx.devName = "AirPlay Target";
                            } else if (appleType == 0x0C) {
                                ctx.category = "smartphone";
                                if (ctx.devName.isEmpty()) ctx.devName = "Apple Handoff";
                            } else if (ctx.category == "other") {
                                ctx.category = "smartphone";
                                if (ctx.devName.isEmpty()) ctx.devName = "Apple Device";
                            }
                        }
                    } else if (ctx.category == "other") {
                        ctx.category = "smartphone";
                        if (ctx.protoBle5Hint == 0) ctx.protoBle5Hint = 1;
                        if (ctx.devName.isEmpty()) ctx.devName = "Apple Device";
                    }
                } else if (ctx.companyId == 0x0006) {
                    ctx.vendor = "Microsoft";
                    ctx.category = "computer";
                    if (ctx.protoBle5Hint == 0) ctx.protoBle5Hint = 1;
                    if (ctx.devName.isEmpty()) ctx.devName = (dataLen >= 4 && adData[2] == 0x01 && adData[3] == 0x09) ? "Windows CDP / Nearby" : "Windows / Swift Pair";
                } else if (ctx.companyId == 0x00E0) {
                    ctx.vendor = "Google";
                    ctx.category = "smartphone";
                    if (ctx.protoBle5Hint == 0) ctx.protoBle5Hint = 1;
                    if (ctx.devName.isEmpty()) ctx.devName = "Google Fast Pair / Android";
                } else if (ctx.companyId == 0x0075) {
                    ctx.vendor = "Samsung";
                    ctx.category = "smartphone";
                    if (ctx.protoBle5Hint == 0) ctx.protoBle5Hint = 1;
                    if (ctx.devName.isEmpty()) ctx.devName = "Samsung Galaxy / SmartThings";
                } else if (ctx.companyId == 0x038F) {
                    ctx.vendor = "Xiaomi";
                    if (ctx.category == "other") ctx.category = "wearable";
                    if (ctx.devName.isEmpty()) ctx.devName = "Xiaomi Device";
                } else if (ctx.companyId == 0x0157) {
                    ctx.vendor = "Huami/Amazfit";
                    ctx.category = "wearable";
                    if (ctx.devName.isEmpty()) ctx.devName = "Amazfit Wearable";
                } else if (ctx.companyId == 0x0087) {
                    ctx.vendor = "Garmin";
                    ctx.category = "wearable";
                } else if (ctx.companyId == 0x01DA) {
                    ctx.vendor = "Logitech";
                    ctx.category = "peripheral";
                } else if (ctx.companyId == 0x0059) {
                    ctx.vendor = "Nordic";
                } else if (ctx.companyId == 0x02E5) {
                    ctx.vendor = "Espressif";
                } else if (ctx.companyId == 0x0171) {
                    ctx.vendor = "Amazon";
                }
            }

            idx += 1 + adLen;
        }
    }

    static void classifyServiceUuid(uint16_t uuid, String &vendor, String &category, String &devName, int8_t &protoBle5Hint) {
        switch (uuid) {
            case 0x180D:
                category = "wearable";
                if (devName.isEmpty()) devName = "Heart Rate Monitor";
                break;
            case 0x1812:
                category = "peripheral";
                if (devName.isEmpty()) devName = "BLE Keyboard / Mouse";
                break;
            case 0x180F:
                if (category == "other") category = "wearable";
                break;
            case 0x181A:
                category = "sensor";
                protoBle5Hint = -1;
                break;
            case 0xFE95:
            case 0xFDCD:
                vendor = "Xiaomi/Qingping";
                category = "sensor";
                protoBle5Hint = -1;
                break;
            case 0xFCD2:
                category = "sensor";
                protoBle5Hint = -1;
                break;
            case 0xFFE0:
                if (protoBle5Hint == 0) protoBle5Hint = -1;
                break;
            case 0xFFF6:
                category = "beacon";
                if (protoBle5Hint == 0) protoBle5Hint = 1;
                if (devName.isEmpty()) devName = "Matter BLE Commissioning";
                break;
            case 0xFE2C:
            case 0xFEF3:
                vendor = "Google";
                category = "smartphone";
                if (protoBle5Hint == 0) protoBle5Hint = 1;
                if (devName.isEmpty()) devName = "Google Fast Pair";
                break;
            case 0xFD6F:
                category = "smartphone";
                if (devName.isEmpty()) devName = "Exposure Notification";
                break;
            case 0xFEED:
                vendor = "Tile";
                category = "beacon";
                if (devName.isEmpty()) devName = "Tile Tracker";
                break;
            default:
                break;
        }
    }

#if defined(HAS_CLASSIC_BT)
    struct ClassicGapState {
        std::vector<ClassicBtDeviceRecord> devices;
        SemaphoreHandle_t mutex = nullptr;
        SemaphoreHandle_t doneSem = nullptr;
    };

    static ClassicGapState*& classicGapState() {
        static ClassicGapState* s = nullptr;
        return s;
    }

    static void classicGapCallback(esp_bt_gap_cb_event_t event, esp_bt_gap_cb_param_t *param) {
        ClassicGapState* st = classicGapState();
        if (!st) return;

        if (event == ESP_BT_GAP_DISC_RES_EVT) {
            char addrBuf[18];
            snprintf(addrBuf, sizeof(addrBuf), "%02X:%02X:%02X:%02X:%02X:%02X",
                     param->disc_res.bda[0], param->disc_res.bda[1], param->disc_res.bda[2],
                     param->disc_res.bda[3], param->disc_res.bda[4], param->disc_res.bda[5]);

            String name;
            uint32_t cod = 0;
            int8_t rssi = -100;
            bool hasCod = false;
            bool hasRssi = false;

            for (int i = 0; i < param->disc_res.num_prop; i++) {
                esp_bt_gap_dev_prop_t *p = &param->disc_res.prop[i];
                if (p->type == ESP_BT_GAP_DEV_PROP_COD && p->len >= 4) {
                    cod = *(uint32_t *)p->val;
                    hasCod = true;
                } else if (p->type == ESP_BT_GAP_DEV_PROP_RSSI && p->len >= 1) {
                    rssi = *(int8_t *)p->val;
                    hasRssi = true;
                } else if (p->type == ESP_BT_GAP_DEV_PROP_BDNAME && p->len > 0) {
                    name = String((const char *)p->val).substring(0, p->len);
                } else if (p->type == ESP_BT_GAP_DEV_PROP_EIR && p->len > 0 && name.isEmpty()) {
                    uint8_t eirLen = 0;
                    uint8_t *eirName = esp_bt_gap_resolve_eir_data((uint8_t *)p->val, ESP_BT_EIR_TYPE_CMPL_LOCAL_NAME, &eirLen);
                    if (!eirName) {
                        eirName = esp_bt_gap_resolve_eir_data((uint8_t *)p->val, ESP_BT_EIR_TYPE_SHORT_LOCAL_NAME, &eirLen);
                    }
                    if (eirName && eirLen > 0) {
                        char tmp[65];
                        uint8_t copyLen = eirLen < 64 ? eirLen : 64;
                        memcpy(tmp, eirName, copyLen);
                        tmp[copyLen] = '\0';
                        name = String(tmp);
                    }
                }
            }

            if (st->mutex && xSemaphoreTake(st->mutex, pdMS_TO_TICKS(50)) == pdTRUE) {
                bool found = false;
                for (auto &d : st->devices) {
                    if (d.address == addrBuf) {
                        if (!name.isEmpty()) d.name = name;
                        if (hasCod) {
                            d.cod = cod;
                            d.dev_class = decodeCod(cod);
                        }
                        if (hasRssi) d.rssi = rssi;
                        found = true;
                        break;
                    }
                }
                if (!found) {
                    ClassicBtDeviceRecord rec;
                    rec.address = addrBuf;
                    rec.name = name;
                    rec.cod = cod;
                    rec.dev_class = decodeCod(cod);
                    rec.rssi = rssi;
                    st->devices.push_back(std::move(rec));
                }
                xSemaphoreGive(st->mutex);
            }
        } else if (event == ESP_BT_GAP_DISC_STATE_CHANGED_EVT) {
            if (param->disc_st_chg.state == ESP_BT_GAP_DISCOVERY_STOPPED && st->doneSem) {
                xSemaphoreGive(st->doneSem);
            }
        }
    }
#endif

    static void scanClassic(BluetoothScanResult &result, uint32_t durationMs) {
#if defined(HAS_CLASSIC_BT)
        if (ESP.getFreeHeap() < 35000) {
            Serial.printf("[Bluetooth] Warning: Low heap (%u bytes), skipping Classic BT scan.\n",
                          (unsigned)ESP.getFreeHeap());
            return;
        }

        if (!btStarted() && !btStart()) {
            Serial.println(F("[Bluetooth] Warning: Classic BT controller initialization failed."));
            return;
        }
        if (esp_bluedroid_get_status() == ESP_BLUEDROID_STATUS_UNINITIALIZED) {
            if (esp_bluedroid_init() != ESP_OK) {
                Serial.println(F("[Bluetooth] Warning: Bluedroid init failed for Classic BT."));
                return;
            }
        }
        if (esp_bluedroid_get_status() != ESP_BLUEDROID_STATUS_ENABLED) {
            if (esp_bluedroid_enable() != ESP_OK) {
                Serial.println(F("[Bluetooth] Warning: Bluedroid enable failed for Classic BT."));
                return;
            }
        }

        ClassicGapState state;
        state.mutex = xSemaphoreCreateMutex();
        state.doneSem = xSemaphoreCreateBinary();
        classicGapState() = &state;

        esp_bt_gap_set_scan_mode(ESP_BT_NON_CONNECTABLE, ESP_BT_NON_DISCOVERABLE);
        esp_bt_gap_register_callback(classicGapCallback);

        uint8_t inqLen = (uint8_t)((durationMs + 1279) / 1280);
        if (inqLen < 1) inqLen = 1;
        if (inqLen > 0x30) inqLen = 0x30;

        if (esp_bt_gap_start_discovery(ESP_BT_INQ_MODE_GENERAL_INQUIRY, inqLen, 0) == ESP_OK) {
            if (state.doneSem) {
                if (xSemaphoreTake(state.doneSem, pdMS_TO_TICKS(durationMs + 1500)) != pdTRUE) {
                    esp_bt_gap_cancel_discovery();
                    xSemaphoreTake(state.doneSem, pdMS_TO_TICKS(500));
                }
            }
        } else {
            Serial.println(F("[Bluetooth] Warning: Classic BT discovery start failed."));
        }

        esp_bt_gap_register_callback(nullptr);
        classicGapState() = nullptr;

        if (state.mutex && xSemaphoreTake(state.mutex, pdMS_TO_TICKS(100)) == pdTRUE) {
            result.classic_total = (uint16_t)state.devices.size();
            result.classic_devices = std::move(state.devices);
            xSemaphoreGive(state.mutex);
        }

        if (state.mutex) vSemaphoreDelete(state.mutex);
        if (state.doneSem) vSemaphoreDelete(state.doneSem);

        if (esp_bluedroid_get_status() == ESP_BLUEDROID_STATUS_ENABLED) {
            esp_bluedroid_disable();
        }
        if (esp_bluedroid_get_status() == ESP_BLUEDROID_STATUS_INITIALIZED) {
            esp_bluedroid_deinit();
        }

        for (size_t i = 0; i < result.classic_devices.size(); i++) {
            size_t best = i;
            for (size_t j = i + 1; j < result.classic_devices.size(); j++) {
                if (result.classic_devices[j].rssi > result.classic_devices[best].rssi) best = j;
            }
            if (best != i) std::swap(result.classic_devices[i], result.classic_devices[best]);
        }

        if (result.classic_devices.size() > 10) {
            result.classic_devices.resize(10);
        }
#else
        (void)durationMs;
        result.classic_total = 0;
#endif
    }
};
