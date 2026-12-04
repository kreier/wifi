#pragma once

#include <Arduino.h>
#include <WiFi.h>
#include <lwip/sockets.h>
#include <lwip/netdb.h>
#include <vector>
#include "app_state.h"

// Lightweight POSIX UDP mDNS / DNS-SD probe for Thread Border Routers & Matter nodes on Wi-Fi LAN
// Queries: _meshcop._udp.local (Thread Border Router), _matter._tcp.local, _matterc._udp.local
class MatterMdnsProbe {
public:
    static std::vector<MatterMdnsDevice> discover(uint32_t listenMs = 450) {
        std::vector<MatterMdnsDevice> results;
        if (WiFi.status() != WL_CONNECTED) return results;

        int sock = lwip_socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP);
        if (sock < 0) return results;

        int reuse = 1;
        lwip_setsockopt(sock, SOL_SOCKET, SO_REUSEADDR, &reuse, sizeof(reuse));

        struct timeval tv;
        tv.tv_sec = 0;
        tv.tv_usec = 80000; // 80ms recv poll slices
        lwip_setsockopt(sock, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));

        struct sockaddr_in bindAddr = {};
        bindAddr.sin_family = AF_INET;
        bindAddr.sin_port = htons(0); // Ephemeral port receives unicast-bit mDNS replies safely
        bindAddr.sin_addr.s_addr = htonl(INADDR_ANY);
        if (lwip_bind(sock, (struct sockaddr *)&bindAddr, sizeof(bindAddr)) < 0) {
            lwip_close(sock);
            return results;
        }

        // Also join multicast group 224.0.0.251 in case responders multicast replies
        struct ip_mreq mreq = {};
        mreq.imr_multiaddr.s_addr = inet_addr("224.0.0.251");
        mreq.imr_interface.s_addr = htonl(INADDR_ANY);
        lwip_setsockopt(sock, IPPROTO_IP, IP_ADD_MEMBERSHIP, &mreq, sizeof(mreq));

        struct sockaddr_in mdnsDest = {};
        mdnsDest.sin_family = AF_INET;
        mdnsDest.sin_port = htons(5353);
        mdnsDest.sin_addr.s_addr = inet_addr("224.0.0.251");

        const char *services[] = { "_meshcop._udp.local", "_matter._tcp.local", "_matterc._udp.local" };
        for (int s = 0; s < 3; s++) {
            uint8_t q[96];
            size_t qLen = buildPtrQuery(services[s], q, sizeof(q));
            if (qLen > 0) {
                lwip_sendto(sock, q, qLen, 0, (struct sockaddr *)&mdnsDest, sizeof(mdnsDest));
            }
        }

        uint8_t rxBuf[1024];
        uint32_t start = millis();
        while (millis() - start < listenMs) {
            struct sockaddr_in fromAddr = {};
            socklen_t fromLen = sizeof(fromAddr);
            int n = lwip_recvfrom(sock, rxBuf, sizeof(rxBuf), 0, (struct sockaddr *)&fromAddr, &fromLen);
            if (n > 12) {
                char ipBuf[20];
                inet_ntoa_r(fromAddr.sin_addr, ipBuf, sizeof(ipBuf));
                parseMdnsResponse(rxBuf, (size_t)n, String(ipBuf), results);
            }
        }

        lwip_close(sock);
        if (!results.empty()) {
            Serial.printf("[Matter-mDNS] Discovered %u Thread/Matter services on Wi-Fi LAN.\n", (unsigned)results.size());
        }
        return results;
    }

private:
    static size_t encodeDnsName(const char *dotName, uint8_t *out, size_t maxOut) {
        size_t pos = 0;
        const char *p = dotName;
        while (*p) {
            const char *dot = strchr(p, '.');
            size_t labelLen = dot ? (size_t)(dot - p) : strlen(p);
            if (labelLen == 0 || labelLen > 63 || pos + 1 + labelLen >= maxOut) return 0;
            out[pos++] = (uint8_t)labelLen;
            memcpy(out + pos, p, labelLen);
            pos += labelLen;
            if (!dot) break;
            p = dot + 1;
        }
        if (pos >= maxOut) return 0;
        out[pos++] = 0;
        return pos;
    }

    static size_t buildPtrQuery(const char *serviceName, uint8_t *buf, size_t maxLen) {
        if (maxLen < 64) return 0;
        memset(buf, 0, 12);
        buf[5] = 1; // QDCOUNT = 1
        size_t pos = 12;
        size_t nLen = encodeDnsName(serviceName, buf + pos, maxLen - pos - 4);
        if (nLen == 0) return 0;
        pos += nLen;
        buf[pos++] = 0x00; buf[pos++] = 0x0C; // QTYPE = PTR (12)
        buf[pos++] = 0x80; buf[pos++] = 0x01; // QCLASS = IN (1) + QU unicast-response bit (0x8000)
        return pos;
    }

    static bool readDnsName(const uint8_t *pkt, size_t pktLen, size_t &offset, String &out) {
        out = "";
        size_t cur = offset;
        bool jumped = false;
        size_t endOffset = 0;
        int hops = 0;

        while (cur < pktLen && hops < 10) {
            uint8_t len = pkt[cur];
            if (len == 0) {
                cur++;
                if (!jumped) endOffset = cur;
                offset = endOffset;
                return true;
            }
            if ((len & 0xC0) == 0xC0) {
                if (cur + 1 >= pktLen) return false;
                uint16_t ptr = ((len & 0x3F) << 8) | pkt[cur + 1];
                if (!jumped) endOffset = cur + 2;
                cur = ptr;
                jumped = true;
                hops++;
                continue;
            }
            if (len > 63 || cur + 1 + len > pktLen) return false;
            if (out.length() > 0) out += ".";
            for (uint8_t i = 0; i < len; i++) {
                char c = (char)pkt[cur + 1 + i];
                if (c >= 0x20 && c < 0x7F) out += c;
            }
            cur += 1 + len;
        }
        return false;
    }

    static bool classifyService(const char *rrName, const char *&svcTag, const char *&protoLabel) {
        if (strcasestr(rrName, "_meshcop._udp")) {
            svcTag = "_meshcop._udp";
            protoLabel = "Thread Border Router";
            return true;
        }
        if (strcasestr(rrName, "_matter._tcp")) {
            svcTag = "_matter._tcp";
            protoLabel = "Matter Node";
            return true;
        }
        if (strcasestr(rrName, "_matterc._udp")) {
            svcTag = "_matterc._udp";
            protoLabel = "Matter Commissioning";
            return true;
        }
        return false;
    }

    static String extractInstance(const String &fullName, const char *svcTag) {
        char pat[24];
        snprintf(pat, sizeof(pat), ".%s", svcTag);
        int dotIdx = fullName.indexOf(pat);
        return (dotIdx > 0) ? fullName.substring(0, dotIdx) : fullName;
    }

    static void parseMdnsResponse(const uint8_t *pkt, size_t len, const String &srcIp, std::vector<MatterMdnsDevice> &out) {
        if (len < 12) return;
        if ((pkt[2] & 0x80) == 0) return; // Must be DNS response

        uint16_t qdCount = (pkt[4] << 8) | pkt[5];
        uint32_t totalRR = (uint32_t)((pkt[6] << 8) | pkt[7]) + ((pkt[8] << 8) | pkt[9]) + ((pkt[10] << 8) | pkt[11]);
        if (totalRR > 64) totalRR = 64;

        size_t pos = 12;
        for (uint16_t q = 0; q < qdCount && pos < len; q++) {
            String qname;
            if (!readDnsName(pkt, len, pos, qname) || pos + 4 > len) return;
            pos += 4;
        }

        for (uint32_t r = 0; r < totalRR && pos < len; r++) {
            String rrName;
            if (!readDnsName(pkt, len, pos, rrName) || pos + 10 > len) return;

            uint16_t rrType = (pkt[pos] << 8) | pkt[pos + 1];
            uint16_t rdLen  = (pkt[pos + 8] << 8) | pkt[pos + 9];
            pos += 10;
            if (pos + rdLen > len) return;
            size_t rdataStart = pos;
            size_t rdataEnd = pos + rdLen;

            const char *svcTag = nullptr;
            const char *protoLabel = nullptr;
            if ((rrType == 12 || rrType == 16) && classifyService(rrName.c_str(), svcTag, protoLabel)) {
                if (rrType == 12) { // PTR
                    String target;
                    size_t ptrPos = rdataStart;
                    if (readDnsName(pkt, len, ptrPos, target)) {
                        upsertDevice(out, svcTag, protoLabel, extractInstance(target, svcTag), srcIp, "", "");
                    }
                } else { // TXT
                    String netName;
                    String vendor;
                    size_t tPos = rdataStart;
                    while (tPos < rdataEnd) {
                        uint8_t kvLen = pkt[tPos++];
                        if (tPos + kvLen > rdataEnd) break;
                        const char *kvPtr = (const char *)(pkt + tPos);
                        if (kvLen > 3 && strncmp(kvPtr, "nn=", 3) == 0) {
                            char tmp[65];
                            size_t cLen = (kvLen - 3 < 64) ? (kvLen - 3) : 64;
                            memcpy(tmp, kvPtr + 3, cLen);
                            tmp[cLen] = '\0';
                            netName = tmp;
                        } else if (kvLen > 3 && strncmp(kvPtr, "vn=", 3) == 0) {
                            char tmp[65];
                            size_t cLen = (kvLen - 3 < 64) ? (kvLen - 3) : 64;
                            memcpy(tmp, kvPtr + 3, cLen);
                            tmp[cLen] = '\0';
                            vendor = tmp;
                        }
                        tPos += kvLen;
                    }
                    upsertDevice(out, svcTag, protoLabel, extractInstance(rrName, svcTag), srcIp, netName, vendor);
                }
            }
            pos = rdataEnd;
        }
    }

    static void upsertDevice(std::vector<MatterMdnsDevice> &out, const String &svc, const String &proto,
                             const String &name, const String &host, const String &netName, const String &vendor) {
        for (auto &d : out) {
            if (d.service == svc && (d.name == name || (d.host == host && name.length() == 0))) {
                if (d.network_name.isEmpty() && !netName.isEmpty()) d.network_name = netName;
                if (d.vendor.isEmpty() && !vendor.isEmpty()) d.vendor = vendor;
                return;
            }
        }
        if (out.size() < 20) {
            MatterMdnsDevice d;
            d.service = svc;
            d.proto = proto;
            d.name = name;
            d.host = host;
            d.network_name = netName;
            d.vendor = vendor;
            out.push_back(d);
        }
    }
};
