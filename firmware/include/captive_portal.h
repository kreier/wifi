#pragma once

#include <Arduino.h>
#include <WiFi.h>
#include <WebServer.h>
#include <DNSServer.h>
#include "board_pins.h"
#include "app_state.h"
#include "app_config.h"
#include "led_controller.h"

class CaptivePortalManager {
public:
    CaptivePortalManager(AppConfigManager &configMgr, LedController &led)
        : _configMgr(configMgr), _led(led), _server(80), _clientConnected(false),
          _portalDone(false), _apStartTime(0), _timeoutPaused(false) {}

    bool startPortal(AppConfig &config, uint32_t timeoutSeconds = 60) {
        WiFi.disconnect(true, true);
        delay(100);
        WiFi.mode(WIFI_AP);

        // Derive SSID from efuse MAC
        uint64_t chipId = ESP.getEfuseMac();
        char apSsid[32];
        snprintf(apSsid, sizeof(apSsid), "WIFI-Mon-%04X", (uint16_t)(chipId & 0xFFFF));

        IPAddress apIP(192, 168, 4, 1);
        IPAddress netMask(255, 255, 255, 0);
        WiFi.softAPConfig(apIP, apIP, netMask);
        WiFi.softAP(apSsid);

        Serial.printf("[Portal] Started Soft-AP '%s' at IP: %s\n", apSsid, WiFi.softAPIP().toString().c_str());

        // DNS Server for captive redirection
        _dnsServer.start(53, "*", apIP);

        // Set LED to 2 Hz blink while waiting for client
        _led.setBlinkRateHz(2.0f);

        _clientConnected = false;
        _timeoutPaused = false;
        _lastClientDisconnectMs = 0;
        _lastLogSec = 0;
        _portalDone = false;
        _apStartTime = millis();
        _timeoutMs = timeoutSeconds * 1000;

        setupWebServer(config);
        _server.begin();
        Serial.println(F("[Portal] Web server listening on port 80"));

        // Event loop
        while (!_portalDone) {
            _dnsServer.processNextRequest();
            _server.handleClient();
            _led.update();

            if (digitalRead(BOOT_BUTTON_PIN) == LOW && !_clientConnected) {
                Serial.println(F("[Portal] BOOT button pressed. Skipping setup portal."));
                break;
            }

            int stationNum = WiFi.softAPgetStationNum();
            if (stationNum > 0) {
                if (!_clientConnected) {
                    _clientConnected = true;
                    _timeoutPaused = true;
                    _lastClientDisconnectMs = 0;
                    _led.setSolid(true);
                    Serial.printf("[Portal] Client connected! (%d active). Paused AP timeout.\n", stationNum);
                }
            } else if (_clientConnected) {
                // Client disconnected without saving — resume timeout after a 60s grace window
                if (_lastClientDisconnectMs == 0) {
                    _lastClientDisconnectMs = millis();
                    _led.setBlinkRateHz(2.0f);
                    Serial.println(F("[Portal] Client disconnected. Will exit AP mode in 60s if no client reconnects."));
                } else if (millis() - _lastClientDisconnectMs >= 60000) {
                    Serial.println(F("[Portal] No client reconnected within 60s. Exiting AP mode."));
                    break;
                }
            }

            uint32_t elapsedSec = (millis() - _apStartTime) / 1000;
            if (!_timeoutPaused && (elapsedSec != _lastLogSec) && (elapsedSec > 0) && (elapsedSec % 10 == 0)) {
                _lastLogSec = elapsedSec;
                Serial.printf("[Portal] Waiting for setup client (%u/%u s remaining, press BOOT to skip)...\n",
                              (unsigned)(timeoutSeconds - elapsedSec), (unsigned)timeoutSeconds);
            }

            if (!_timeoutPaused) {
                if (millis() - _apStartTime >= _timeoutMs) {
                    Serial.println(F("[Portal] Timeout reached without client connection. Exiting AP mode."));
                    break;
                }
            }

            delay(10);
        }

        // Cleanup
        _server.stop();
        _dnsServer.stop();
        WiFi.softAPdisconnect(true);
        WiFi.mode(WIFI_OFF);
        _led.setOff();
        Serial.println(F("[Portal] Soft-AP mode stopped."));

        return _portalDone;
    }

private:
    void setupWebServer(AppConfig &config) {
        // Captive portal detection endpoints
        auto redirectHandler = [this]() {
            _server.sendHeader("Location", "http://192.168.4.1/", true);
            _server.send(302, "text/plain", "");
        };

        _server.on("/generate_204", redirectHandler);
        _server.on("/hotspot-detect.html", redirectHandler);
        _server.on("/canonical.html", redirectHandler);
        _server.on("/connecttest.txt", redirectHandler);
        _server.on("/ncsi.txt", redirectHandler);

        // Portal Root UI
        _server.on("/", HTTP_GET, [this, &config]() {
            _server.send(200, "text/html", buildHtmlForm(config));
        });

        // Form Submission Handler
        _server.on("/save", HTTP_POST, [this, &config]() {
            handleFormSave(config);
        });
    }

    String buildHtmlForm(const AppConfig &config) {
        String html = F("<!DOCTYPE html><html lang='en'><head>"
            "<meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>"
            "<title>WIFI Monitor Setup</title><style>"
            ":root{--bg:#0f172a;--card:#1e293b;--text:#f8fafc;--muted:#94a3b8;--border:#334155;"
            "--primary:#38bdf8;--primary-hover:#0284c7;--success:#22c55e}"
            "*{box-sizing:border-box;margin:0;padding:0}"
            "body{background:var(--bg);color:var(--text);font-family:system-ui,-apple-system,sans-serif;"
            "padding:1.5rem;display:flex;justify-content:center}"
            ".card{background:var(--card);border:1px solid var(--border);border-radius:1rem;padding:2rem;"
            "width:100%;max-width:540px;box-shadow:0 10px 25px -5px rgba(0,0,0,0.5)}"
            "h1{font-size:1.5rem;color:var(--primary);margin-bottom:0.5rem;display:flex;align-items:center;gap:0.5rem}"
            "p.sub{color:var(--muted);font-size:0.875rem;margin-bottom:1.5rem}"
            ".section-title{font-size:1rem;font-weight:600;margin:1.25rem 0 0.75rem;color:var(--primary);"
            "border-bottom:1px solid var(--border);padding-bottom:0.25rem}"
            ".field{margin-bottom:1rem}"
            "label{display:block;font-size:0.875rem;font-weight:500;margin-bottom:0.25rem;color:var(--text)}"
            "input,select{width:100%;padding:0.625rem;border-radius:0.5rem;border:1px solid var(--border);"
            "background:#0f172a;color:#fff;font-size:0.875rem}"
            "input:focus,select:focus{outline:none;border-color:var(--primary)}"
            ".row{display:grid;grid-template-columns:1fr 1fr;gap:0.75rem}"
            ".net-box{background:#111827;border:1px solid var(--border);border-radius:0.5rem;padding:0.75rem;margin-bottom:0.75rem}"
            ".pwd-wrap{position:relative;display:flex}"
            ".pwd-wrap input{padding-right:3rem}"
            ".toggle-btn{position:absolute;right:0.5rem;top:50%;transform:translateY(-50%);background:none;"
            "border:none;color:var(--muted);cursor:pointer;font-size:0.75rem;padding:0.25rem}"
            ".chk-row{display:flex;align-items:flex-start;gap:0.75rem;margin-top:0.5rem}"
            ".chk{width:1.25rem;min-width:1.25rem;height:1.25rem;accent-color:var(--primary);cursor:pointer;margin-top:0.2rem}"
            ".chk-lbl{cursor:pointer;margin-bottom:0.1rem;font-weight:600}"
            ".chk-hint{color:var(--muted);font-size:0.75rem;display:block}"
            "button[type='submit']{width:100%;background:var(--primary);color:#0f172a;font-weight:600;padding:0.75rem;"
            "border:none;border-radius:0.5rem;cursor:pointer;font-size:1rem;margin-top:1.5rem;transition:background 0.2s}"
            "button[type='submit']:hover{background:var(--primary-hover)}"
            "</style></head><body><div class='card'>"
            "<h1>&#128246; Wi-Fi Monitor Setup</h1>"
            "<p class='sub'>Configure device identity, hardware board profile, and network credentials.</p>"
            "<form method='POST' action='/save'>");

        // Identity
        html += F("<div class='section-title'>Device Identity</div>");
        html += F("<div class='field'><label for='station_id'>Station ID *</label>"
                  "<input type='text' id='station_id' name='station_id' required maxlength='63' value='");
        html += String(config.station_id);
        html += F("' placeholder='e.g. 9E1-9 or office-node-1'></div>");

        html += F("<div class='field'><label for='station_desc'>Description</label>"
                  "<input type='text' id='station_desc' name='station_desc' maxlength='127' value='");
        html += String(config.station_desc);
        html += F("' placeholder='e.g. 2nd Floor Server Room'></div>");

        // Hardware Profile
        html += F("<div class='section-title'>Hardware Board Profile</div>");
        html += F("<div class='field'><label for='hw_type'>Target Board Preset</label>"
                  "<select id='hw_type' name='hw_type' onchange='updateHwPreset()'>");
        html += "<option value='0'" + String(config.hw.board_type == BOARD_T18 ? " selected" : "") + ">LILYGO T18 (LED: GPIO 5, Battery: GPIO 35, 100k/100k)</option>";
        html += "<option value='1'" + String(config.hw.board_type == BOARD_T8 ? " selected" : "") + ">LILYGO T8 (LED: GPIO 21, Battery: GPIO 35, 100k/100k)</option>";
        html += "<option value='2'" + String(config.hw.board_type == BOARD_DEVKIT ? " selected" : "") + ">ESP32 DevKit V1 (LED: GPIO 2, No Battery)</option>";
        html += "<option value='4'" + String(config.hw.board_type == BOARD_C3_SUPERMINI ? " selected" : "") + ">ESP32-C3 Super Mini (LED: GPIO 8, No Battery)</option>";
        html += "<option value='5'" + String(config.hw.board_type == BOARD_ESP32S3 ? " selected" : "") + ">ESP32-S3 DevKit (LED: GPIO 2, No Battery)</option>";
        html += "<option value='6'" + String(config.hw.board_type == BOARD_ESP32C5 ? " selected" : "") + ">ESP32-C5 Mini (Wi-Fi 6 / 2.4 &amp; 5 GHz, LED: GPIO 23 Active-Low, No Battery)</option>";
        html += "<option value='8'" + String(config.hw.board_type == BOARD_ESP32C5_WAVESHARE ? " selected" : "") + ">Waveshare ESP32-C5-WIFI6-KIT (RGB: GPIO 27, Battery: GPIO 6, 200k/100k)</option>";
        html += "<option value='7'" + String(config.hw.board_type == BOARD_ESP32C6 ? " selected" : "") + ">ESP32-C6 Multi-Radio (Wi-Fi 6 / BLE 5 / Zigbee &amp; Thread, RGB: GPIO 8)</option>";
        html += "<option value='3'" + String(config.hw.board_type == BOARD_CUSTOM ? " selected" : "") + ">Custom Board (Manual Configuration)</option>";
        html += F("</select></div>");

        html += F("<div class='row'>"
                  "<div class='field'><label for='led_pin'>Status LED Pin (GPIO)</label>"
                  "<input type='number' id='led_pin' name='led_pin' value='");
        html += String(config.hw.status_led_pin);
        html += F("'></div>"
                  "<div class='field'><label for='rgb_pin'>WS2812 RGB Pin (-1 to disable)</label>"
                  "<input type='number' id='rgb_pin' name='rgb_pin' value='");
        html += String(config.hw.rgb_led_pin);
        html += F("'></div></div>");

        html += F("<div class='field chk-row' style='margin-top:0;margin-bottom:1rem'>"
                  "<input type='checkbox' class='chk' id='led_inv' name='led_inv' value='1'");
        if (config.hw.led_active_low) {
            html += F(" checked");
        }
        html += F("><div><label for='led_inv' class='chk-lbl'>Active-Low Status LED (LOW = ON)</label>"
                  "<span class='chk-hint'>Enable for boards with inverted status LED (e.g. C3 SuperMini GPIO 8, C5 Mini GPIO 23).</span></div></div>");

        html += F("<div class='row'>"
                  "<div class='field'><label for='bat_pin'>Battery ADC Pin (-1 to disable)</label>"
                  "<input type='number' id='bat_pin' name='bat_pin' value='");
        html += String(config.hw.battery_pin);
        html += F("'></div>"
                  "<div class='field'><label for='bat_div'>Battery Divider Ratio</label>"
                  "<input type='number' step='0.001' id='bat_div' name='bat_div' value='");
        html += String(config.hw.battery_divider, 3);
        html += F("'></div></div>");

        html += F("<div class='field'><label for='hw_name'>Hardware Label</label>"
                  "<input type='text' id='hw_name' name='hw_name' value='");
        html += String(config.hw.board_name);
        html += F("'></div>");

        html += F("<div class='field'><label for='cc'>Wi-Fi Regulatory Country Code</label>"
                  "<select id='cc' name='cc'>");
        const char *ccOpts[] = { "VN", "DE", "GB", "FR", "US", "CA", "JP", "AU", "SG" };
        const char *ccLabels[] = {
            "VN - Vietnam (Ch 1-13)", "DE - Germany/EU (Ch 1-13)", "GB - United Kingdom (Ch 1-13)",
            "FR - France (Ch 1-13)", "US - United States (Ch 1-11)", "CA - Canada (Ch 1-11)",
            "JP - Japan (Ch 1-14)", "AU - Australia (Ch 1-13)", "SG - Singapore (Ch 1-13)"
        };
        for (int i = 0; i < 9; i++) {
            html += "<option value='" + String(ccOpts[i]) + "'" + String(strcmp(config.country_code, ccOpts[i]) == 0 ? " selected" : "") + ">" + String(ccLabels[i]) + "</option>";
        }
        html += F("</select></div>");

        // Power Management / Power Mode & Power Bank Keep-Alive
        html += F("<div class='section-title'>Power Management</div>");
        html += F("<div class='field'><label for='pwr_mode'>Power Mode</label>"
                  "<select id='pwr_mode' name='pwr_mode'>");
        html += "<option value='0'" + String(config.power_mode == POWER_AUTO ? " selected" : "") + ">Auto (Battery ADC &le; 4.2V &rarr; 10m Light Sleep, USB &rarr; 2m Always-On)</option>";
        html += "<option value='1'" + String(config.power_mode == POWER_DEEP_SLEEP_30M ? " selected" : "") + ">Mode 0: Ultra-Low Power (Deep Sleep, 30-min cycle)</option>";
        html += "<option value='2'" + String(config.power_mode == POWER_LIGHT_SLEEP_10M ? " selected" : "") + ">Mode 1: Balanced Battery (Light Sleep, 10-min cycle)</option>";
        html += "<option value='3'" + String(config.power_mode == POWER_ALWAYS_ON_2M ? " selected" : "") + ">Mode 2: Always-On USB/AC (2-min subcycles, no sleep)</option>";
        html += F("</select></div>");

        html += F("<div class='field chk-row'>"
                  "<input type='checkbox' class='chk' id='pb_alive' name='pb_alive' value='1'");
        if (config.powerbank_keepalive) {
            html += F(" checked");
        }
        html += F("><div><label for='pb_alive' class='chk-lbl'>Power Bank Keep-Alive</label>"
                  "<span class='chk-hint'>"
                  "Wake every 20s (120ms burst) to prevent USB power bank shutoff; uses 10m cycle / 30m scan.</span></div></div>");

        html += F("<div class='field chk-row'>"
                  "<input type='checkbox' class='chk' id='ls_en' name='ls_en' value='1'");
        if (config.light_sleep_enabled) {
            html += F(" checked");
        }
        html += F("><div><label for='ls_en' class='chk-lbl'>Enable Light Sleep on Battery</label>"
                  "<span class='chk-hint'>"
                  "Use hardware Light Sleep between 10m battery cycles. Disable to keep USB-Serial active or avoid wake issues.</span></div></div>");

        // Monitored Networks
        html += F("<div class='section-title'>Monitored Wi-Fi Networks</div>");
        for (int i = 0; i < MAX_MONITORED_NETWORKS; i++) {
            String netSsid = (i < config.network_count) ? String(config.networks[i].ssid) : "";
            String netPass = (i < config.network_count) ? String(config.networks[i].password) : "";
            html += "<div class='net-box'>";
            html += "<div class='field'><label>Network " + String(i + 1) + " SSID</label>";
            html += "<input type='text' name='ssid_" + String(i) + "' value='" + netSsid + "' placeholder='Network SSID (Leave blank to omit)'></div>";
            html += "<div class='field'><label>Password</label><div class='pwd-wrap'>";
            html += "<input type='password' id='pwd_" + String(i) + "' name='pass_" + String(i) + "' value='" + netPass + "' placeholder='Password (or leave blank for Open)'>";
            html += "<button type='button' class='toggle-btn' onclick='togglePwd(\"pwd_" + String(i) + "\")'>Show</button></div></div></div>";
        }

        // Backup Internet Connection
        html += F("<div class='section-title'>Backup Internet Connection</div>");
        html += F("<div class='field chk-row'>"
                  "<input type='checkbox' class='chk' id='bkp_en' name='bkp_en' value='1'");
        if (config.backup_enabled) {
            html += F(" checked");
        }
        html += F("><div><label for='bkp_en' class='chk-lbl'>Enable Backup Failover</label>"
                  "<span class='chk-hint'>"
                  "Use backup hotspot when monitored SSIDs lack internet.</span></div></div>");

        html += F("<div class='row'>"
                  "<div class='field'><label for='bkp_ssid'>Backup Hotspot SSID</label>"
                  "<input type='text' id='bkp_ssid' name='bkp_ssid' maxlength='32' placeholder='Optional hotspot SSID' value='");
        html += String(config.backup_ssid);
        html += F("'></div>"
                  "<div class='field'><label for='bkp_pass'>Backup Password</label><div class='pwd-wrap'>"
                  "<input type='password' id='bkp_pass' name='bkp_pass' maxlength='64' placeholder='Hotspot password' value='");
        html += String(config.backup_pass);
        html += F("'><button type='button' class='toggle-btn' onclick='togglePwd(\"bkp_pass\")'>Show</button></div></div></div>");

        // Worker & Bootstrap Security
        html += F("<div class='section-title'>Cloudflare Worker & Provisioning</div>");
        html += F("<div class='field'><label for='worker_url'>Worker Base URL *</label>"
                  "<input type='url' id='worker_url' name='worker_url' required maxlength='127' value='");
        html += String(strlen(config.worker_url) > 0 ? config.worker_url : DEFAULT_WORKER_URL);
        html += F("'></div>");

        html += F("<div class='field'><label for='master_phrase'>Master Phrase (Bootstrap Secret) *</label>"
                  "<div class='pwd-wrap'>"
                  "<input type='password' id='master_phrase' name='master_phrase' required maxlength='63' value='");
        html += String(config.master_phrase);
        html += F("' placeholder='Worker MASTER_PHRASE for token provisioning'>"
                  "<button type='button' class='toggle-btn' onclick='togglePwd(\"master_phrase\")'>Show</button></div></div>");

        // Release Channel / Canary
        html += F("<div class='section-title'>Firmware Release Channel</div>");
        html += F("<div class='field chk-row'>"
                  "<input type='checkbox' class='chk' id='is_canary' name='is_canary' value='1'");
        if (config.is_canary) {
            html += F(" checked");
        }
        html += F("><div><label for='is_canary' class='chk-lbl'>Canary / Beta Channel</label>"
                  "<span class='chk-hint'>"
                  "Receive pre-release canary firmware OTA updates.</span></div></div>");

        // Submit Button & JavaScript
        html += F("<button type='submit'>Save and Start Monitoring</button></form></div>"
                  "<script>"
                  "function togglePwd(id){"
                  "  const inp = document.getElementById(id);"
                  "  const btn = event.target;"
                  "  if(inp.type==='password'){inp.type='text';btn.innerText='Hide';}"
                  "  else{inp.type='password';btn.innerText='Show';}"
                  "}"
                  "function updateHwPreset(){"
                  "  const t = parseInt(document.getElementById('hw_type').value);"
                  "  const led = document.getElementById('led_pin');"
                  "  const rgb = document.getElementById('rgb_pin');"
                  "  const inv = document.getElementById('led_inv');"
                  "  const bat = document.getElementById('bat_pin');"
                  "  const div = document.getElementById('bat_div');"
                  "  const lbl = document.getElementById('hw_name');"
                  "  if(t===0){led.value=5;rgb.value=-1;inv.checked=false;bat.value=35;div.value='0.500';lbl.value='T18';}"
                  "  else if(t===1){led.value=21;rgb.value=-1;inv.checked=false;bat.value=35;div.value='0.500';lbl.value='T8';}"
                  "  else if(t===2){led.value=2;rgb.value=-1;inv.checked=false;bat.value=-1;div.value='0.500';lbl.value='DevKitV1';}"
                  "  else if(t===4){led.value=8;rgb.value=-1;inv.checked=true;bat.value=-1;div.value='0.500';lbl.value='C3SuperMini';}"
                  "  else if(t===5){led.value=2;rgb.value=-1;inv.checked=false;bat.value=-1;div.value='0.500';lbl.value='ESP32S3';}"
                  "  else if(t===6){led.value=23;rgb.value=-1;inv.checked=true;bat.value=-1;div.value='0.333';lbl.value='ESP32C5';}"
                  "  else if(t===8){led.value=27;rgb.value=27;inv.checked=false;bat.value=6;div.value='0.333';lbl.value='ESP32C5';}"
                  "  else if(t===7){led.value=8;rgb.value=8;inv.checked=false;bat.value=-1;div.value='0.500';lbl.value='ESP32C6';}"
                  "  else if(t===3){lbl.value='Custom';}"
                  "}"
                  "</script></body></html>");

        return html;
    }

    void handleFormSave(AppConfig &config) {
        String stId = _server.arg("station_id");
        String stDesc = _server.arg("station_desc");
        String workerUrl = _server.arg("worker_url");
        String masterPhrase = _server.arg("master_phrase");

        stId.trim();
        stDesc.trim();
        workerUrl.trim();
        masterPhrase.trim();

        if (stId.length() == 0 || workerUrl.length() == 0) {
            _server.send(400, "text/plain", "Missing required fields: Station ID or Worker URL");
            return;
        }

        // Check if Station ID has changed
        bool stationIdChanged = (strcmp(config.station_id, stId.c_str()) != 0);

        strlcpy(config.station_id, stId.c_str(), sizeof(config.station_id));
        strlcpy(config.station_desc, stDesc.c_str(), sizeof(config.station_desc));
        strlcpy(config.worker_url, workerUrl.c_str(), sizeof(config.worker_url));
        if (masterPhrase.length() > 0) {
            strlcpy(config.master_phrase, masterPhrase.c_str(), sizeof(config.master_phrase));
        }

        // Hardware Profile
        uint8_t hwType = (uint8_t)_server.arg("hw_type").toInt();
        config.hw.setPreset((BoardType)hwType);
        String hwName = _server.arg("hw_name");
        hwName.trim();
        if (hwName.length() > 0) {
            strlcpy(config.hw.board_name, hwName.c_str(), sizeof(config.hw.board_name));
        }
        config.hw.status_led_pin = (int8_t)_server.arg("led_pin").toInt();
        config.hw.rgb_led_pin = _server.hasArg("rgb_pin") ? (int8_t)_server.arg("rgb_pin").toInt() : -1;
        config.hw.led_active_low = _server.hasArg("led_inv");
        config.hw.battery_pin = (int8_t)_server.arg("bat_pin").toInt();
        config.hw.battery_divider = _server.arg("bat_div").toFloat();
        if (config.hw.battery_divider <= 0.01f) config.hw.battery_divider = 0.5f;

        // Apply new LED pin immediately
        _led.setRgbPin(config.hw.rgb_led_pin);
        _led.setPin(config.hw.status_led_pin);
        _led.setActiveLow(config.hw.led_active_low);

        // Power Management
        uint8_t pwrMode = _server.hasArg("pwr_mode") ? (uint8_t)_server.arg("pwr_mode").toInt() : (uint8_t)POWER_AUTO;
        if (pwrMode > POWER_ALWAYS_ON_2M) pwrMode = POWER_AUTO;
        config.power_mode = pwrMode;
        config.powerbank_keepalive = _server.hasArg("pb_alive");
        config.light_sleep_enabled = _server.hasArg("ls_en");

        // Regulatory region
        if (_server.hasArg("cc")) {
            String cc = _server.arg("cc");
            cc.trim();
            cc.toUpperCase();
            if (cc.length() == 2) {
                strlcpy(config.country_code, cc.c_str(), sizeof(config.country_code));
            }
        }

        // Backup Internet Connection (no hardcoded default SSID/password)
        config.backup_enabled = _server.hasArg("bkp_en");
        String bkpSsid = _server.arg("bkp_ssid");
        String bkpPass = _server.arg("bkp_pass");
        bkpSsid.trim();
        strlcpy(config.backup_ssid, bkpSsid.c_str(), sizeof(config.backup_ssid));
        strlcpy(config.backup_pass, bkpPass.c_str(), sizeof(config.backup_pass));

        // Canary Release Channel
        config.is_canary = _server.hasArg("is_canary");

        // Networks
        config.network_count = 0;
        for (int i = 0; i < MAX_MONITORED_NETWORKS; i++) {
            String ssid = _server.arg("ssid_" + String(i));
            String pass = _server.arg("pass_" + String(i));
            ssid.trim();
            if (ssid.length() > 0) {
                strlcpy(config.networks[config.network_count].ssid, ssid.c_str(), sizeof(config.networks[0].ssid));
                strlcpy(config.networks[config.network_count].password, pass.c_str(), sizeof(config.networks[0].password));
                config.network_count++;
            }
        }

        config.is_configured = (config.network_count > 0);
        _configMgr.saveConfig(config);

        if (stationIdChanged) {
            Serial.println(F("[Portal] Station ID changed! Clearing device token so station re-registers under new ID."));
            _configMgr.clearDeviceToken();
        }

        String resp = F("<!DOCTYPE html><html><head><meta charset='utf-8'>"
                        "<meta name='viewport' content='width=device-width,initial-scale=1'>"
                        "<title>Configuration Saved</title><style>"
                        "body{background:#0f172a;color:#f8fafc;font-family:sans-serif;padding:2rem;text-align:center}"
                        ".box{background:#1e293b;border-radius:1rem;padding:2rem;max-width:400px;margin:auto}"
                        "h2{color:#22c55e;margin-bottom:1rem}p{color:#94a3b8;line-height:1.5}"
                        "</style></head><body><div class='box'>"
                        "<h2>Settings Saved!</h2>"
                        "<p>The ESP32 is now rebooting and switching to monitoring mode with the new settings.</p>"
                        "</div></body></html>");

        _server.send(200, "text/html", resp);
        Serial.printf("[Portal] Saved configuration for station '%s' (%s). Rebooting ESP...\n",
                      config.station_id, config.hw.board_name);

        delay(1500);
        _portalDone = true;
        ESP.restart();
    }

    AppConfigManager &_configMgr;
    LedController &_led;
    WebServer _server;
    DNSServer _dnsServer;
    bool _clientConnected;
    bool _portalDone;
    uint32_t _apStartTime;
    uint32_t _timeoutMs;
    uint32_t _lastClientDisconnectMs = 0;
    uint32_t _lastLogSec = 0;
    bool _timeoutPaused;
};
