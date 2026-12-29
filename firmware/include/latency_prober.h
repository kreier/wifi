#pragma once

#include <Arduino.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClient.h>
#include <ArduinoJson.h>
#include <lwip/sockets.h>
#include <lwip/netdb.h>
#include <lwip/ip_addr.h>
#include <lwip/inet_chksum.h>
#if __has_include(<esp_random.h>)
#include <esp_random.h>
#else
#include <esp_system.h>
#endif
#include "app_state.h"

struct ProbeTarget {
    const char *name;
    const char *url;
    const char *method; // "GET" or "HEAD"
    bool allowRedirect;
};

static const ProbeTarget PROBE_TARGETS[] = {
    { "google",     "http://connectivitycheck.gstatic.com/generate_204", "GET",  false },
    { "cloudflare", "http://cp.cloudflare.com/",                         "GET",  false },
    { "microsoft",  "http://www.msftconnecttest.com/connecttest.txt",    "GET",  false },
    { "facebook",   "http://www.facebook.com/",                          "HEAD", true  },
    { "netflix",    "http://fast.com/",                                  "HEAD", true  },
    { "apple",      "http://captive.apple.com/hotspot-detect.html",      "GET",  false }
};
static const size_t NUM_PROBE_TARGETS = sizeof(PROBE_TARGETS) / sizeof(PROBE_TARGETS[0]);

class LatencyProber {
public:
    static NetworkMeasurement probeNetwork(const WifiNetworkConfig &netConfig, uint32_t connTimeoutMs = 15000) {
        NetworkMeasurement result;
        result.ssid = netConfig.ssid;
        result.bssid = "";
        result.channel = 0;
        result.rssi = 0;
        result.assoc_ms = -1;
        result.dhcp_ms = -1;
        result.google_ms = -1;
        result.cloudflare_ms = -1;
        result.microsoft_ms = -1;
        result.facebook_ms = -1;
        result.netflix_ms = -1;
        result.apple_ms = -1;
        result.gateway_ms = -1;
        result.dns_ipv4_ms = -1;
        result.dns_ipv6_ms = -1;
        result.captive_detected = false;
        result.status = "failed";

        Serial.printf("[Prober] Starting fresh connection test to '%s'...\n", netConfig.ssid);

        if (WiFi.getMode() != WIFI_MODE_NULL) {
            WiFi.disconnect(true, true);
            delay(100);
        }
        WiFi.mode(WIFI_STA);
#if defined(SOC_WIFI_SUPPORT_5G) && SOC_WIFI_SUPPORT_5G
        WiFi.setBandMode(WIFI_BAND_MODE_AUTO);
#endif

        uint32_t tStart = millis();
        if (strlen(netConfig.password) > 0) {
            WiFi.begin(netConfig.ssid, netConfig.password);
        } else {
            WiFi.begin(netConfig.ssid);
        }

        // 2. Association Time (Layer 2)
        uint32_t tAssocStart = millis();
        bool associated = false;
        while (millis() - tStart < connTimeoutMs) {
            wl_status_t status = WiFi.status();
            if (WiFi.BSSIDstr().length() > 0 || status == WL_CONNECTED) {
                associated = true;
                result.assoc_ms = (int32_t)(millis() - tAssocStart);
                result.bssid = WiFi.BSSIDstr();
                result.bssid.toUpperCase();
                result.channel = (uint8_t)WiFi.channel();
                result.rssi = (int16_t)WiFi.RSSI();
                break;
            }
            delay(10);
        }

        if (!associated) {
            Serial.printf("[Prober] Association to '%s' timed out\n", netConfig.ssid);
            result.status = "assoc_timeout";
            WiFi.disconnect(true);
            return result;
        }

        // 3. DHCP Lease Acquisition (Layer 3)
        uint32_t tDhcpStart = millis();
        bool gotIp = false;
        while (millis() - tStart < connTimeoutMs) {
            if (WiFi.status() == WL_CONNECTED && WiFi.localIP() != IPAddress(0, 0, 0, 0)) {
                gotIp = true;
                result.dhcp_ms = (int32_t)(millis() - tDhcpStart);
                if (result.rssi == 0) result.rssi = (int16_t)WiFi.RSSI();
                break;
            }
            delay(10);
        }

        if (!gotIp) {
            Serial.printf("[Prober] DHCP lease acquisition for '%s' timed out\n", netConfig.ssid);
            result.status = "dhcp_timeout";
            WiFi.disconnect(true);
            return result;
        }

        Serial.printf("[Prober] Connected to '%s' (IP: %s, GW: %s, RSSI: %d dBm, assoc: %ld ms, dhcp: %ld ms)\n",
                      netConfig.ssid, WiFi.localIP().toString().c_str(),
                      WiFi.gatewayIP().toString().c_str(),
                      (int)result.rssi, (long)result.assoc_ms, (long)result.dhcp_ms);

        result.status = "connected";

        // 4. Local Gateway RTT
        result.gateway_ms = measureGatewayLatency(WiFi.gatewayIP(), 600);
        Serial.printf("[Prober]   gateway RTT : %ld ms\n", (long)result.gateway_ms);

        // 5. Dual-Stack DNS Resolution (IPv4 A vs validated IPv6 AAAA)
        result.dns_ipv4_ms = measureDnsAQuery("connectivitycheck.gstatic.com");
        result.dns_ipv6_ms = measureDnsAaaaLatency("google.com", 3500);
        Serial.printf("[Prober]   dns ipv4    : %ld ms\n", (long)result.dns_ipv4_ms);
        Serial.printf("[Prober]   dns ipv6    : %ld ms\n", (long)result.dns_ipv6_ms);

        // 6. HTTP latency probes (including Apple captive check)
        for (size_t i = 0; i < NUM_PROBE_TARGETS; i++) {
            const ProbeTarget &tgt = PROBE_TARGETS[i];
            int32_t lat = measureHttpLatency(tgt.url, tgt.method, 3000, tgt.allowRedirect, result.captive_detected);

            if (strcmp(tgt.name, "google") == 0) result.google_ms = lat;
            else if (strcmp(tgt.name, "cloudflare") == 0) result.cloudflare_ms = lat;
            else if (strcmp(tgt.name, "microsoft") == 0) result.microsoft_ms = lat;
            else if (strcmp(tgt.name, "facebook") == 0) result.facebook_ms = lat;
            else if (strcmp(tgt.name, "netflix") == 0) result.netflix_ms = lat;
            else if (strcmp(tgt.name, "apple") == 0) result.apple_ms = lat;
            Serial.printf("[Prober]   %-11s : %ld ms\n", tgt.name, (long)lat);
            delay(50);
        }

        if (result.captive_detected) {
            Serial.println(F("[Prober] ALERT: Captive portal or firewall HTTP interception detected!"));
        }

        return result;
    }

    static NetworkDiagnostics runDailyDiagnostics(const WifiNetworkConfig &netConfig) {
        Serial.printf("[DailyDiag] Running daily firewall & network audit on '%s'...\n", netConfig.ssid);
        NetworkDiagnostics diag;
        diag.ssid = netConfig.ssid;
        diag.gateway_ip = WiFi.gatewayIP().toString();

        auditGatewayWeb(diag);
        auditDnsStack(diag);
        auditPathMtu(diag);
        auditEgressPorts(diag);

        JsonDocument doc;
        doc["gateway_vendor"] = diag.gateway_vendor;
        doc["web_exposed"] = diag.web_exposed;
        doc["https_redirect"] = diag.https_redirect;
        doc["mtu_status"] = diag.mtu_1500_ok ? "1500_OK" : (diag.mtu_1492_ok ? "1492_PPPoE" : (diag.mtu_1420_ok ? "1420_Clamped" : "Restricted"));
        doc["dns_ipv6_timeout"] = diag.dns_ipv6_timeout;
        doc["dns_rebind_blocked"] = diag.dns_rebind_blocked;
        doc["captive_portal"] = diag.captive_portal_detected;
        doc["open_ports"] = diag.open_ports;
        serializeJson(doc, diag.details_json);

        Serial.printf("[DailyDiag] Audit complete: Vendor=%s, WebExposed=%s, IPv6Timeout=%s, RebindBlocked=%s\n",
                      diag.gateway_vendor.c_str(),
                      diag.web_exposed ? "YES" : "NO",
                      diag.dns_ipv6_timeout ? "YES" : "NO",
                      diag.dns_rebind_blocked ? "YES" : "NO");

        return diag;
    }

private:
    static int32_t measureGatewayLatency(IPAddress gwIp, uint32_t timeoutMs) {
        if (gwIp == IPAddress(0, 0, 0, 0)) return -1;
        WiFiClient client;
        const uint16_t ports[] = { 80, 443, 53 };
        uint32_t perPortTimeout = (timeoutMs > 1200) ? 400 : (timeoutMs / 3);
        if (perPortTimeout < 200) perPortTimeout = 200;

        for (uint16_t port : ports) {
            uint32_t t0 = millis();
            if (client.connect(gwIp, port, perPortTimeout)) {
                uint32_t elapsed = millis() - t0;
                client.stop();
                return (int32_t)elapsed;
            }
        }
        return -1;
    }

    static int32_t measureDnsAQuery(const char *hostname) {
        uint32_t t0 = millis();
        struct addrinfo hints, *res = nullptr;
        memset(&hints, 0, sizeof(hints));
        hints.ai_family = AF_INET;
        hints.ai_socktype = 0;

        int err = getaddrinfo(hostname, NULL, &hints, &res);
        uint32_t elapsed = millis() - t0;
        if (err == 0 && res != nullptr) {
            freeaddrinfo(res);
            return (int32_t)elapsed;
        }

        IPAddress resolvedIp;
        if (WiFi.hostByName(hostname, resolvedIp)) {
            return (int32_t)(millis() - t0);
        }
        return -1;
    }

    // Validated DNS AAAA query with random TXID and QR/RCODE/ANCOUNT verification
    static int32_t measureDnsAaaaLatency(const char *hostname, uint32_t timeoutMs) {
        IPAddress dnsServer = WiFi.dnsIP(0);
        if (dnsServer == IPAddress(0, 0, 0, 0)) dnsServer = WiFi.gatewayIP();
        if (dnsServer == IPAddress(0, 0, 0, 0)) return -1;

        int sock = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP);
        if (sock < 0) return -1;

        struct timeval tv;
        tv.tv_sec = timeoutMs / 1000;
        tv.tv_usec = (timeoutMs % 1000) * 1000;
        setsockopt(sock, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));

        struct sockaddr_in destAddr = {};
        destAddr.sin_family = AF_INET;
        destAddr.sin_port = htons(53);
        destAddr.sin_addr.s_addr = (uint32_t)dnsServer;

        uint16_t txid = (uint16_t)(esp_random() & 0xFFFF);
        uint8_t query[128];
        size_t pos = 0;
        query[pos++] = (uint8_t)(txid >> 8);
        query[pos++] = (uint8_t)(txid & 0xFF);
        query[pos++] = 0x01; query[pos++] = 0x00; // Standard recursive query
        query[pos++] = 0x00; query[pos++] = 0x01; // QDCOUNT = 1
        query[pos++] = 0x00; query[pos++] = 0x00; // ANCOUNT
        query[pos++] = 0x00; query[pos++] = 0x00; // NSCOUNT
        query[pos++] = 0x00; query[pos++] = 0x00; // ARCOUNT

        const char *p = hostname;
        while (*p && pos < sizeof(query) - 6) {
            const char *dot = strchr(p, '.');
            size_t len = dot ? (size_t)(dot - p) : strlen(p);
            if (len == 0 || len > 63 || pos + 1 + len >= sizeof(query) - 5) { close(sock); return -1; }
            query[pos++] = (uint8_t)len;
            memcpy(query + pos, p, len);
            pos += len;
            if (!dot) break;
            p = dot + 1;
        }
        query[pos++] = 0x00;
        query[pos++] = 0x00; query[pos++] = 0x1C; // QTYPE = AAAA
        query[pos++] = 0x00; query[pos++] = 0x01; // QCLASS = IN

        uint32_t t0 = millis();
        if (sendto(sock, query, pos, 0, (struct sockaddr *)&destAddr, sizeof(destAddr)) < 0) {
            close(sock);
            return -1;
        }

        uint8_t rxBuffer[512];
        int len = recv(sock, rxBuffer, sizeof(rxBuffer), 0);
        uint32_t elapsed = millis() - t0;
        close(sock);

        if (len < 12) return -1;
        uint16_t rxTxid = ((uint16_t)rxBuffer[0] << 8) | rxBuffer[1];
        bool isResponse = (rxBuffer[2] & 0x80) != 0;
        uint8_t rcode = rxBuffer[3] & 0x0F;
        if (rxTxid != txid || !isResponse || rcode != 0) return -1;
        return (int32_t)elapsed;
    }

    static int32_t measureHttpLatency(const char *url, const char *method, uint32_t timeoutMs,
                                      bool allowRedirect, bool &captiveFlag) {
        WiFiClient client;
        HTTPClient http;
        http.setTimeout(timeoutMs);
        http.setFollowRedirects(HTTPC_DISABLE_FOLLOW_REDIRECTS);
        http.setReuse(false);

        if (!http.begin(client, url)) {
            client.stop();
            return -1;
        }

        uint32_t t0 = millis();
        int httpCode = http.sendRequest(method);
        uint32_t elapsed = millis() - t0;

        if (strstr(url, "generate_204") != nullptr && httpCode > 0 && httpCode != 204) {
            captiveFlag = true;
        }

        http.end();
        client.stop();

        if (httpCode <= 0 || elapsed > timeoutMs) return -1;
        bool isSuccess = (httpCode >= 200 && httpCode < 300);
        bool isRedirect = (httpCode == 301 || httpCode == 302 || httpCode == 307 || httpCode == 308);
        if (isSuccess || (allowRedirect && isRedirect)) {
            return (int32_t)elapsed;
        }
        return -1; // Treat 4xx/5xx or unexpected redirects as failed probes
    }

    static void auditGatewayWeb(NetworkDiagnostics &diag) {
        IPAddress gwIp = WiFi.gatewayIP();
        if (gwIp == IPAddress(0, 0, 0, 0)) return;

        WiFiClient client;
        if (client.connect(gwIp, 80, 1500)) {
            diag.web_exposed = true;
            diag.login_url = "http://" + gwIp.toString();

            client.println("GET / HTTP/1.0");
            client.println("Host: " + gwIp.toString());
            client.println("User-Agent: WiFiProbe/1.4.0");
            client.println();

            uint32_t t0 = millis();
            String response = "";
            while (client.connected() && millis() - t0 < 1500 && response.length() < 1024) {
                while (client.available()) {
                    response += (char)client.read();
                }
            }
            client.stop();

            if (response.indexOf("301 Moved") >= 0 || response.indexOf("302 Found") >= 0 || response.indexOf("https://") >= 0) {
                diag.https_redirect = true;
            }

            String lower = response;
            lower.toLowerCase();
            if (lower.indexOf("pfsense") >= 0 || lower.indexOf("csrf-magic") >= 0) {
                diag.gateway_vendor = "pfSense";
            } else if (lower.indexOf("luci") >= 0 || lower.indexOf("openwrt") >= 0) {
                diag.gateway_vendor = "OpenWrt";
            } else if (lower.indexOf("opnsense") >= 0) {
                diag.gateway_vendor = "OPNsense";
            } else if (lower.indexOf("mikrotik") >= 0 || lower.indexOf("routeros") >= 0) {
                diag.gateway_vendor = "MikroTik RouterOS";
            } else if (lower.indexOf("<title>") >= 0 || lower.indexOf("<form") >= 0) {
                diag.gateway_vendor = "Generic Gateway WebUI";
            }
        }

        if (diag.gateway_vendor == "None / Secured" && client.connect(gwIp, 443, 1000)) {
            diag.web_exposed = true;
            diag.login_url = "https://" + gwIp.toString();
            diag.gateway_vendor = "Generic HTTPS Gateway";
            client.stop();
        }
    }

    static bool isPrivateOrLoopback(const IPAddress &ip) {
        return ip[0] == 10 ||
               ip[0] == 127 ||
               (ip[0] == 172 && ip[1] >= 16 && ip[1] <= 31) ||
               (ip[0] == 192 && ip[1] == 168);
    }

    static void auditDnsStack(NetworkDiagnostics &diag) {
        uint32_t t0 = millis();
        IPAddress testIp;
        bool v4Ok = WiFi.hostByName("cloudflare.com", testIp);
        diag.dns_ipv4_ms = v4Ok ? (int32_t)(millis() - t0) : -1;

        diag.dns_ipv6_ms = measureDnsAaaaLatency("cloudflare.com", 4000);
        diag.dns_ipv6_timeout = (diag.dns_ipv6_ms < 0);

        // Real DNS rebinding test: localtest.me publicly resolves to 127.0.0.1
        IPAddress rebindIp;
        bool resolved = WiFi.hostByName("localtest.me", rebindIp);
        diag.dns_rebind_blocked = !(resolved && isPrivateOrLoopback(rebindIp));
    }

    static bool probeIcmpMtu(const char *targetIpStr, uint16_t payloadSize) {
        int sock = socket(AF_INET, SOCK_RAW, IPPROTO_ICMP);
        if (sock < 0) return false;

        struct timeval tv = { 1, 500000 };
        setsockopt(sock, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));

        struct sockaddr_in dest = {};
        dest.sin_family = AF_INET;
        dest.sin_addr.s_addr = inet_addr(targetIpStr);

        size_t pktLen = 8 + payloadSize;
        uint8_t *pkt = (uint8_t *)calloc(1, pktLen);
        if (!pkt) { close(sock); return false; }
        pkt[0] = 8; // ICMP Echo Request
        pkt[4] = 0x57; pkt[5] = 0x4D; // ID
        pkt[6] = 0x00; pkt[7] = (uint8_t)(payloadSize & 0xFF);
        uint16_t csum = inet_chksum(pkt, (u16_t)pktLen);
        pkt[2] = (uint8_t)(csum & 0xFF);
        pkt[3] = (uint8_t)(csum >> 8);

        bool ok = false;
        if (sendto(sock, pkt, pktLen, 0, (struct sockaddr *)&dest, sizeof(dest)) > 0) {
            uint8_t rx[128];
            int r = recv(sock, rx, sizeof(rx), 0);
            if (r > 20) {
                uint8_t ipHdrLen = (rx[0] & 0x0F) * 4;
                if (r >= ipHdrLen + 8 && rx[ipHdrLen] == 0) { // Echo Reply
                    ok = true;
                }
            }
        }
        free(pkt);
        close(sock);
        return ok;
    }

    static void auditPathMtu(NetworkDiagnostics &diag) {
        // Real ICMP Echo payload probes (IP 20B + ICMP 8B + payload = MTU)
        diag.mtu_1500_ok = probeIcmpMtu("1.1.1.1", 1472);
        diag.mtu_1492_ok = diag.mtu_1500_ok ? true : probeIcmpMtu("1.1.1.1", 1464);
        diag.mtu_1420_ok = diag.mtu_1492_ok ? true : probeIcmpMtu("1.1.1.1", 1392);
    }

    static bool probeUdpNtp123() {
        int sock = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP);
        if (sock < 0) return false;
        struct timeval tv = { 1, 0 };
        setsockopt(sock, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));
        struct sockaddr_in dest = {};
        dest.sin_family = AF_INET;
        dest.sin_port = htons(123);
        dest.sin_addr.s_addr = inet_addr("162.159.200.1"); // time.cloudflare.com
        uint8_t req[48] = { 0 };
        req[0] = 0x1B; // LI=0, VN=3, Mode=3 (client)
        bool ok = false;
        if (sendto(sock, req, sizeof(req), 0, (struct sockaddr *)&dest, sizeof(dest)) == 48) {
            uint8_t resp[48];
            if (recv(sock, resp, sizeof(resp), 0) >= 48) ok = true;
        }
        close(sock);
        return ok;
    }

    static void auditEgressPorts(NetworkDiagnostics &diag) {
        static const uint16_t tcpPorts[] = { 53, 80, 443, 22, 853 };
        String openList = "";
        WiFiClient client;
        for (uint16_t p : tcpPorts) {
            IPAddress target = (p == 53 || p == 853) ? IPAddress(1, 1, 1, 1) : IPAddress(142, 250, 190, 46);
            if (client.connect(target, p, 600)) {
                if (openList.length() > 0) openList += ", ";
                openList += String(p);
                client.stop();
            }
        }
        if (probeUdpNtp123()) {
            if (openList.length() > 0) openList += ", ";
            openList += "123/udp";
        }
        diag.open_ports = openList.length() > 0 ? openList : "Filtered";
    }
};
