#pragma once

#include <Arduino.h>
#include <vector>
#include "board_pins.h"

#define MAX_MONITORED_NETWORKS 5
#define DEFAULT_WORKER_URL "https://wifi.kreier.workers.dev"

struct WifiNetworkConfig {
    char ssid[33];
    char password[65];
};

// Power operating modes (selectable in Captive Portal or remotely via Web UI)
enum PowerMode : uint8_t {
    POWER_AUTO = 0,            // Auto via battery ADC (<= 4.2V) or Power Bank Keep-Alive
    POWER_DEEP_SLEEP_30M = 1,  // Mode 0: Ultra-Low Power (Deep Sleep, 30-min cycle)
    POWER_LIGHT_SLEEP_10M = 2, // Mode 1: Balanced Battery (Light Sleep, 10-min cycle)
    POWER_ALWAYS_ON_2M = 3     // Mode 2: Always-On USB/AC (2-min subcycles, no sleep)
};

struct AppConfig {
    char station_id[64];
    char station_desc[128];
    char worker_url[128];
    char master_phrase[64]; // Cleared once device_token is acquired
    WifiNetworkConfig networks[MAX_MONITORED_NETWORKS];
    uint8_t network_count;
    bool is_configured;
    bool is_canary;           // Canary / Beta release track enrollment flag
    bool powerbank_keepalive; // Wake up 120ms every 20s during light sleep and switch to energy-preserving mode
    bool light_sleep_enabled; // Enable hardware Light Sleep between cycles when on battery (default: true)
    uint8_t power_mode;       // PowerMode enum (0=Auto, 1=DeepSleep 30m, 2=LightSleep 10m, 3=AlwaysOn 2m)
    bool backup_enabled;      // Failover to backup hotspot if primary Wi-Fi has no internet
    char backup_ssid[33];     // Optional backup SSID (must be explicitly configured)
    char backup_pass[65];     // Optional backup password
    char country_code[4];     // Regulatory 2-letter ISO country code (default: "VN")
    uint16_t dwell_ms_2g;     // Custom 2.4 GHz dwell ms (0 = auto: 2000 powered / 800 battery)
    uint16_t dwell_ms_5g;     // Custom 5 GHz dwell ms (0 = auto: max(350, dwell_2g/3))
    HardwareProfile hw;

    AppConfig() {
        memset(station_id, 0, sizeof(station_id));
        memset(station_desc, 0, sizeof(station_desc));
        strncpy(worker_url, DEFAULT_WORKER_URL, sizeof(worker_url) - 1);
        memset(master_phrase, 0, sizeof(master_phrase));
        memset(networks, 0, sizeof(networks));
        network_count = 0;
        is_configured = false;
        is_canary = false;
        powerbank_keepalive = false;
        light_sleep_enabled = true;
        power_mode = POWER_AUTO;
        backup_enabled = false;
        memset(backup_ssid, 0, sizeof(backup_ssid));
        memset(backup_pass, 0, sizeof(backup_pass));
        strncpy(country_code, "VN", sizeof(country_code) - 1);
        dwell_ms_2g = 0;
        dwell_ms_5g = 0;
    }
};

struct SurveyItem {
    String ssid;
    String bssid;
    int16_t rssi;
    uint8_t quality;
    String encryption;
    String phy_mode;
    uint8_t channel;
    String band;
};

struct NetworkMeasurement {
    String ssid;
    String bssid;
    uint8_t channel;
    int16_t rssi;          // AP signal strength in dBm captured at probe time (0 if unavailable)
    int32_t assoc_ms;
    int32_t dhcp_ms;
    int32_t google_ms;
    int32_t cloudflare_ms;
    int32_t microsoft_ms;
    int32_t facebook_ms;
    int32_t netflix_ms;
    int32_t apple_ms;
    int32_t gateway_ms;    // Local gateway RTT (TCP/ICMP)
    int32_t dns_ipv4_ms;   // DNS IPv4 (A) resolution time
    int32_t dns_ipv6_ms;   // DNS IPv6 (AAAA) resolution time (-1 on timeout/fail)
    bool captive_detected; // True if HTTP canary was intercepted or redirected
    String status; // e.g. "connected", "assoc_timeout", "dhcp_timeout"
};

struct NetworkDiagnostics {
    String ssid;
    String gateway_ip;
    String gateway_vendor; // "pfSense", "OpenWrt", "Generic Gateway", "None / Secured"
    bool web_exposed;
    String login_url;
    bool https_redirect;
    bool mtu_1500_ok;
    bool mtu_1492_ok;
    bool mtu_1420_ok;
    int32_t dns_ipv4_ms;
    int32_t dns_ipv6_ms;
    bool dns_ipv6_timeout;
    bool dns_rebind_blocked;
    bool captive_portal_detected;
    String open_ports;
    String details_json;

    NetworkDiagnostics() :
        ssid(""), gateway_ip(""), gateway_vendor("None / Secured"),
        web_exposed(false), login_url(""), https_redirect(false),
        mtu_1500_ok(true), mtu_1492_ok(true), mtu_1420_ok(true),
        dns_ipv4_ms(-1), dns_ipv6_ms(-1), dns_ipv6_timeout(false),
        dns_rebind_blocked(false), captive_portal_detected(false),
        open_ports(""), details_json("") {}
};

struct ChannelUtilizationItem {
    uint8_t channel;
    uint32_t mgmt_frames;
    uint32_t data_frames;
    uint32_t ctrl_frames;
    uint32_t rssi_hist[4]; // [0: < -80, 1: -80..-71, 2: -70..-61, 3: >= -60]
    uint16_t unique_transmitters;
    float airtime_pct;

    ChannelUtilizationItem() :
        channel(0), mgmt_frames(0), data_frames(0), ctrl_frames(0),
        unique_transmitters(0), airtime_pct(0.0f) {
        rssi_hist[0] = 0;
        rssi_hist[1] = 0;
        rssi_hist[2] = 0;
        rssi_hist[3] = 0;
    }
};

struct BleDeviceTelemetry {
    String address;
    String addr_type;
    String name;
    String vendor;
    String category;
    int16_t rssi;
    String fingerprint;
    String ble_ver;       // "BLE 4.x" or "BLE 5.x"
    String pdu;           // "Legacy", "Extended", "Periodic"
    String phy;           // "1M", "1M/2M", "Coded/Coded"
    uint16_t plen;        // Payload length in bytes
    int8_t tx_power;      // 127 = N/A
    String svc_uuid;      // Primary service UUID hex
    bool has_temp;
    float temp_c;
    bool has_hum;
    float humidity;
    bool has_batt;
    int16_t battery;      // -1 = N/A
    String sensor_text;

    BleDeviceTelemetry() :
        rssi(-100), plen(0), tx_power(127),
        has_temp(false), temp_c(0.0f),
        has_hum(false), humidity(0.0f),
        has_batt(false), battery(-1) {}
};

struct ClassicBtDeviceTelemetry {
    String address;
    String name;
    uint32_t cod;
    String dev_class;
    int16_t rssi;
};

struct BluetoothCycleTelemetry {
    uint32_t scan_duration_ms;
    String scan_mode;     // "passive" or "active"
    uint32_t ble_total_packets;
    uint16_t ble_total_macs;
    uint16_t ble_unique_devices;
    uint16_t ble_random_macs;
    uint16_t ble_public_macs;
    uint16_t ble_4_count;
    uint16_t ble_5_count;
    uint16_t ble_sensors;
    uint16_t ble_beacons;
    uint16_t ble_smartphones;
    uint16_t ble_wearables;
    uint16_t ble_audio;
    uint16_t ble_other;
    std::vector<BleDeviceTelemetry> ble_devices;
    uint16_t classic_total;
    std::vector<ClassicBtDeviceTelemetry> classic_devices;

    BluetoothCycleTelemetry() :
        scan_duration_ms(0), scan_mode("passive"), ble_total_packets(0), ble_total_macs(0),
        ble_unique_devices(0), ble_random_macs(0), ble_public_macs(0),
        ble_4_count(0), ble_5_count(0), ble_sensors(0),
        ble_beacons(0), ble_smartphones(0), ble_wearables(0),
        ble_audio(0), ble_other(0), classic_total(0) {}
};

#if defined(CONFIG_IDF_TARGET_ESP32C6) || defined(TARGET_ESP32C6) || (defined(SOC_IEEE802154_SUPPORTED) && SOC_IEEE802154_SUPPORTED)
struct I154NodeTelemetry {
    uint8_t ch;
    int8_t rssi;
    uint8_t lqi;
    uint16_t pkts;
    String proto;       // "Zigbee" or "Thread / Matter"
    String type_label;
    String pan;
    String src;
    String dst;
};

struct I154CycleTelemetry {
    uint32_t scan_duration_ms;
    uint16_t zigbee_count;
    uint16_t thread_count;
    uint32_t total_packets;
    uint16_t channels_154[16]; // Channels 11..26 packet counts
    std::vector<I154NodeTelemetry> nodes;

    I154CycleTelemetry() :
        scan_duration_ms(0), zigbee_count(0), thread_count(0), total_packets(0) {
        memset(channels_154, 0, sizeof(channels_154));
    }
};
#endif

struct MatterMdnsDevice {
    String service;      // "_meshcop._udp", "_matter._tcp", "_matterc._udp"
    String proto;        // "Thread Border Router", "Matter Node", "Matter Commissioning"
    String name;
    String host;
    String network_name; // Thread network name (nn=) from _meshcop._udp TXT if available
    String vendor;       // Vendor (vn=) from TXT if available
};

struct CycleTelemetry {
    String station_id;
    uint64_t timestamp; // UTC epoch seconds
    uint32_t scan_duration_ms;
    uint16_t battery_mv;
    String board_type;
    String reset_reason;
    uint32_t boot_count;
    uint32_t free_heap;
    uint32_t max_alloc_heap;
    uint32_t spool_pending;
    String country_code;
    std::vector<NetworkMeasurement> measurements;
    std::vector<SurveyItem> survey;
    bool has_diagnostics;
    std::vector<NetworkDiagnostics> diagnostics;
    bool has_channel_utilization;
    std::vector<ChannelUtilizationItem> channel_utilization;
    bool has_bluetooth;
    BluetoothCycleTelemetry bluetooth;
#if defined(CONFIG_IDF_TARGET_ESP32C6) || defined(TARGET_ESP32C6) || (defined(SOC_IEEE802154_SUPPORTED) && SOC_IEEE802154_SUPPORTED)
    bool has_ieee802154;
    I154CycleTelemetry ieee802154;
#endif
    std::vector<MatterMdnsDevice> matter_mdns;

    CycleTelemetry() :
        timestamp(0), scan_duration_ms(0), battery_mv(0), board_type("T18"),
        reset_reason(""), boot_count(0), free_heap(0), max_alloc_heap(0), spool_pending(0),
        country_code("VN"),
        has_diagnostics(false), has_channel_utilization(false),
        has_bluetooth(false)
#if defined(CONFIG_IDF_TARGET_ESP32C6) || defined(TARGET_ESP32C6) || (defined(SOC_IEEE802154_SUPPORTED) && SOC_IEEE802154_SUPPORTED)
        , has_ieee802154(false)
#endif
        {}
};
