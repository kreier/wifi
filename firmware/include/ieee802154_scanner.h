#pragma once

#include <Arduino.h>
#include <WiFi.h>
#include <vector>
#include "app_state.h"

#if defined(CONFIG_IDF_TARGET_ESP32C6) || defined(TARGET_ESP32C6) || (defined(SOC_IEEE802154_SUPPORTED) && SOC_IEEE802154_SUPPORTED)
#include <esp_idf_version.h>
extern "C" {
#include "esp_ieee802154.h"
}

#define I154_QUEUE_SIZE 32
#define I154_MAX_BYTES  64
#define MAX_I154_NODES  24

namespace {

struct I154RawFrame {
    uint8_t ch;
    int8_t rssi;
    uint8_t lqi;
    uint8_t len;
    uint8_t data[I154_MAX_BYTES];
};

static volatile I154RawFrame s_i154Queue[I154_QUEUE_SIZE];
static volatile uint8_t s_i154Head = 0;
static volatile uint8_t s_i154Tail = 0;
static volatile bool s_i154Active = false;

static void IRAM_ATTR onI154RxFrame(uint8_t *frame, esp_ieee802154_frame_info_t *frame_info) {
    if (s_i154Active && frame && frame_info && frame[0] >= 3) {
        uint8_t nextHead = (s_i154Head + 1) % I154_QUEUE_SIZE;
        if (nextHead != s_i154Tail) {
            uint8_t copyLen = frame[0];
            if (copyLen > I154_MAX_BYTES) copyLen = I154_MAX_BYTES;
            I154RawFrame &slot = const_cast<I154RawFrame &>(s_i154Queue[s_i154Head]);
            slot.ch = frame_info->channel;
            slot.rssi = frame_info->rssi;
            slot.lqi = frame_info->lqi;
            slot.len = copyLen;
            for (uint8_t i = 0; i < copyLen; i++) {
                slot.data[i] = frame[1 + i];
            }
            s_i154Head = nextHead;
        }
    }
    if (frame) {
        esp_ieee802154_receive_handle_done(frame);
    }
}

} // anonymous namespace

#if ESP_IDF_VERSION < ESP_IDF_VERSION_VAL(5, 5, 0)
extern "C" void IRAM_ATTR esp_ieee802154_receive_done(uint8_t *frame, esp_ieee802154_frame_info_t *frame_info) {
    onI154RxFrame(frame, frame_info);
}
#endif

class Ieee802154Scanner {
public:
    static I154CycleTelemetry performScan(uint32_t dwellMsPerChannel = 90) {
        I154CycleTelemetry result;
        uint32_t startMs = millis();

        // Ensure Wi-Fi radio is completely off while time-slicing the shared 2.4 GHz RF front-end
        WiFi.mode(WIFI_OFF);
        delay(20);

        s_i154Head = 0;
        s_i154Tail = 0;
        s_i154Active = true;

#if ESP_IDF_VERSION >= ESP_IDF_VERSION_VAL(5, 5, 0)
        esp_ieee802154_event_cb_list_t cbList = {};
        cbList.rx_done_cb = onI154RxFrame;
        esp_ieee802154_event_callback_list_register(cbList);
#endif

        if (esp_ieee802154_enable() == ESP_OK) {
            esp_ieee802154_set_promiscuous(true);
            esp_ieee802154_set_rx_when_idle(true);

            for (uint8_t ch = 11; ch <= 26; ch++) {
                esp_ieee802154_set_channel(ch);
                esp_ieee802154_receive();
                uint32_t startCh = millis();
                while (millis() - startCh < dwellMsPerChannel) {
                    drainQueue(result);
                    if (esp_ieee802154_get_state() == ESP_IEEE802154_RADIO_IDLE) {
                        esp_ieee802154_receive();
                    }
                    delay(4);
                }
                drainQueue(result);
            }

            esp_ieee802154_sleep();
            esp_ieee802154_disable();
        } else {
            Serial.println(F("[802.15.4] Warning: esp_ieee802154_enable() failed."));
        }

        s_i154Active = false;
#if ESP_IDF_VERSION >= ESP_IDF_VERSION_VAL(5, 5, 0)
        esp_ieee802154_event_callback_list_unregister();
#endif

        result.scan_duration_ms = millis() - startMs;
        for (const auto &nd : result.nodes) {
            if (nd.proto == "Zigbee") result.zigbee_count++;
            else result.thread_count++;
        }

        Serial.printf("[802.15.4] Scan complete in %lu ms: %lu pkts (Zigbee nodes: %u, Thread/Matter nodes: %u)\n",
                      (unsigned long)result.scan_duration_ms, (unsigned long)result.total_packets,
                      (unsigned)result.zigbee_count, (unsigned)result.thread_count);
        return result;
    }

private:
    static String fmtHex16(uint16_t v) {
        char buf[8];
        snprintf(buf, sizeof(buf), "0x%04X", v);
        return String(buf);
    }

    static String fmtExtAddr(const uint8_t *p) {
        char buf[20];
        snprintf(buf, sizeof(buf), "%02x:%02x:%02x:%02x:%02x:%02x",
                 p[7], p[6], p[5], p[4], p[3], p[2]);
        return String(buf);
    }

    static void drainQueue(I154CycleTelemetry &res) {
        while (s_i154Tail != s_i154Head) {
            I154RawFrame copy;
            const volatile I154RawFrame &slot = s_i154Queue[s_i154Tail];
            copy.ch = slot.ch;
            copy.rssi = slot.rssi;
            copy.lqi = slot.lqi;
            copy.len = slot.len;
            for (uint8_t i = 0; i < copy.len; i++) copy.data[i] = slot.data[i];
            s_i154Tail = (s_i154Tail + 1) % I154_QUEUE_SIZE;
            decodeFrame(copy, res);
        }
    }

    static void decodeFrame(const I154RawFrame &f, I154CycleTelemetry &res) {
        if (f.ch >= 11 && f.ch <= 26) {
            res.channels_154[f.ch - 11]++;
            res.total_packets++;
        }
        if (f.len < 3) return;

        uint16_t fcf = f.data[0] | (f.data[1] << 8);
        uint8_t frameType = fcf & 0x07;
        bool secEnabled   = (fcf & 0x0008) != 0;
        bool panComp      = (fcf & 0x0040) != 0;
        bool seqSuppress  = (fcf & 0x0100) != 0;
        uint8_t dstMode   = (fcf >> 10) & 0x03;
        uint8_t frameVer  = (fcf >> 12) & 0x03;
        uint8_t srcMode   = (fcf >> 14) & 0x03;

        if (frameType == 2) return; // Skip raw ACK frames from node table

        size_t idx = seqSuppress ? 2 : 3;
        uint16_t panId = 0xFFFF;
        bool hasPan = false;
        String dstStr = "-";
        String srcStr = "anon";

        if (dstMode == 2) {
            if (idx + 4 > f.len) return;
            panId = f.data[idx] | (f.data[idx + 1] << 8);
            hasPan = true;
            idx += 2;
            uint16_t d = f.data[idx] | (f.data[idx + 1] << 8);
            dstStr = fmtHex16(d);
            idx += 2;
        } else if (dstMode == 3) {
            if (idx + 10 > f.len) return;
            panId = f.data[idx] | (f.data[idx + 1] << 8);
            hasPan = true;
            idx += 2;
            dstStr = fmtExtAddr(&f.data[idx]);
            idx += 8;
        }

        if (srcMode != 0) {
            if (!panComp || dstMode == 0) {
                if (idx + 2 > f.len) return;
                uint16_t sPan = f.data[idx] | (f.data[idx + 1] << 8);
                if (!hasPan) { panId = sPan; hasPan = true; }
                idx += 2;
            }
            if (srcMode == 2) {
                if (idx + 2 > f.len) return;
                uint16_t s = f.data[idx] | (f.data[idx + 1] << 8);
                srcStr = fmtHex16(s);
                idx += 2;
            } else if (srcMode == 3) {
                if (idx + 8 > f.len) return;
                srcStr = fmtExtAddr(&f.data[idx]);
                idx += 8;
            }
        }

        String proto = "Zigbee";
        String typeLabel = "Frame";

        if (frameVer >= 2) {
            proto = "Thread / Matter";
            if (frameType == 0)      typeLabel = "Enhanced Beacon";
            else if (frameType == 1) typeLabel = secEnabled ? "Thread/Matter Data" : "MLE / Mesh";
            else if (frameType == 3) typeLabel = "2015 MAC Cmd";
            else                     typeLabel = "2015 Frame";
        } else {
            if (frameType == 0) {
                if (idx + 3 < f.len && f.data[idx + 2] == 0x03) {
                    proto = "Thread / Matter";
                    typeLabel = "Thread Beacon";
                } else {
                    proto = "Zigbee";
                    typeLabel = (srcStr == "0x0000") ? "Coordinator Beacon" : "Router Beacon";
                }
            } else if (frameType == 1) {
                if (!secEnabled && idx < f.len && ((f.data[idx] & 0xE0) == 0x60 || f.data[idx] == 0x41)) {
                    proto = "Thread / Matter";
                    typeLabel = "6LoWPAN / MLE";
                } else {
                    proto = "Zigbee";
                    typeLabel = secEnabled ? "NWK Encrypted Data" : "Data";
                }
            } else if (frameType == 3) {
                proto = "Zigbee";
                typeLabel = "MAC Command";
            }
        }

        String panStr = hasPan ? fmtHex16(panId) : "0x----";

        for (auto &nd : res.nodes) {
            if (nd.ch == f.ch && nd.proto == proto && nd.pan == panStr && nd.src == srcStr) {
                nd.pkts++;
                if (f.rssi > nd.rssi) nd.rssi = f.rssi;
                nd.lqi = f.lqi;
                nd.type_label = typeLabel;
                return;
            }
        }

        if (res.nodes.size() < MAX_I154_NODES) {
            I154NodeTelemetry nd;
            nd.ch = f.ch;
            nd.rssi = f.rssi;
            nd.lqi = f.lqi;
            nd.pkts = 1;
            nd.proto = proto;
            nd.type_label = typeLabel;
            nd.pan = panStr;
            nd.src = srcStr;
            nd.dst = dstStr;
            res.nodes.push_back(nd);
        }
    }
};
#endif
