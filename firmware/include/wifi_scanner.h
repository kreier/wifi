#pragma once

#include <Arduino.h>
#include <WiFi.h>
#include <esp_wifi.h>
#include <vector>
#include "app_state.h"

class WifiScanner {
public:
    static std::vector<SurveyItem> performScan(uint32_t &scanDurationMs) {
        std::vector<SurveyItem> results;
        Serial.println(F("[Scanner] Scanning Wi-Fi spectrum..."));

        // Set station mode for scanning
        WiFi.mode(WIFI_STA);
        WiFi.disconnect();
        delay(100);

        uint32_t startMs = millis();
        // Parameters: async=false, show_hidden=true
        int16_t n = WiFi.scanNetworks(false, true);
        scanDurationMs = millis() - startMs;

        if (n < 0) {
            Serial.printf("[Scanner] Wi-Fi scan failed with code %d (elapsed %u ms)\n", n, (unsigned)scanDurationMs);
            WiFi.scanDelete();
            WiFi.mode(WIFI_OFF);
            return results;
        }

        Serial.printf("[Scanner] Scan complete in %u ms. Found %d networks.\n", (unsigned)scanDurationMs, n);
        results.reserve(n);

        for (int i = 0; i < n; i++) {
            SurveyItem item;
            item.ssid = WiFi.SSID(i);
            if (item.ssid.length() == 0) {
                item.ssid = "<Hidden>";
            }
            item.bssid = WiFi.BSSIDstr(i);
            item.bssid.toUpperCase();
            item.rssi = WiFi.RSSI(i);
            item.quality = calculateQuality(item.rssi);
            wifi_auth_mode_t auth = WiFi.encryptionType(i);
            item.encryption = getEncryptionString(auth);
            item.channel = (uint8_t)WiFi.channel(i);
            item.band = (item.channel > 14) ? "5 GHz" : "2.4 GHz";

            const wifi_ap_record_t* ap = reinterpret_cast<const wifi_ap_record_t*>(WiFi.getScanInfoByIndex(i));
            item.phy_mode = determinePhyMode(ap, auth, item.channel);

            results.push_back(item);
        }

        // Free scan memory and turn off Wi-Fi radio to reclaim DRAM for Bluetooth / 802.15.4 scanning
        WiFi.scanDelete();
        WiFi.mode(WIFI_OFF);
        delay(50);

        return results;
    }

    static std::vector<SurveyItem> performScan() {
        uint32_t dummy = 0;
        return performScan(dummy);
    }

    static uint8_t calculateQuality(int16_t rssi) {
        if (rssi <= -100) return 0;
        if (rssi >= -50) return 100;
        return (uint8_t)(2 * (rssi + 100));
    }

    static String getEncryptionString(wifi_auth_mode_t auth) {
        switch (auth) {
            case WIFI_AUTH_OPEN:            return "Open";
            case WIFI_AUTH_WEP:             return "WEP";
            case WIFI_AUTH_WPA_PSK:         return "WPA";
            case WIFI_AUTH_WPA2_PSK:        return "WPA2";
            case WIFI_AUTH_WPA_WPA2_PSK:    return "WPA/WPA2";
            case WIFI_AUTH_WPA2_ENTERPRISE: return "WPA2-Enterprise";
            case WIFI_AUTH_WPA3_PSK:        return "WPA3";
            case WIFI_AUTH_WPA2_WPA3_PSK:   return "WPA2/WPA3";
            default:                        return "Unknown";
        }
    }

    static String determinePhyMode(const wifi_ap_record_t* ap, wifi_auth_mode_t auth, uint8_t channel) {
        if (ap) {
#if defined(CONFIG_IDF_TARGET_ESP32C5) || defined(TARGET_ESP32C5) || defined(CONFIG_IDF_TARGET_ESP32C6) || defined(TARGET_ESP32C6) || (defined(CONFIG_SOC_WIFI_HE_SUPPORT) && CONFIG_SOC_WIFI_HE_SUPPORT)
            if (ap->phy_11ax) return "WIFI_6"; // 802.11ax (Wi-Fi 6)
#endif
            if (ap->phy_11n) return "WIFI_4";  // 802.11n (Wi-Fi 4)
            if (ap->phy_11g) return "WIFI_3";  // 802.11g (Wi-Fi 3)
            if (ap->phy_11b) return "WIFI_1";  // 802.11b (Wi-Fi 1)
        }
        if (channel > 13 && channel <= 14) {
            return "WIFI_1"; // Channel 14 is DSSS only / 802.11b legacy (Japan TELEC)
        }
        if (auth == WIFI_AUTH_WEP) {
            return "WIFI_3"; // 802.11g (Wi-Fi 3)
        }
        return "WIFI_4"; // 802.11n (Wi-Fi 4)
    }
};
