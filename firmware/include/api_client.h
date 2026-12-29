#pragma once

#include <Arduino.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <ArduinoJson.h>
#include "app_state.h"
#include "app_config.h"
#include "config_crypto.h"
#include "trusted_ca.h"

struct TelemetryResponseFlags {
    bool config_changed = false;
    bool config_report_needed = false;
};

class ApiClient {
public:
    static bool registerStation(const String &workerUrl, const String &stationId,
                                const String &description, const String &bootstrapSecret,
                                String &outDeviceToken) {
        if (WiFi.status() != WL_CONNECTED) {
            Serial.println(F("[API] Cannot register: WiFi not connected"));
            return false;
        }

        String endpoint = workerUrl;
        if (endpoint.endsWith("/")) endpoint.remove(endpoint.length() - 1);
        endpoint += "/register";

        Serial.printf("[API] Registering station '%s' at %s...\n", stationId.c_str(), endpoint.c_str());

        WiFiClientSecure client;
        configureTlsClient(client, true); // Verify root CA once NTP clock is synced

        HTTPClient http;
        http.setTimeout(10000);

        if (!http.begin(client, endpoint)) {
            Serial.println(F("[API] Failed to begin HTTPS connection for registration"));
            return false;
        }

        http.addHeader("Content-Type", "application/json");

        JsonDocument reqDoc;
        reqDoc["station_id"] = stationId;
        reqDoc["description"] = description;
        reqDoc["bootstrap_secret"] = bootstrapSecret;

        String reqBody;
        serializeJson(reqDoc, reqBody);

        int httpCode = http.POST(reqBody);
        Serial.printf("[API] Registration response code: %d\n", httpCode);

        if (httpCode == 200 || httpCode == 201) {
            String respBody = http.getString();
            JsonDocument respDoc;
            DeserializationError err = deserializeJson(respDoc, respBody);
            http.end();

            if (err) {
                Serial.printf("[API] Failed to parse registration JSON: %s\n", err.c_str());
                return false;
            }

            const char *token = respDoc["device_token"] | "";
            if (strlen(token) > 0) {
                outDeviceToken = String(token);
                Serial.printf("[API] Registration SUCCESS! Received device_token: %s\n", outDeviceToken.c_str());
                return true;
            } else {
                Serial.println(F("[API] Response missing 'device_token' field"));
                return false;
            }
        } else {
            String errBody = http.getString();
            Serial.printf("[API] Registration failed (HTTP %d): %s\n", httpCode, errBody.c_str());
            http.end();
            return false;
        }
    }

    static bool uploadTelemetry(const String &workerUrl, const String &deviceToken,
                                const String &jsonPayload, TelemetryResponseFlags *outFlags = nullptr) {
        if (outFlags) {
            outFlags->config_changed = false;
            outFlags->config_report_needed = false;
        }

        if (WiFi.status() != WL_CONNECTED) {
            Serial.println(F("[API] Cannot upload telemetry: WiFi not connected"));
            return false;
        }

        String endpoint = workerUrl;
        if (endpoint.endsWith("/")) endpoint.remove(endpoint.length() - 1);
        endpoint += "/data";

        Serial.printf("[API] Uploading telemetry to %s (Payload: %u bytes)...\n",
                      endpoint.c_str(), (unsigned)jsonPayload.length());

        WiFiClientSecure client;
        configureTlsClient(client, true);

        HTTPClient http;
        http.setTimeout(15000);
        http.setReuse(false);

        if (!http.begin(client, endpoint)) {
            Serial.println(F("[API] Failed to begin HTTPS connection for telemetry upload"));
            return false;
        }

        http.addHeader("Content-Type", "application/json");
        http.addHeader("Authorization", "Bearer " + deviceToken);

        int httpCode = http.POST(jsonPayload);
        Serial.printf("[API] Telemetry upload response code: %d\n", httpCode);

        bool success = (httpCode >= 200 && httpCode < 300);
        String resp = http.getString();
        if (!success) {
            Serial.printf("[API] Upload error (HTTP %d, freeHeap=%u, maxAlloc=%u): %s\n",
                          httpCode, (unsigned)ESP.getFreeHeap(), (unsigned)ESP.getMaxAllocHeap(), resp.c_str());
        } else if (outFlags && resp.length() > 0) {
            JsonDocument respDoc;
            if (!deserializeJson(respDoc, resp)) {
                outFlags->config_changed = respDoc["config_changed"] | false;
                outFlags->config_report_needed = respDoc["config_report_needed"] | false;
            }
        }

        http.end();
        return success;
    }

    static bool fetchPendingConfig(const String &workerUrl, const String &deviceToken,
                                   AppConfig &config, AppConfigManager &configMgr,
                                   int &outAppliedVersion) {
        outAppliedVersion = 0;
        if (WiFi.status() != WL_CONNECTED) return false;

        String endpoint = workerUrl;
        if (endpoint.endsWith("/")) endpoint.remove(endpoint.length() - 1);
        endpoint += "/api/station/config";

        Serial.println(F("[ConfigSync] Fetching encrypted station configuration from server..."));

        WiFiClientSecure client;
        configureTlsClient(client);

        HTTPClient http;
        http.setTimeout(12000);

        if (!http.begin(client, endpoint)) {
            Serial.println(F("[ConfigSync] Failed to begin HTTPS connection"));
            return false;
        }

        http.addHeader("Authorization", "Bearer " + deviceToken);
        int httpCode = http.GET();
        if (httpCode != 200) {
            Serial.printf("[ConfigSync] GET /api/station/config failed: HTTP %d\n", httpCode);
            http.end();
            return false;
        }

        String respBody = http.getString();
        http.end();

        JsonDocument respDoc;
        if (deserializeJson(respDoc, respBody)) {
            Serial.println(F("[ConfigSync] Failed to parse server config response"));
            return false;
        }

        bool hasPending = respDoc["has_pending"] | false;
        if (!hasPending) {
            return false;
        }

        JsonObjectConst envObj = respDoc["encrypted_config"].as<JsonObjectConst>();
        if (envObj.isNull()) {
            Serial.println(F("[ConfigSync] Missing encrypted_config object"));
            return false;
        }

        String plaintext;
        if (!ConfigCrypto::decryptJson(envObj, deviceToken, plaintext)) {
            Serial.println(F("[ConfigSync] AES-256-GCM decryption/authentication FAILED!"));
            return false;
        }

        JsonDocument cfgDoc;
        if (deserializeJson(cfgDoc, plaintext)) {
            Serial.println(F("[ConfigSync] Failed to parse decrypted config JSON"));
            return false;
        }

        const char *newStationId = cfgDoc["station_id"] | "";
        if (strlen(newStationId) > 0) {
            strlcpy(config.station_id, newStationId, sizeof(config.station_id));
        }
        if (cfgDoc["description"].is<const char *>()) {
            strlcpy(config.station_desc, cfgDoc["description"] | "", sizeof(config.station_desc));
        }

        JsonArrayConst nets = cfgDoc["networks"].as<JsonArrayConst>();
        if (!nets.isNull() && nets.size() > 0) {
            uint8_t cnt = 0;
            memset(config.networks, 0, sizeof(config.networks));
            for (JsonObjectConst n : nets) {
                if (cnt >= MAX_MONITORED_NETWORKS) break;
                const char *ssid = n["ssid"] | "";
                const char *pass = n["password"] | "";
                if (strlen(ssid) > 0) {
                    strlcpy(config.networks[cnt].ssid, ssid, sizeof(config.networks[cnt].ssid));
                    strlcpy(config.networks[cnt].password, pass, sizeof(config.networks[cnt].password));
                    cnt++;
                }
            }
            if (cnt > 0) {
                config.network_count = cnt;
            }
        }

        if (cfgDoc["power_mode"].is<int>()) {
            int pm = cfgDoc["power_mode"].as<int>();
            if (pm >= 0 && pm <= 3) {
                config.power_mode = (uint8_t)pm;
            }
        }
        if (cfgDoc["powerbank_keepalive"].is<bool>()) {
            config.powerbank_keepalive = cfgDoc["powerbank_keepalive"].as<bool>();
        }
        if (cfgDoc["light_sleep_enabled"].is<bool>()) {
            config.light_sleep_enabled = cfgDoc["light_sleep_enabled"].as<bool>();
        }
        if (cfgDoc["backup_enabled"].is<bool>()) {
            config.backup_enabled = cfgDoc["backup_enabled"].as<bool>();
        }
        if (cfgDoc["backup_ssid"].is<const char *>()) {
            strlcpy(config.backup_ssid, cfgDoc["backup_ssid"] | "", sizeof(config.backup_ssid));
        }
        if (cfgDoc["backup_pass"].is<const char *>()) {
            strlcpy(config.backup_pass, cfgDoc["backup_pass"] | "", sizeof(config.backup_pass));
        }
        if (cfgDoc["country_code"].is<const char *>()) {
            String cc = String(cfgDoc["country_code"] | "VN");
            cc.trim();
            cc.toUpperCase();
            if (cc.length() == 2) {
                strlcpy(config.country_code, cc.c_str(), sizeof(config.country_code));
            }
        }
        if (cfgDoc["dwell_ms_2g"].is<int>()) {
            int dw2 = cfgDoc["dwell_ms_2g"].as<int>();
            if (dw2 >= 0 && dw2 <= 5000) config.dwell_ms_2g = (uint16_t)dw2;
        }
        if (cfgDoc["dwell_ms_5g"].is<int>()) {
            int dw5 = cfgDoc["dwell_ms_5g"].as<int>();
            if (dw5 >= 0 && dw5 <= 3000) config.dwell_ms_5g = (uint16_t)dw5;
        }

        configMgr.saveConfig(config);
        outAppliedVersion = cfgDoc["config_version"] | (respDoc["config_version"] | 1);
        Serial.printf("[ConfigSync] Applied encrypted remote config v%d (station='%s', networks=%u)\n",
                      outAppliedVersion, config.station_id, (unsigned)config.network_count);
        return true;
    }

    static bool reportStationConfig(const String &workerUrl, const String &deviceToken,
                                    const AppConfig &config, const char *action, int configVersion = 0) {
        if (WiFi.status() != WL_CONNECTED) return false;

        JsonDocument plainDoc;
        plainDoc["config_version"] = configVersion;
        plainDoc["station_id"] = config.station_id;
        plainDoc["description"] = config.station_desc;
        plainDoc["power_mode"] = config.power_mode;
        plainDoc["powerbank_keepalive"] = config.powerbank_keepalive;
        plainDoc["light_sleep_enabled"] = config.light_sleep_enabled;
        plainDoc["backup_enabled"] = config.backup_enabled;
        plainDoc["backup_ssid"] = config.backup_ssid;
        plainDoc["backup_pass"] = config.backup_pass;
        plainDoc["country_code"] = config.country_code;
        plainDoc["dwell_ms_2g"] = config.dwell_ms_2g;
        plainDoc["dwell_ms_5g"] = config.dwell_ms_5g;
        JsonArray nets = plainDoc["networks"].to<JsonArray>();
        for (uint8_t i = 0; i < config.network_count && i < MAX_MONITORED_NETWORKS; i++) {
            if (strlen(config.networks[i].ssid) == 0) continue;
            JsonObject no = nets.add<JsonObject>();
            no["ssid"] = config.networks[i].ssid;
            no["password"] = config.networks[i].password;
        }

        String plaintext;
        serializeJson(plainDoc, plaintext);

        JsonDocument reqDoc;
        reqDoc["action"] = action;
        reqDoc["config_version"] = configVersion;
        JsonObject envObj = reqDoc["encrypted_config"].to<JsonObject>();
        if (!ConfigCrypto::encryptJson(plaintext, deviceToken, envObj)) {
            Serial.println(F("[ConfigSync] Failed to encrypt station config"));
            return false;
        }

        String reqBody;
        serializeJson(reqDoc, reqBody);

        String endpoint = workerUrl;
        if (endpoint.endsWith("/")) endpoint.remove(endpoint.length() - 1);
        endpoint += "/api/station/config";

        WiFiClientSecure client;
        configureTlsClient(client);

        HTTPClient http;
        http.setTimeout(12000);
        if (!http.begin(client, endpoint)) {
            return false;
        }

        http.addHeader("Content-Type", "application/json");
        http.addHeader("Authorization", "Bearer " + deviceToken);

        int httpCode = http.POST(reqBody);
        http.end();

        bool ok = (httpCode >= 200 && httpCode < 300);
        Serial.printf("[ConfigSync] Config %s response: HTTP %d\n", action, httpCode);
        return ok;
    }
};
