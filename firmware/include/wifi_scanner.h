#pragma once

#include <Arduino.h>
#include <WiFi.h>
#include <esp_wifi.h>
#include <vector>
#include "app_state.h"

class WifiScanner {
public:
    static void applyCountry(const char *countryCode = "VN") {
        char cc[3] = { 'V', 'N', '\0' };
        if (countryCode && strlen(countryCode) == 2) {
            cc[0] = (char)toupper((unsigned char)countryCode[0]);
            cc[1] = (char)toupper((unsigned char)countryCode[1]);
        }
        uint8_t nchan = 13;
        if ((cc[0] == 'U' && cc[1] == 'S') || (cc[0] == 'C' && cc[1] == 'A')) {
            nchan = 11;
        } else if (cc[0] == 'J' && cc[1] == 'P') {
            nchan = 14;
        }
        // Must reside in RAM (not static const in flash): ESP32-C5 wifi_set_country() mutates fields in-place
        wifi_country_t countryCfg = {
            .cc = { cc[0], cc[1], '\0' },
            .schan = 1,
            .nchan = nchan,
            .max_tx_power = 20,
            .policy = WIFI_COUNTRY_POLICY_MANUAL
        };
        esp_wifi_set_country(&countryCfg);
    }

    static std::vector<SurveyItem> performScan(uint32_t &scanDurationMs, const char *countryCode = "VN") {
        std::vector<SurveyItem> results;
        Serial.printf("[Scanner] Scanning Wi-Fi spectrum (region: %s)...\n", countryCode ? countryCode : "VN");

        // Set station mode for scanning (enable dual-band 2.4 + 5 GHz where supported)
        WiFi.mode(WIFI_STA);
#if defined(SOC_WIFI_SUPPORT_5G) && SOC_WIFI_SUPPORT_5G
        WiFi.setBandMode(WIFI_BAND_MODE_AUTO);
#endif
        applyCountry(countryCode);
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

        results.reserve(n);
        uint16_t count2g = 0;
        uint16_t count5g = 0;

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
            if (item.channel > 14) count5g++;
            else count2g++;

            const wifi_ap_record_t* ap = reinterpret_cast<const wifi_ap_record_t*>(WiFi.getScanInfoByIndex(i));
            item.phy_mode = determinePhyMode(ap, auth, item.channel);

            results.push_back(item);
        }

        Serial.printf("[Scanner] Scan complete in %u ms. Found %d networks (2.4 GHz: %u, 5 GHz: %u).\n",
                      (unsigned)scanDurationMs, n, (unsigned)count2g, (unsigned)count5g);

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
            if (ap->phy_11ac) return "WIFI_5"; // 802.11ac (Wi-Fi 5)
            if (ap->phy_11n) return "WIFI_4";  // 802.11n (Wi-Fi 4)
            if (ap->phy_11g) return "WIFI_3";  // 802.11g (Wi-Fi 3)
            if (ap->phy_11a) return "WIFI_2";  // 802.11a (5 GHz legacy)
            if (ap->phy_11b) return "WIFI_1";  // 802.11b (Wi-Fi 1)
        }
        if (channel > 14) {
            return "WIFI_5"; // 5 GHz fallback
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
