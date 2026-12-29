#pragma once

#include <Arduino.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <Update.h>
#include <WiFiClientSecure.h>
#include <ArduinoJson.h>
#include "app_state.h"
#include "app_config.h"
#include "trusted_ca.h"

#if __has_include(<mbedtls/sha256.h>)
#include <mbedtls/version.h>
#include <mbedtls/sha256.h>
#define OTA_HAS_MBEDTLS_SHA256 1
#endif

// Uses HTTPClient + Update directly (without HTTPUpdate) to keep ESP32 OTA flash usage compact
// while supporting streaming SHA-256 verification and embedded Root CA TLS pinning.
class OtaManager {
public:
    static bool checkForUpdate(const String &workerUrl, const String &stationId,
                              const String &currentVersion, const HardwareProfile &hw,
                              bool *pIsCanary = nullptr, AppConfigManager *configMgr = nullptr) {
        if (WiFi.status() != WL_CONNECTED) {
            Serial.println(F("[OTA] Cannot check for updates: WiFi not connected"));
            return false;
        }

        bool isCanaryLocal = pIsCanary ? *pIsCanary : false;

        auto urlEncode = [](const String &s) -> String {
            String out;
            out.reserve(s.length() + 8);
            for (size_t i = 0; i < s.length(); i++) {
                char c = s[i];
                if (isalnum((unsigned char)c) || c == '-' || c == '_' || c == '.' || c == '~') {
                    out += c;
                } else {
                    char buf[4];
                    snprintf(buf, sizeof(buf), "%%%02X", (unsigned char)c);
                    out += buf;
                }
            }
            return out;
        };

        String checkEndpoint = workerUrl;
        if (checkEndpoint.endsWith("/")) checkEndpoint.remove(checkEndpoint.length() - 1);
        checkEndpoint += "/api/ota?station_id=" + urlEncode(stationId) +
                         "&version=" + urlEncode(currentVersion) +
                         "&board=" + urlEncode(String(hw.board_name)) +
                         "&canary=" + String(isCanaryLocal ? "1" : "0");

        Serial.printf("[OTA] Checking for firmware updates at: %s\n", checkEndpoint.c_str());

        WiFiClientSecure client;
        configureTlsClient(client);

        HTTPClient http;
        http.setTimeout(15000);
        http.setReuse(false);

        if (!http.begin(client, checkEndpoint)) {
            Serial.println(F("[OTA] Failed to initialize HTTPS connection for update check"));
            return false;
        }

        int httpCode = http.GET();
        if (httpCode < 0) {
            Serial.printf("[OTA] Initial connection failed (%d). Retrying HTTPS check in 1000 ms...\n", httpCode);
            delay(1000);
            httpCode = http.GET();
        }
        Serial.printf("[OTA] Server check response: HTTP %d\n", httpCode);

        if (httpCode == 200) {
            String payload = http.getString();
            http.end();

            JsonDocument doc;
            DeserializationError err = deserializeJson(doc, payload);
            if (err) {
                Serial.printf("[OTA] Failed to parse OTA response: %s\n", err.c_str());
                return false;
            }

            if (doc["is_canary"].is<bool>()) {
                bool serverCanary = doc["is_canary"].as<bool>();
                if (pIsCanary && *pIsCanary != serverCanary) {
                    Serial.printf("[OTA] Updating canary track setting from server: %s -> %s\n",
                                  *pIsCanary ? "true" : "false", serverCanary ? "true" : "false");
                    *pIsCanary = serverCanary;
                    if (configMgr) {
                        configMgr->setCanaryTrack(serverCanary);
                    }
                }
            }

            bool updateAvailable = doc["update_available"] | false;
            const char *targetVersion = doc["target_version"] | "";
            const char *binUrl = doc["url"] | "";
            const char *expectedSha256 = doc["sha256"] | "";
            const char *track = doc["track"] | "";
            bool allowDowngrade = doc["allow_downgrade"] | false;

            if (updateAvailable && strlen(binUrl) > 0) {
                String urlStr(binUrl);
                if (!urlStr.startsWith("https://")) {
                    Serial.println(F("[OTA] REJECTED: Only https:// OTA URLs are permitted."));
                    return false;
                }

                bool isCanaryBuild = (strcmp(track, "canary") == 0) ||
                                     (strstr(targetVersion, "canary") != nullptr) ||
                                     (strstr(targetVersion, "beta") != nullptr);
                bool canReceiveCanary = pIsCanary ? *pIsCanary : false;

                if (isCanaryBuild && !canReceiveCanary) {
                    Serial.printf("[OTA] REJECTED: Firmware '%s' is on canary track, but device is not enrolled in canary.\n", targetVersion);
                    return false;
                }

                if (!allowDowngrade && compareSemVer(String(targetVersion), currentVersion) <= 0) {
                    Serial.printf("[OTA] Ignoring downgrade/same version offer (Target: %s <= Current: %s)\n",
                                  targetVersion, currentVersion.c_str());
                    return false;
                }

                Serial.println(F("\n=========================================="));
                Serial.printf(" [OTA] UPDATE FOUND! Target: %s (Track: %s)\n", targetVersion, isCanaryBuild ? "CANARY" : "STABLE");
                Serial.printf(" [OTA] Binary URL: %s\n", binUrl);
                if (strlen(expectedSha256) == 64) {
                    Serial.printf(" [OTA] Expected SHA-256: %s\n", expectedSha256);
                }
                Serial.println(F("==========================================\n"));

                return performOtaUpdate(urlStr, String(expectedSha256));
            } else {
                Serial.printf("[OTA] Up to date (Running v%s)\n", currentVersion.c_str());
            }
        } else if (httpCode == 304) {
            Serial.println(F("[OTA] Firmware is up to date (HTTP 304 Not Modified)."));
            http.end();
        } else {
            Serial.printf("[OTA] Check failed with HTTP status %d\n", httpCode);
            http.end();
        }

        return false;
    }

    static bool performOtaUpdate(const String &binaryUrl, const String &expectedSha256 = "") {
        WiFiClientSecure otaClient;
        configureTlsClient(otaClient);
        return performStreamingOta(otaClient, binaryUrl, expectedSha256);
    }

    static bool performStreamingOta(WiFiClientSecure &client, const String &binaryUrl, const String &expectedHex) {
        HTTPClient http;
        http.setTimeout(30000);
        http.setReuse(false);
        http.setFollowRedirects(HTTPC_STRICT_FOLLOW_REDIRECTS);
        if (!http.begin(client, binaryUrl)) {
            Serial.println(F("[OTA] Failed to initialize HTTPS stream"));
            return false;
        }

        int code = http.GET();
        if (code != 200) {
            Serial.printf("[OTA] Firmware download returned HTTP %d\n", code);
            http.end();
            return false;
        }

        int contentLen = http.getSize();
        size_t updateSize = (contentLen > 0) ? (size_t)contentLen : UPDATE_SIZE_UNKNOWN;
        if (!Update.begin(updateSize)) {
            Serial.printf("[OTA] Update.begin() failed (size=%d, err=%s)\n", contentLen, Update.errorString());
            http.end();
            return false;
        }

        const bool verifySha = (expectedHex.length() == 64);
#if defined(OTA_HAS_MBEDTLS_SHA256)
        mbedtls_sha256_context shaCtx;
        if (verifySha) {
            mbedtls_sha256_init(&shaCtx);
#if defined(MBEDTLS_VERSION_NUMBER) && MBEDTLS_VERSION_NUMBER >= 0x03000000
            mbedtls_sha256_starts(&shaCtx, 0);
#else
            mbedtls_sha256_starts_ret(&shaCtx, 0);
#endif
        }
#else
        if (verifySha) {
            Serial.println(F("[OTA] Warning: mbedtls/sha256.h unavailable; verifying TLS root CA only."));
        }
#endif

        class OtaStreamSink : public Stream {
        public:
            bool failed = false;
            size_t written = 0;
#if defined(OTA_HAS_MBEDTLS_SHA256)
            mbedtls_sha256_context *shaCtx = nullptr;
#endif
            size_t write(uint8_t b) override { return write(&b, 1); }
            size_t write(const uint8_t *buf, size_t len) override {
                if (failed || len == 0) return 0;
#if defined(OTA_HAS_MBEDTLS_SHA256)
                if (shaCtx) {
#if defined(MBEDTLS_VERSION_NUMBER) && MBEDTLS_VERSION_NUMBER >= 0x03000000
                    mbedtls_sha256_update(shaCtx, buf, len);
#else
                    mbedtls_sha256_update_ret(shaCtx, buf, len);
#endif
                }
#endif
                size_t w = Update.write(const_cast<uint8_t *>(buf), len);
                if (w != len) {
                    Serial.printf("[OTA] Flash write error: %s\n", Update.errorString());
                    failed = true;
                    return 0;
                }
                written += w;
                return w;
            }
            int available() override { return 0; }
            int read() override { return -1; }
            int peek() override { return -1; }
            void flush() override {}
        } sink;
#if defined(OTA_HAS_MBEDTLS_SHA256)
        if (verifySha) sink.shaCtx = &shaCtx;
#endif

        // writeToStream handles both Content-Length and Transfer-Encoding: chunked cleanly.
        int writtenResult = http.writeToStream(&sink);
        size_t totalWritten = sink.written;
        bool streamOk = (!sink.failed && writtenResult >= 0);
        if (!streamOk && !sink.failed) {
            Serial.printf("[OTA] Stream error (%d)\n", writtenResult);
        }

#if defined(OTA_HAS_MBEDTLS_SHA256)
        uint8_t digest[32] = {0};
        if (verifySha) {
#if defined(MBEDTLS_VERSION_NUMBER) && MBEDTLS_VERSION_NUMBER >= 0x03000000
            mbedtls_sha256_finish(&shaCtx, digest);
#else
            mbedtls_sha256_finish_ret(&shaCtx, digest);
#endif
            mbedtls_sha256_free(&shaCtx);
        }
#endif
        http.end();

        if (!streamOk || totalWritten == 0 || (contentLen > 0 && totalWritten != (size_t)contentLen)) {
            Update.abort();
            return false;
        }

#if defined(OTA_HAS_MBEDTLS_SHA256)
        if (verifySha) {
            char actualHex[65];
            for (int i = 0; i < 32; i++) {
                snprintf(actualHex + (i * 2), 3, "%02x", digest[i]);
            }
            actualHex[64] = '\0';

            if (!expectedHex.equalsIgnoreCase(actualHex)) {
                Serial.printf("[OTA] SHA-256 MISMATCH! Expected=%s Actual=%s. Aborting without activating slot!\n",
                              expectedHex.c_str(), actualHex);
                Update.abort();
                return false;
            }
        }
#endif

        if (!Update.end(true)) {
            Serial.printf("[OTA] Update.end() failed: %s\n", Update.errorString());
            return false;
        }

        Serial.printf("[OTA] SUCCESS! Written %u bytes%s. Rebooting...\n",
                      (unsigned)totalWritten, verifySha ? " (SHA-256 verified)" : "");
        delay(250);
        ESP.restart();
        return true;
    }

    // SemVer 2.0.0 comparator supporting pre-release identifiers (e.g. 1.4.0-canary.1 < 1.4.0-canary.2 < 1.4.0)
    static int compareSemVer(const String &v1, const String &v2) {
        auto stripPrefixAndBuild = [](const String &in) -> String {
            String s = in;
            s.trim();
            if (s.startsWith("v") || s.startsWith("V")) s.remove(0, 1);
            int plusIdx = s.indexOf('+');
            if (plusIdx >= 0) s.remove(plusIdx);
            return s;
        };

        String s1 = stripPrefixAndBuild(v1);
        String s2 = stripPrefixAndBuild(v2);

        int dash1 = s1.indexOf('-');
        int dash2 = s2.indexOf('-');
        String base1 = (dash1 >= 0) ? s1.substring(0, dash1) : s1;
        String base2 = (dash2 >= 0) ? s2.substring(0, dash2) : s2;
        String pre1  = (dash1 >= 0) ? s1.substring(dash1 + 1) : "";
        String pre2  = (dash2 >= 0) ? s2.substring(dash2 + 1) : "";

        int maj1 = 0, min1 = 0, pat1 = 0;
        int maj2 = 0, min2 = 0, pat2 = 0;
        sscanf(base1.c_str(), "%d.%d.%d", &maj1, &min1, &pat1);
        sscanf(base2.c_str(), "%d.%d.%d", &maj2, &min2, &pat2);
        if (maj1 != maj2) return maj1 - maj2;
        if (min1 != min2) return min1 - min2;
        if (pat1 != pat2) return pat1 - pat2;

        if (pre1.isEmpty() && pre2.isEmpty()) return 0;
        if (pre1.isEmpty()) return 1;
        if (pre2.isEmpty()) return -1;

        int i1 = 0, i2 = 0;
        while (i1 < (int)pre1.length() || i2 < (int)pre2.length()) {
            if (i1 >= (int)pre1.length()) return -1;
            if (i2 >= (int)pre2.length()) return 1;

            int dot1 = pre1.indexOf('.', i1);
            int dot2 = pre2.indexOf('.', i2);
            String tok1 = (dot1 >= 0) ? pre1.substring(i1, dot1) : pre1.substring(i1);
            String tok2 = (dot2 >= 0) ? pre2.substring(i2, dot2) : pre2.substring(i2);
            i1 = (dot1 >= 0) ? dot1 + 1 : pre1.length();
            i2 = (dot2 >= 0) ? dot2 + 1 : pre2.length();

            if (tok1 == tok2) continue;

            auto isNum = [](const String &t) -> bool {
                if (t.isEmpty()) return false;
                for (size_t k = 0; k < t.length(); k++) {
                    if (!isdigit((unsigned char)t[k])) return false;
                }
                return true;
            };
            bool n1 = isNum(tok1);
            bool n2 = isNum(tok2);
            if (n1 && n2) return tok1.toInt() - tok2.toInt();
            if (n1) return -1;
            if (n2) return 1;
            return (tok1 < tok2) ? -1 : 1;
        }
        return 0;
    }
};
