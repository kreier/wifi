#pragma once

#include <Arduino.h>
#include <esp_partition.h>
#include <ArduinoJson.h>
#include "app_state.h"

// Raw Partition Telemetry Spool (No LittleFS needed!)
// Partition: 'spiffs' partition in min_spiffs.csv (192 KB / 48 sectors)
// Sector 0 (0..4095): Header & State Table with circular read/write pointers
// Sectors 1..4 (4096..20479): 48-slot 30-minute Channel History Buffer (2.4 GHz + 5 GHz)
// Sectors 5..47 (20480..196607): Circular binary records (172 KB ring buffer)
//
// v3 Improvements:
//   - Proper circular wrap-around (read_offset may exceed write_offset safely)
//   - Strict buffer bounds checks before every write
//   - XOR checksum verified on every read (corrupt records safely skipped)
//   - Full 32-byte SSIDs, int32_t latencies, RSSI, gateway, DNS v4/v6, HTTP targets & BLE 4/5 counts

#define SPOOL_MAGIC_HEADER 0x574D4F4E // "WMON"
#define SPOOL_SCHEMA_VER   3
#define SPOOL_REC_MAGIC    0xAA55
#define SECTOR_SIZE        4096
#define SPOOL_START_OFFSET 0x5000     // Offset 20 KB (Sector 5)
#define SPOOL_MAX_REC_BUF  1280

struct SpoolHeader {
    uint32_t magic;
    uint32_t version;
    uint32_t record_count;
    uint32_t write_offset;
    uint32_t read_offset;
    uint32_t data_bytes;
};

class SpoolManager {
public:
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

    static bool begin() {
        const esp_partition_t *part = getPartition();
        if (!part) {
            Serial.println(F("[RawSpool] ERROR: Data partition 'spiffs' not found!"));
            return false;
        }
        SpoolHeader hdr;
        if (esp_partition_read(part, 0, &hdr, sizeof(hdr)) != ESP_OK) return false;
        if (hdr.magic != SPOOL_MAGIC_HEADER || hdr.version != SPOOL_SCHEMA_VER ||
            hdr.write_offset < SPOOL_START_OFFSET || hdr.write_offset >= part->size ||
            hdr.read_offset < SPOOL_START_OFFSET || hdr.read_offset >= part->size) {
            clearSpool();
        }
        return true;
    }

    static bool hasPendingData() {
        const esp_partition_t *part = getPartition();
        if (!part) return false;
        SpoolHeader hdr;
        if (esp_partition_read(part, 0, &hdr, sizeof(hdr)) != ESP_OK) return false;
        return (hdr.magic == SPOOL_MAGIC_HEADER && hdr.version == SPOOL_SCHEMA_VER && hdr.record_count > 0);
    }

    static uint32_t getRecordCount() {
        const esp_partition_t *part = getPartition();
        if (!part) return 0;
        SpoolHeader hdr;
        if (esp_partition_read(part, 0, &hdr, sizeof(hdr)) != ESP_OK) return 0;
        return (hdr.magic == SPOOL_MAGIC_HEADER && hdr.version == SPOOL_SCHEMA_VER) ? hdr.record_count : 0;
    }

    static bool appendCycle(const CycleTelemetry &cycle) {
        const esp_partition_t *part = getPartition();
        if (!part || part->size <= SPOOL_START_OFFSET + SECTOR_SIZE) return false;

        SpoolHeader hdr;
        if (esp_partition_read(part, 0, &hdr, sizeof(hdr)) != ESP_OK ||
            hdr.magic != SPOOL_MAGIC_HEADER || hdr.version != SPOOL_SCHEMA_VER ||
            hdr.write_offset < SPOOL_START_OFFSET || hdr.write_offset >= part->size ||
            hdr.read_offset < SPOOL_START_OFFSET || hdr.read_offset >= part->size) {
            clearSpool();
            hdr = { SPOOL_MAGIC_HEADER, SPOOL_SCHEMA_VER, 0, SPOOL_START_OFFSET, SPOOL_START_OFFSET, 0 };
        }

        uint8_t buffer[SPOOL_MAX_REC_BUF];
        size_t offset = 0;

        auto ensureSpace = [&](size_t need) -> bool {
            return (offset + need + 1) <= sizeof(buffer); // +1 reserves trailing XOR checksum byte
        };
        auto putBytes = [&](const void *src, size_t n) -> bool {
            if (!ensureSpace(n)) return false;
            if (n > 0) memcpy(buffer + offset, src, n);
            offset += n;
            return true;
        };
        auto putU8 = [&](uint8_t v) -> bool { return putBytes(&v, 1); };
        auto putU16 = [&](uint16_t v) -> bool { return putBytes(&v, 2); };
        auto putU32 = [&](uint32_t v) -> bool { return putBytes(&v, 4); };
        auto putI16 = [&](int16_t v) -> bool { return putBytes(&v, 2); };
        auto putI32 = [&](int32_t v) -> bool { return putBytes(&v, 4); };

        // Header: magic (2), length (2), ts (4), scan_dur (2), bat_mv (2)
        if (!putU16(SPOOL_REC_MAGIC)) return false;
        size_t lenOffset = offset;
        if (!putU16(0)) return false;
        if (!putU32((uint32_t)cycle.timestamp)) return false;
        if (!putU16((uint16_t)(cycle.scan_duration_ms > 65535 ? 65535 : cycle.scan_duration_ms))) return false;
        if (!putU16(cycle.battery_mv)) return false;

        // 1. Channel utilization (up to 40 channels: ch, airtime%, unique_tx)
        uint8_t chanCount = 0;
        size_t chanCountPos = offset;
        if (!putU8(0)) return false;
        if (cycle.has_channel_utilization) {
            for (size_t i = 0; i < cycle.channel_utilization.size() && chanCount < 40; i++) {
                if (!ensureSpace(3)) break;
                const auto &co = cycle.channel_utilization[i];
                uint8_t air = (uint8_t)round(constrain(co.airtime_pct, 0.0f, 100.0f));
                uint8_t tx = (co.unique_transmitters > 255) ? 255 : (uint8_t)co.unique_transmitters;
                putU8(co.channel);
                putU8(air);
                putU8(tx);
                chanCount++;
            }
        }
        buffer[chanCountPos] = chanCount;

        // 2. Monitored Networks (full 32-byte SSID, int32 latencies, RSSI, gateway, DNS v4/v6, HTTP targets)
        uint8_t netCount = 0;
        size_t netCountPos = offset;
        if (!putU8(0)) return false;
        for (size_t i = 0; i < cycle.measurements.size() && netCount < MAX_MONITORED_NETWORKS; i++) {
            const auto &m = cycle.measurements[i];
            uint8_t nslen = (uint8_t)(m.ssid.length() > 32 ? 32 : m.ssid.length());
            uint8_t stlen = (uint8_t)(m.status.length() > 16 ? 16 : m.status.length());
            if (!ensureSpace(1 + nslen + 2 + 1 + 4 * 9 + 1 + stlen)) break;
            putU8(nslen);
            if (nslen > 0) putBytes(m.ssid.c_str(), nslen);
            putI16(m.rssi);
            putU8(m.channel);
            putI32(m.assoc_ms);
            putI32(m.dhcp_ms);
            putI32(m.gateway_ms);
            putI32(m.dns_ipv4_ms);
            putI32(m.dns_ipv6_ms);
            putI32(m.cloudflare_ms);
            putI32(m.google_ms);
            putI32(m.microsoft_ms);
            putI32(m.facebook_ms);
            putI32(m.netflix_ms);
            putU8(stlen);
            if (stlen > 0) putBytes(m.status.c_str(), stlen);
            netCount++;
        }
        buffer[netCountPos] = netCount;

        // 3. Bluetooth summary (incl. BLE 4.x / 5.x / sensors)
        if (!ensureSpace(1 + (cycle.has_bluetooth ? 15 : 0))) return false;
        putU8(cycle.has_bluetooth ? 1 : 0);
        if (cycle.has_bluetooth) {
            putU16(cycle.bluetooth.ble_unique_devices);
            putU16(cycle.bluetooth.ble_random_macs);
            putU16(cycle.bluetooth.ble_public_macs);
            putU16(cycle.bluetooth.ble_total_macs);
            putU16(cycle.bluetooth.ble_4_count);
            putU16(cycle.bluetooth.ble_5_count);
            putU16(cycle.bluetooth.ble_sensors);
            putU8((uint8_t)(cycle.bluetooth.classic_total > 255 ? 255 : cycle.bluetooth.classic_total));
        }

        // Write record length and XOR checksum
        uint16_t recLen = (uint16_t)offset;
        memcpy(buffer + lenOffset, &recLen, 2);
        uint8_t chk = 0;
        for (size_t b = 0; b < offset; b++) chk ^= buffer[b];
        buffer[offset++] = chk;

        const uint32_t ringEnd = part->size;
        const uint32_t totalBytes = offset;

        // If record does not fit before ringEnd, wrap to SPOOL_START_OFFSET and drop overwritten old data cleanly
        if (hdr.write_offset + totalBytes > ringEnd) {
            Serial.println(F("[RawSpool] Ring buffer wrapping to start; overwriting oldest offline sector."));
            // Write a 2-byte end sentinel (0x0000) if room exists so reader wraps immediately
            if (hdr.write_offset + 2 <= ringEnd) {
                uint16_t sentinel = 0;
                esp_partition_write(part, hdr.write_offset, &sentinel, 2);
            }
            if (hdr.record_count > 0 && hdr.read_offset >= hdr.write_offset) {
                hdr.read_offset = SPOOL_START_OFFSET;
            }
            hdr.write_offset = SPOOL_START_OFFSET;
        }

        uint32_t writeStart = hdr.write_offset;
        uint32_t writeEnd = writeStart + totalBytes;

        // Erase any sector touched for the first time (starting at sector boundary or crossing into next sector)
        uint32_t firstSec = writeStart / SECTOR_SIZE;
        uint32_t lastSec = (writeEnd - 1) / SECTOR_SIZE;
        for (uint32_t sec = firstSec; sec <= lastSec; sec++) {
            uint32_t secAddr = sec * SECTOR_SIZE;
            bool enteringNewSector = (secAddr == writeStart) || (sec > firstSec);
            if (enteringNewSector && secAddr < ringEnd) {
                esp_partition_erase_range(part, secAddr, SECTOR_SIZE);
                // If read_offset sat inside the erased sector, skip past it to avoid reading erased bytes
                if (hdr.record_count > 0 && hdr.read_offset >= secAddr && hdr.read_offset < secAddr + SECTOR_SIZE) {
                    uint32_t nextSecAddr = secAddr + SECTOR_SIZE;
                    hdr.read_offset = (nextSecAddr >= ringEnd) ? SPOOL_START_OFFSET : nextSecAddr;
                }
            }
        }

        if (esp_partition_write(part, writeStart, buffer, totalBytes) != ESP_OK) {
            Serial.println(F("[RawSpool] ERROR: Flash write failed"));
            return false;
        }

        hdr.write_offset = writeEnd;
        hdr.record_count++;
        hdr.data_bytes += totalBytes;
        updateHeader(part, hdr);

        Serial.printf("[RawSpool] Appended v3 record (%u bytes, pending: %u, wr: %u, rd: %u)\n",
                      (unsigned)totalBytes, (unsigned)hdr.record_count, (unsigned)hdr.write_offset, (unsigned)hdr.read_offset);
        return true;
    }

    static String readNextBatchJson(const String &stationId, size_t maxBatchRecords,
                                    uint32_t &outNextReadOffset, uint32_t &outBatchCount) {
        outNextReadOffset = 0;
        outBatchCount = 0;
        const esp_partition_t *part = getPartition();
        if (!part) return "";

        SpoolHeader hdr;
        if (esp_partition_read(part, 0, &hdr, sizeof(hdr)) != ESP_OK ||
            hdr.magic != SPOOL_MAGIC_HEADER || hdr.version != SPOOL_SCHEMA_VER || hdr.record_count == 0) {
            return "";
        }

        const uint32_t ringEnd = part->size;
        uint32_t readOffset = hdr.read_offset;
        if (readOffset < SPOOL_START_OFFSET || readOffset >= ringEnd) {
            readOffset = SPOOL_START_OFFSET;
        }

        String json = "[";
        uint32_t count = 0;
        uint32_t scanned = 0;
        bool first = true;

        while (count < maxBatchRecords && scanned < hdr.record_count + 8) {
            if (readOffset == hdr.write_offset && (count > 0 || hdr.record_count == 0)) break;
            if (readOffset + 4 > ringEnd) {
                readOffset = SPOOL_START_OFFSET;
                if (readOffset == hdr.write_offset) break;
            }

            uint16_t magic = 0;
            if (esp_partition_read(part, readOffset, &magic, 2) != ESP_OK) break;

            // Wrap sentinel or erased flash region -> jump to next sector or wrap to start
            if (magic == 0x0000) {
                readOffset = SPOOL_START_OFFSET;
                scanned++;
                continue;
            }
            if (magic != SPOOL_REC_MAGIC) {
                uint32_t nextSec = ((readOffset / SECTOR_SIZE) + 1) * SECTOR_SIZE;
                readOffset = (nextSec >= ringEnd) ? SPOOL_START_OFFSET : nextSec;
                scanned++;
                if (readOffset == hdr.write_offset) break;
                continue;
            }

            uint16_t recLen = 0;
            if (esp_partition_read(part, readOffset + 2, &recLen, 2) != ESP_OK ||
                recLen < 12 || (size_t)recLen + 1 > SPOOL_MAX_REC_BUF ||
                readOffset + recLen + 1 > ringEnd) {
                uint32_t nextSec = ((readOffset / SECTOR_SIZE) + 1) * SECTOR_SIZE;
                readOffset = (nextSec >= ringEnd) ? SPOOL_START_OFFSET : nextSec;
                scanned++;
                continue;
            }

            uint8_t buffer[SPOOL_MAX_REC_BUF];
            if (esp_partition_read(part, readOffset, buffer, recLen + 1) != ESP_OK) break;

            // Verify XOR checksum before trusting record contents
            uint8_t chk = 0;
            for (size_t b = 0; b < recLen; b++) chk ^= buffer[b];
            if (chk != buffer[recLen]) {
                Serial.printf("[RawSpool] Corrupt record at offset %u (checksum mismatch); skipping.\n", (unsigned)readOffset);
                readOffset += (recLen + 1);
                scanned++;
                continue;
            }

            JsonDocument doc;
            doc["station_id"] = stationId;
            doc["firmware_version"] = FIRMWARE_VERSION;

            uint32_t ts = 0; memcpy(&ts, buffer + 4, 4);
            uint16_t dur = 0; memcpy(&dur, buffer + 8, 2);
            uint16_t bat = 0; memcpy(&bat, buffer + 10, 2);
            doc["timestamp"] = ts;
            doc["scan_duration_ms"] = dur;
            if (bat > 0) doc["battery_mv"] = bat;

            size_t off = 12;
            bool parseOk = true;

            if (off >= recLen) parseOk = false;
            uint8_t chanCount = parseOk ? buffer[off++] : 0;
            if (parseOk && off + (size_t)chanCount * 3 <= recLen && chanCount > 0) {
                JsonArray arrChan = doc["channel_utilization"].to<JsonArray>();
                for (uint8_t c = 0; c < chanCount; c++) {
                    JsonObject co = arrChan.add<JsonObject>();
                    co["channel"] = buffer[off++];
                    co["airtime_pct"] = buffer[off++];
                    co["unique_transmitters"] = buffer[off++];
                    co["mgmt_frames"] = 0;
                    co["data_frames"] = 0;
                    co["ctrl_frames"] = 0;
                }
            } else if (chanCount > 0) {
                parseOk = false;
            }

            if (parseOk && off < recLen) {
                uint8_t netCount = buffer[off++];
                if (netCount > 0) {
                    JsonArray arrNet = doc["networks"].to<JsonArray>();
                    for (uint8_t n = 0; n < netCount; n++) {
                        if (off >= recLen) { parseOk = false; break; }
                        uint8_t nslen = buffer[off++];
                        if (nslen > 32 || off + nslen + 2 + 1 + 40 + 1 > recLen) { parseOk = false; break; }
                        char nSsid[33] = {0};
                        if (nslen > 0) { memcpy(nSsid, buffer + off, nslen); off += nslen; }
                        int16_t rssi = 0; memcpy(&rssi, buffer + off, 2); off += 2;
                        uint8_t ch = buffer[off++];
                        int32_t assoc = 0, dhcp = 0, gw = 0, dns4 = 0, dns6 = 0, cf = 0, gg = 0, ms = 0, fb = 0, nf = 0;
                        memcpy(&assoc, buffer + off, 4); off += 4;
                        memcpy(&dhcp, buffer + off, 4); off += 4;
                        memcpy(&gw, buffer + off, 4); off += 4;
                        memcpy(&dns4, buffer + off, 4); off += 4;
                        memcpy(&dns6, buffer + off, 4); off += 4;
                        memcpy(&cf, buffer + off, 4); off += 4;
                        memcpy(&gg, buffer + off, 4); off += 4;
                        memcpy(&ms, buffer + off, 4); off += 4;
                        memcpy(&fb, buffer + off, 4); off += 4;
                        memcpy(&nf, buffer + off, 4); off += 4;
                        uint8_t stlen = buffer[off++];
                        if (stlen > 16 || off + stlen > recLen) { parseOk = false; break; }
                        char stBuf[17] = {0};
                        if (stlen > 0) { memcpy(stBuf, buffer + off, stlen); off += stlen; }

                        JsonObject no = arrNet.add<JsonObject>();
                        no["ssid"] = nSsid;
                        if (rssi < 0) no["rssi"] = rssi;
                        if (ch > 0) no["channel"] = ch;
                        no["assoc_ms"] = assoc;
                        no["dhcp_ms"] = dhcp;
                        no["gateway_ms"] = gw;
                        no["dns_ipv4_ms"] = dns4;
                        no["dns_ipv6_ms"] = dns6;
                        JsonObject lat = no["http_latencies"].to<JsonObject>();
                        lat["cloudflare"] = cf;
                        lat["google"] = gg;
                        lat["microsoft"] = ms;
                        lat["facebook"] = fb;
                        lat["netflix"] = nf;
                        no["status"] = stBuf;
                    }
                }
            }

            if (parseOk && off < recLen) {
                uint8_t hasBt = buffer[off++];
                if (hasBt && off + 15 <= recLen) {
                    JsonObject bt = doc["bluetooth"].to<JsonObject>();
                    uint16_t bUniq = 0, bRand = 0, bPub = 0, bMacs = 0, b4 = 0, b5 = 0, bSens = 0;
                    memcpy(&bUniq, buffer + off, 2); off += 2;
                    memcpy(&bRand, buffer + off, 2); off += 2;
                    memcpy(&bPub, buffer + off, 2); off += 2;
                    memcpy(&bMacs, buffer + off, 2); off += 2;
                    memcpy(&b4, buffer + off, 2); off += 2;
                    memcpy(&b5, buffer + off, 2); off += 2;
                    memcpy(&bSens, buffer + off, 2); off += 2;
                    uint8_t classic = buffer[off++];
                    bt["ble_unique_devices"] = bUniq;
                    bt["ble_random_macs"] = bRand;
                    bt["ble_public_macs"] = bPub;
                    bt["ble_total_macs"] = bMacs;
                    bt["ble_4_count"] = b4;
                    bt["ble_5_count"] = b5;
                    bt["ble_sensors"] = bSens;
                    bt["classic_total"] = classic;
                }
            }

            if (parseOk) {
                String line;
                serializeJson(doc, line);
                if (!first) json += ",";
                json += line;
                first = false;
                count++;
            }

            readOffset += (recLen + 1);
            scanned++;
        }

        json += "]";
        outNextReadOffset = readOffset;
        outBatchCount = count;
        return (count > 0) ? json : "";
    }

    static void confirmBatchUploaded(uint32_t nextReadOffset, uint32_t batchCount) {
        const esp_partition_t *part = getPartition();
        if (!part) return;
        SpoolHeader hdr;
        if (esp_partition_read(part, 0, &hdr, sizeof(hdr)) != ESP_OK ||
            hdr.magic != SPOOL_MAGIC_HEADER || hdr.version != SPOOL_SCHEMA_VER) return;

        hdr.read_offset = (nextReadOffset >= SPOOL_START_OFFSET && nextReadOffset < part->size)
            ? nextReadOffset
            : SPOOL_START_OFFSET;
        hdr.record_count = (hdr.record_count >= batchCount) ? (hdr.record_count - batchCount) : 0;

        if (hdr.record_count == 0) {
            hdr.read_offset = SPOOL_START_OFFSET;
            hdr.write_offset = SPOOL_START_OFFSET;
            hdr.data_bytes = 0;
            Serial.println(F("[RawSpool] All pending offline records confirmed and cleared."));
        } else {
            Serial.printf("[RawSpool] Advanced read head to %u (%u records remaining)\n",
                          (unsigned)hdr.read_offset, (unsigned)hdr.record_count);
        }
        updateHeader(part, hdr);
    }

    static void clearSpool() {
        const esp_partition_t *part = getPartition();
        if (!part) return;
        esp_partition_erase_range(part, 0, SECTOR_SIZE);
        SpoolHeader hdr = { SPOOL_MAGIC_HEADER, SPOOL_SCHEMA_VER, 0, SPOOL_START_OFFSET, SPOOL_START_OFFSET, 0 };
        esp_partition_write(part, 0, &hdr, sizeof(hdr));
        Serial.println(F("[RawSpool] Flash spool v3 buffer cleared. Zero wear active."));
    }

private:
    static void updateHeader(const esp_partition_t *part, const SpoolHeader &hdr) {
        esp_partition_erase_range(part, 0, SECTOR_SIZE);
        esp_partition_write(part, 0, &hdr, sizeof(hdr));
    }
};
