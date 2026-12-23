#pragma once

#include <Arduino.h>
#include <esp_partition.h>
#include <vector>
#include <ArduinoJson.h>
#include "app_state.h"
#include "api_client.h"

#define CHAN_HIST_MAGIC    0x43484953 // "CHIS" (Channel History)
#define CHAN_HIST_OFFSET   0x1000     // Partition offset: Sectors 1..4 in 'spiffs' partition (16 KB)
#define CHAN_HIST_SECTORS  4
#define CHAN_HIST_SLOTS    48         // 48 half-hour slots per 24 hours (48 * 30 min = 1440 min = 24h)
#define CHAN_HIST_CHANS    13         // Wi-Fi 2.4 GHz channels 1..13
#if defined(SOC_WIFI_SUPPORT_5G) && SOC_WIFI_SUPPORT_5G
#define CHAN_HIST_5G_CHANS 25         // Wi-Fi 5 GHz channels (UNII-1, 2, 2e, 3)

static const uint8_t CHAN_HIST_5G_LIST[CHAN_HIST_5G_CHANS] = {
    36, 40, 44, 48,
    52, 56, 60, 64,
    100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 144,
    149, 153, 157, 161, 165
};

struct Channel5gSummary {
    uint8_t airtime_pct;        // 0..100% average airtime
    uint8_t unique_transmitters;// 0..255 average unique MACs
};
#endif

struct ChannelMetricsSummary {
    uint8_t airtime_pct;        // 0..100% average airtime
    uint8_t unique_transmitters;// 0..255 average unique MACs
    uint16_t mgmt_frames;       // Average management frame count
    uint16_t data_frames;       // Average data frame count
    uint16_t ctrl_frames;       // Average control frame count
    uint16_t rssi_hist[4];      // 4-bracket RSSI histogram (< -80, -80..-71, -70..-61, >= -60 dBm)
};

struct ChannelSlotRecord {
    uint32_t timestamp;         // UTC epoch timestamp of 30-min window start (or 0 if recorded before NTP sync)
    uint32_t relative_sec;      // esp_timer / millis uptime seconds when recorded
    uint8_t  transmitted;       // 1 = successfully submitted to worker, 0 = pending transmission
    uint8_t  sample_count;      // number of cycles averaged in this 30-min slot
    uint8_t  valid;             // 1 = slot contains valid data, 0 = empty
    uint8_t  has_5g;            // 1 = slot contains 5 GHz channel averages, 0 = 2.4 GHz only
    uint16_t ble_unique_devices;// unique BLE devices count (max in 30-min slot)
    uint16_t ble_random_macs;   // random BLE MACs count (max in 30-min slot)
    uint16_t classic_devices;   // classic Bluetooth devices count (max in 30-min slot)
    uint16_t battery_mv;        // battery voltage in mV (or 0 if none)
    uint16_t max_airtime_pct;   // overall max airtime percentage across scanned channels
    ChannelMetricsSummary channels[CHAN_HIST_CHANS]; // 13 channels (index 0 for Ch 1 .. index 12 for Ch 13)
#if defined(SOC_WIFI_SUPPORT_5G) && SOC_WIFI_SUPPORT_5G
    Channel5gSummary channels_5g[CHAN_HIST_5G_CHANS]; // 25 5 GHz channels
#endif
};

struct ChannelHistoryHeader {
    uint32_t magic;
    uint32_t version;
    uint32_t slot_count;
    uint32_t reserved;
};

class ChannelHistoryManager {
public:
    static ChannelHistoryManager& instance() {
        static ChannelHistoryManager inst;
        return inst;
    }

    bool begin() {
        const esp_partition_t *part = getPartition();
        if (!part) {
            Serial.println(F("[ChannelHistory] Error: Data partition 'spiffs' not found!"));
            return false;
        }

        ChannelHistoryHeader hdr;
        if (esp_partition_read(part, CHAN_HIST_OFFSET, &hdr, sizeof(hdr)) != ESP_OK ||
            hdr.magic != CHAN_HIST_MAGIC || hdr.version != 4 || hdr.slot_count != CHAN_HIST_SLOTS) {
            Serial.println(F("[ChannelHistory] Formatting clean 48-slot 30-min history buffer in flash..."));
            memset(_slots, 0, sizeof(_slots));
            saveToFlash();
        } else {
            if (esp_partition_read(part, CHAN_HIST_OFFSET + sizeof(hdr), _slots, sizeof(_slots)) != ESP_OK) {
                Serial.println(F("[ChannelHistory] Failed reading slots from flash, reinitializing"));
                memset(_slots, 0, sizeof(_slots));
                saveToFlash();
            } else {
                uint8_t validCount = 0;
                uint8_t pendingCount = 0;
                for (int i = 0; i < CHAN_HIST_SLOTS; i++) {
                    if (_slots[i].valid) {
                        validCount++;
                        if (!_slots[i].transmitted) pendingCount++;
                    }
                }
                Serial.printf("[ChannelHistory] Flash storage ready: %u valid 30-min records (%u pending transmission)\n",
                              (unsigned)validCount, (unsigned)pendingCount);
            }
        }
        return true;
    }

    // Accumulates cycle measurements into the corresponding 30-minute average/max slot
    void recordCycle(const std::vector<ChannelUtilizationItem> &items,
                     uint16_t bleUniqueDevices,
                     uint16_t bleRandomMacs,
                     uint16_t classicDevices,
                     uint16_t batteryMv,
                     uint64_t epoch) {
        if (items.empty() && bleUniqueDevices == 0 && bleRandomMacs == 0 && classicDevices == 0 && batteryMv == 0) return;

        uint32_t uptimeSec = millis() / 1000;
        uint32_t slotTs = 0;
        uint8_t slotIdx = 0;

        if (epoch >= 1700000000) {
            slotTs = (uint32_t)((epoch / 1800) * 1800);
            slotIdx = (uint8_t)((epoch / 1800) % CHAN_HIST_SLOTS);
        } else {
            slotTs = 0;
            slotIdx = (uint8_t)((uptimeSec / 1800) % CHAN_HIST_SLOTS);
        }

        ChannelSlotRecord &slot = _slots[slotIdx];

        // Determine if we are updating an existing active slot within the same 30-minute interval
        bool sameWindow = false;
        if (slot.valid) {
            if (slotTs > 0 && slot.timestamp == slotTs) {
                sameWindow = true;
            } else if (slotTs == 0 && slot.timestamp == 0 && (uptimeSec >= slot.relative_sec) && ((uptimeSec - slot.relative_sec) < 1800)) {
                sameWindow = true;
            }
        }

        if (sameWindow) {
            if (!items.empty()) {
                uint8_t n = slot.sample_count;
                uint8_t nextN = (n < 255) ? (n + 1) : 255;

                if (n == 0) {
                    // First real channel measurement in this slot
                    for (const auto &it : items) {
                        if (it.channel >= 1 && it.channel <= CHAN_HIST_CHANS) {
                            auto &cm = slot.channels[it.channel - 1];
                            cm.airtime_pct = (uint8_t)round(it.airtime_pct);
                            cm.unique_transmitters = (it.unique_transmitters > 255) ? 255 : (uint8_t)it.unique_transmitters;
                            cm.mgmt_frames = (it.mgmt_frames > 65535) ? 65535 : (uint16_t)it.mgmt_frames;
                            cm.data_frames = (it.data_frames > 65535) ? 65535 : (uint16_t)it.data_frames;
                            cm.ctrl_frames = (it.ctrl_frames > 65535) ? 65535 : (uint16_t)it.ctrl_frames;
                            for (int h = 0; h < 4; h++) {
                                cm.rssi_hist[h] = (it.rssi_hist[h] > 65535) ? 65535 : (uint16_t)it.rssi_hist[h];
                            }
                            if (cm.airtime_pct > slot.max_airtime_pct) {
                                slot.max_airtime_pct = cm.airtime_pct;
                            }
#if defined(SOC_WIFI_SUPPORT_5G) && SOC_WIFI_SUPPORT_5G
                        } else {
                            int8_t idx5g = find5gIndex(it.channel);
                            if (idx5g >= 0) {
                                slot.has_5g = 1;
                                auto &c5 = slot.channels_5g[idx5g];
                                c5.airtime_pct = (uint8_t)round(it.airtime_pct);
                                c5.unique_transmitters = (it.unique_transmitters > 255) ? 255 : (uint8_t)it.unique_transmitters;
                                if (c5.airtime_pct > slot.max_airtime_pct) {
                                    slot.max_airtime_pct = c5.airtime_pct;
                                }
                            }
#endif
                        }
                    }
                    slot.sample_count = 1;
                } else {
                    for (const auto &it : items) {
                        if (it.channel >= 1 && it.channel <= CHAN_HIST_CHANS) {
                            auto &cm = slot.channels[it.channel - 1];
                            cm.airtime_pct = (uint8_t)(((uint32_t)cm.airtime_pct * n + (uint32_t)round(it.airtime_pct)) / nextN);
                            cm.unique_transmitters = (uint8_t)(((uint32_t)cm.unique_transmitters * n + (it.unique_transmitters > 255 ? 255 : it.unique_transmitters)) / nextN);
                            cm.mgmt_frames = (uint16_t)(((uint32_t)cm.mgmt_frames * n + it.mgmt_frames) / nextN);
                            cm.data_frames = (uint16_t)(((uint32_t)cm.data_frames * n + it.data_frames) / nextN);
                            cm.ctrl_frames = (uint16_t)(((uint32_t)cm.ctrl_frames * n + it.ctrl_frames) / nextN);
                            for (int h = 0; h < 4; h++) {
                                cm.rssi_hist[h] = (uint16_t)(((uint32_t)cm.rssi_hist[h] * n + it.rssi_hist[h]) / nextN);
                            }
                            if (cm.airtime_pct > slot.max_airtime_pct) {
                                slot.max_airtime_pct = cm.airtime_pct;
                            }
#if defined(SOC_WIFI_SUPPORT_5G) && SOC_WIFI_SUPPORT_5G
                        } else {
                            int8_t idx5g = find5gIndex(it.channel);
                            if (idx5g >= 0) {
                                slot.has_5g = 1;
                                auto &c5 = slot.channels_5g[idx5g];
                                c5.airtime_pct = (uint8_t)(((uint32_t)c5.airtime_pct * n + (uint32_t)round(it.airtime_pct)) / nextN);
                                c5.unique_transmitters = (uint8_t)(((uint32_t)c5.unique_transmitters * n + (it.unique_transmitters > 255 ? 255 : it.unique_transmitters)) / nextN);
                                if (c5.airtime_pct > slot.max_airtime_pct) {
                                    slot.max_airtime_pct = c5.airtime_pct;
                                }
                            }
#endif
                        }
                    }
                    slot.sample_count = nextN;
                }
                slot.transmitted = 0; // New channel cycle added to 30-min record; mark pending upload
            }
            if (bleUniqueDevices > slot.ble_unique_devices) slot.ble_unique_devices = bleUniqueDevices;
            if (bleRandomMacs > slot.ble_random_macs) slot.ble_random_macs = bleRandomMacs;
            if (classicDevices > slot.classic_devices) slot.classic_devices = classicDevices;
            if (batteryMv > 0) slot.battery_mv = batteryMv;

            Serial.printf("[ChannelHistory] Averaged cycle into 30-min slot %u (sample count: %u, BLE: %u, RPA: %u, Classic: %u, Bat: %u mV)\n",
                          (unsigned)slotIdx, (unsigned)slot.sample_count, (unsigned)slot.ble_unique_devices,
                          (unsigned)slot.ble_random_macs, (unsigned)slot.classic_devices, (unsigned)slot.battery_mv);
        } else {
            // New 30-minute interval: reset slot and populate initial measurement
            slot.valid = 1;
            slot.has_5g = 0;
            slot.timestamp = slotTs;
            slot.relative_sec = uptimeSec;
            slot.sample_count = items.empty() ? 0 : 1;
            slot.transmitted = items.empty() ? 1 : 0; // Don't trigger upload of unmeasured empty slot
            slot.ble_unique_devices = bleUniqueDevices;
            slot.ble_random_macs = bleRandomMacs;
            slot.classic_devices = classicDevices;
            slot.battery_mv = batteryMv;
            slot.max_airtime_pct = 0;
            memset(slot.channels, 0, sizeof(slot.channels));
#if defined(SOC_WIFI_SUPPORT_5G) && SOC_WIFI_SUPPORT_5G
            memset(slot.channels_5g, 0, sizeof(slot.channels_5g));
#endif

            if (!items.empty()) {
                for (const auto &it : items) {
                    if (it.channel >= 1 && it.channel <= CHAN_HIST_CHANS) {
                        auto &cm = slot.channels[it.channel - 1];
                        cm.airtime_pct = (uint8_t)round(it.airtime_pct);
                        cm.unique_transmitters = (it.unique_transmitters > 255) ? 255 : (uint8_t)it.unique_transmitters;
                        cm.mgmt_frames = (it.mgmt_frames > 65535) ? 65535 : (uint16_t)it.mgmt_frames;
                        cm.data_frames = (it.data_frames > 65535) ? 65535 : (uint16_t)it.data_frames;
                        cm.ctrl_frames = (it.ctrl_frames > 65535) ? 65535 : (uint16_t)it.ctrl_frames;
                        for (int h = 0; h < 4; h++) {
                            cm.rssi_hist[h] = (it.rssi_hist[h] > 65535) ? 65535 : (uint16_t)it.rssi_hist[h];
                        }
                        if (cm.airtime_pct > slot.max_airtime_pct) {
                            slot.max_airtime_pct = cm.airtime_pct;
                        }
#if defined(SOC_WIFI_SUPPORT_5G) && SOC_WIFI_SUPPORT_5G
                    } else {
                        int8_t idx5g = find5gIndex(it.channel);
                        if (idx5g >= 0) {
                            slot.has_5g = 1;
                            auto &c5 = slot.channels_5g[idx5g];
                            c5.airtime_pct = (uint8_t)round(it.airtime_pct);
                            c5.unique_transmitters = (it.unique_transmitters > 255) ? 255 : (uint8_t)it.unique_transmitters;
                            if (c5.airtime_pct > slot.max_airtime_pct) {
                                slot.max_airtime_pct = c5.airtime_pct;
                            }
                        }
#endif
                    }
                }
            }
            Serial.printf("[ChannelHistory] Initialized 30-min slot %u (timestamp: %u, BLE: %u, RPA: %u, Classic: %u, Bat: %u mV)\n",
                          (unsigned)slotIdx, (unsigned)slotTs, (unsigned)slot.ble_unique_devices,
                          (unsigned)slot.ble_random_macs, (unsigned)slot.classic_devices, (unsigned)slot.battery_mv);
        }
    }

    // Calibrates timestamps of slots recorded while offline once NTP sync succeeds
    void calibrateTimestamps(uint64_t currentEpoch) {
        if (currentEpoch < 1700000000) return;
        uint8_t currentSlotIdx = (uint8_t)((currentEpoch / 1800) % CHAN_HIST_SLOTS);
        for (int i = 0; i < CHAN_HIST_SLOTS; i++) {
            if (_slots[i].valid && _slots[i].timestamp < 1700000000) {
                // Calculate how many 30-min slots ago this slot was recorded
                uint8_t slotsAgo = (currentSlotIdx >= i) ? (currentSlotIdx - i) : (CHAN_HIST_SLOTS + currentSlotIdx - i);
                uint64_t realTs = (currentEpoch >= (uint64_t)slotsAgo * 1800)
                    ? (((currentEpoch - (uint64_t)slotsAgo * 1800) / 1800) * 1800)
                    : ((currentEpoch / 1800) * 1800);
                _slots[i].timestamp = (uint32_t)realTs;
                Serial.printf("[ChannelHistory] Calibrated offline slot %d to UTC %lu (%u slots ago)\n",
                              i, (unsigned long)_slots[i].timestamp, (unsigned)slotsAgo);
            }
        }
    }

    // Submits un-transmitted 30-minute channel history records to worker
    bool submitPendingHistory(const String &workerUrl, const String &token, const String &stationId) {
        if (token.length() == 0) return false;

        std::vector<uint8_t> pendingIndices;
        for (uint8_t i = 0; i < CHAN_HIST_SLOTS; i++) {
            if (_slots[i].valid && !_slots[i].transmitted && _slots[i].timestamp >= 1700000000 && _slots[i].sample_count > 0) {
                pendingIndices.push_back(i);
            }
        }

        if (pendingIndices.empty()) return true;

        Serial.printf("[ChannelHistory] Submitting %u pending 30-min channel records to worker...\n",
                      (unsigned)pendingIndices.size());

        // Batch up to 2 slots when 5 GHz channels are present (or 6 for 2.4 GHz only) to fit TLS record budget
        bool any5g = false;
        for (uint8_t idx : pendingIndices) {
            if (_slots[idx].has_5g) { any5g = true; break; }
        }
        const size_t batchSize = (!psramFound() || ESP.getMaxAllocHeap() < 49152) ? 1 : (any5g ? 2 : 6);
        for (size_t b = 0; b < pendingIndices.size(); b += batchSize) {
            size_t endIdx = std::min(b + batchSize, pendingIndices.size());

            JsonDocument doc;
            JsonArray rootArr = doc.to<JsonArray>();

            for (size_t k = b; k < endIdx; k++) {
                uint8_t idx = pendingIndices[k];
                const auto &slot = _slots[idx];

                JsonObject obj = rootArr.add<JsonObject>();
                obj["station_id"] = stationId;
                obj["timestamp"] = slot.timestamp;

                JsonObject bt = obj["bluetooth"].to<JsonObject>();
                bt["ble_unique_devices"] = slot.ble_unique_devices;
                bt["ble_random_macs"] = slot.ble_random_macs;
                bt["classic_total"] = slot.classic_devices;

                if (slot.battery_mv > 0) {
                    obj["battery_mv"] = slot.battery_mv;
                }

                JsonArray chArr = obj["channel_utilization"].to<JsonArray>();
                for (uint8_t c = 1; c <= CHAN_HIST_CHANS; c++) {
                    const auto &cm = slot.channels[c - 1];
                    JsonObject co = chArr.add<JsonObject>();
                    co["channel"] = c;
                    co["airtime_pct"] = cm.airtime_pct;
                    co["unique_transmitters"] = cm.unique_transmitters;
                    co["mgmt_frames"] = cm.mgmt_frames;
                    co["data_frames"] = cm.data_frames;
                    co["ctrl_frames"] = cm.ctrl_frames;
                    JsonArray rh = co["rssi_hist"].to<JsonArray>();
                    rh.add(cm.rssi_hist[0]);
                    rh.add(cm.rssi_hist[1]);
                    rh.add(cm.rssi_hist[2]);
                    rh.add(cm.rssi_hist[3]);
                }
#if defined(SOC_WIFI_SUPPORT_5G) && SOC_WIFI_SUPPORT_5G
                if (slot.has_5g) {
                    for (uint8_t i5 = 0; i5 < CHAN_HIST_5G_CHANS; i5++) {
                        const auto &c5 = slot.channels_5g[i5];
                        JsonObject co = chArr.add<JsonObject>();
                        co["channel"] = CHAN_HIST_5G_LIST[i5];
                        co["airtime_pct"] = c5.airtime_pct;
                        co["unique_transmitters"] = c5.unique_transmitters;
                        co["mgmt_frames"] = 0;
                        co["data_frames"] = 0;
                        co["ctrl_frames"] = 0;
                    }
                }
#endif
            }

            String payload;
            serializeJson(doc, payload);

            if (ApiClient::uploadTelemetry(workerUrl, token, payload)) {
                for (size_t k = b; k < endIdx; k++) {
                    _slots[pendingIndices[k]].transmitted = 1;
                }
                saveToFlash();
                Serial.printf("[ChannelHistory] Successfully uploaded batch of %u 30-min records.\n",
                              (unsigned)(endIdx - b));
            } else {
                Serial.println(F("[ChannelHistory] Upload batch failed, will retry on next cycle."));
                return false;
            }
        }
        return true;
    }

    void markSlotTransmitted(uint64_t epoch) {
        if (epoch < 1700000000) return;
        uint32_t slotTs = (uint32_t)((epoch / 1800) * 1800);
        uint8_t slotIdx = (uint8_t)((epoch / 1800) % CHAN_HIST_SLOTS);
        if (_slots[slotIdx].valid && _slots[slotIdx].timestamp == slotTs) {
            _slots[slotIdx].transmitted = 1;
        }
    }

    uint8_t getPendingCount() const {
        uint8_t count = 0;
        for (int i = 0; i < CHAN_HIST_SLOTS; i++) {
            if (_slots[i].valid && !_slots[i].transmitted) count++;
        }
        return count;
    }

    // Persists 48-slot 24h history buffer to raw flash partition ONLY when offline
    void saveToFlash() {
        const esp_partition_t *part = getPartition();
        if (!part) return;

        static_assert(sizeof(ChannelHistoryHeader) + sizeof(_slots) <= CHAN_HIST_SECTORS * 4096,
                      "ChannelHistory exceeds allocated flash sectors");

        // Erase 4 sectors (0x1000 to 0x4FFF = 16384 bytes)
        esp_partition_erase_range(part, CHAN_HIST_OFFSET, CHAN_HIST_SECTORS * 4096);

        ChannelHistoryHeader hdr;
        hdr.magic = CHAN_HIST_MAGIC;
        hdr.version = 4;
        hdr.slot_count = CHAN_HIST_SLOTS;
        hdr.reserved = 0;

        esp_partition_write(part, CHAN_HIST_OFFSET, &hdr, sizeof(hdr));
        esp_partition_write(part, CHAN_HIST_OFFSET + sizeof(hdr), _slots, sizeof(_slots));
    }

private:
    ChannelSlotRecord _slots[CHAN_HIST_SLOTS];

#if defined(SOC_WIFI_SUPPORT_5G) && SOC_WIFI_SUPPORT_5G
    static int8_t find5gIndex(uint8_t ch) {
        for (uint8_t i = 0; i < CHAN_HIST_5G_CHANS; i++) {
            if (CHAN_HIST_5G_LIST[i] == ch) return (int8_t)i;
        }
        return -1;
    }
#endif

    ChannelHistoryManager() {
        memset(_slots, 0, sizeof(_slots));
    }

    static const esp_partition_t* getPartition() {
        static const esp_partition_t *part = nullptr;
        if (!part) {
            part = esp_partition_find_first(ESP_PARTITION_TYPE_DATA, ESP_PARTITION_SUBTYPE_DATA_SPIFFS, NULL);
            if (!part) {
                part = esp_partition_find_first(ESP_PARTITION_TYPE_DATA, ESP_PARTITION_SUBTYPE_ANY, "spiffs");
            }
        }
        return part;
    }
};

using ChannelHistory = ChannelHistoryManager;
