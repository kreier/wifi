import { Env } from "./types";
import { handleRegister } from "./register";
import { handleTelemetry } from "./telemetry";
import {
  handleApiStations,
  handleApiFleetOverview,
  handleApiStationDetail,
  handleApiStationHistory,
  handleApiExport
} from "./api";
import { handleOta, handleSetStationTargetVersion, handleFirmwareDownload } from "./ota";
import { handleScheduledMaintenance } from "./cron";
import { renderDashboardHtml } from "./frontend";
import { handleAdminApi } from "./admin";
import { handleStationConfig } from "./station_config";
import { handleSensorsApi } from "./sensors";

interface ManifestBuildSpec {
  chipFamily: string;
  bl: string;
  blOffset: number;
  pt: string;
  fw: string;
}

const BUILD_SPECS: Record<string, ManifestBuildSpec> = {
  esp32: { chipFamily: "ESP32", bl: "bootloader.bin", blOffset: 4096, pt: "partitions.bin", fw: "firmware.bin" },
  c3:    { chipFamily: "ESP32-C3", bl: "bootloader-c3.bin", blOffset: 0, pt: "partitions-c3.bin", fw: "firmware-c3.bin" },
  s3:    { chipFamily: "ESP32-S3", bl: "bootloader-s3.bin", blOffset: 0, pt: "partitions-s3.bin", fw: "firmware-s3.bin" },
  c5:    { chipFamily: "ESP32-C5", bl: "bootloader-c5.bin", blOffset: 8192, pt: "partitions-c5.bin", fw: "firmware-c5.bin" },
  c6:    { chipFamily: "ESP32-C6", bl: "bootloader-c6.bin", blOffset: 0, pt: "partitions-c6.bin", fw: "firmware-c6.bin" }
};

const MANIFEST_ROUTES: Record<string, { name: string; targets: string[]; skipErase: boolean }> = {
  "manifest.json":                   { name: "Wi-Fi Monitor", targets: ["esp32", "c3", "s3", "c5", "c6"], skipErase: false },
  "manifest-update.json":            { name: "Wi-Fi Monitor (Update)", targets: ["esp32", "c3", "s3", "c5", "c6"], skipErase: true },
  "manifest-esp32.json":             { name: "Wi-Fi Monitor - ESP32", targets: ["esp32"], skipErase: false },
  "manifest-esp32-update.json":      { name: "Wi-Fi Monitor - ESP32 (Update)", targets: ["esp32"], skipErase: true },
  "manifest-c3.json":                { name: "Wi-Fi Monitor - ESP32-C3", targets: ["c3"], skipErase: false },
  "manifest-c3-update.json":         { name: "Wi-Fi Monitor - ESP32-C3 (Update)", targets: ["c3"], skipErase: true },
  "manifest-esp32c3.json":           { name: "Wi-Fi Monitor - ESP32-C3", targets: ["c3"], skipErase: false },
  "manifest-esp32c3-update.json":    { name: "Wi-Fi Monitor - ESP32-C3 (Update)", targets: ["c3"], skipErase: true },
  "manifest-s3.json":                { name: "Wi-Fi Monitor - ESP32-S3", targets: ["s3"], skipErase: false },
  "manifest-s3-update.json":         { name: "Wi-Fi Monitor - ESP32-S3 (Update)", targets: ["s3"], skipErase: true },
  "manifest-c5.json":                { name: "Wi-Fi Monitor - ESP32-C5 (Wi-Fi 6 / 5 GHz)", targets: ["c5"], skipErase: false },
  "manifest-c5-update.json":         { name: "Wi-Fi Monitor - ESP32-C5 (Update)", targets: ["c5"], skipErase: true },
  "manifest-c6.json":                { name: "Wi-Fi Monitor - ESP32-C6 (Wi-Fi 6 / BLE 5 / 802.15.4)", targets: ["c6"], skipErase: false },
  "manifest-c6-update.json":         { name: "Wi-Fi Monitor - ESP32-C6 (Update)", targets: ["c6"], skipErase: true },
  "manifest-esp32c6.json":           { name: "Wi-Fi Monitor - ESP32-C6 (Wi-Fi 6 / BLE 5 / 802.15.4)", targets: ["c6"], skipErase: false },
  "manifest-esp32c6-update.json":    { name: "Wi-Fi Monitor - ESP32-C6 (Update)", targets: ["c6"], skipErase: true }
};

function buildManifestJson(fwVer: string, routeSpec: { name: string; targets: string[]; skipErase: boolean }): string {
  const fwPath = (name: string) => `firmware/${name}?v=${encodeURIComponent(fwVer)}`;
  const manifest: Record<string, unknown> = {
    name: routeSpec.name,
    version: fwVer,
    funding_url: "https://github.com/kreier/wifi",
    ...(routeSpec.skipErase ? { new_install_skip_erase: true } : { new_install_prompt_erase: true }),
    builds: routeSpec.targets.map(t => {
      const s = BUILD_SPECS[t];
      return {
        chipFamily: s.chipFamily,
        parts: [
          { path: fwPath(s.bl), offset: s.blOffset },
          { path: fwPath(s.pt), offset: 32768 },
          { path: fwPath("boot_app0.bin"), offset: 57344 },
          { path: fwPath(s.fw), offset: 65536 }
        ]
      };
    })
  };
  return JSON.stringify(manifest, null, 2);
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    // Handle CORS preflight (includes X-Admin-Token header)
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Admin-Token",
          "Access-Control-Max-Age": "86400"
        }
      });
    }

    try {
      // 1. Zero-Trust Station Registration
      if (path === "/register") {
        return await handleRegister(request, env);
      }

      // 2. Telemetry Ingestion (non-blocking alert evaluation via ctx)
      if (path === "/data") {
        return await handleTelemetry(request, env, ctx);
      }

      // 3. OTA Firmware Updates and Downloads
      if (path === "/api/ota" || path.startsWith("/api/ota/")) {
        return await handleOta(request, env);
      }

      // 4. Web Flasher Manifests (data-driven)
      const manifestKey = path.startsWith("/firmware/")
        ? path.substring("/firmware/".length)
        : path.replace(/^\/+/, "");
      const routeSpec = MANIFEST_ROUTES[manifestKey];
      if (routeSpec) {
        const fwVer = env.STABLE_VERSION || "1.4.0";
        return new Response(buildManifestJson(fwVer, routeSpec), {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "public, max-age=60"
          }
        });
      }

      if (path.startsWith("/firmware/")) {
        const filename = decodeURIComponent(path.substring("/firmware/".length));
        return await handleFirmwareDownload(filename, request, env);
      }

      // Protected per-station OTA target override
      if (path.startsWith("/api/station/") && path.endsWith("/target-version")) {
        const parts = path.split("/");
        const stationId = decodeURIComponent(parts[3] || "");
        return await handleSetStationTargetVersion(stationId, request, env);
      }

      // 5. Public Read-only APIs & Device Config Sync
      if (path === "/api/station/config") {
        return await handleStationConfig(request, env);
      }

      if (path === "/api/stations" && request.method === "GET") {
        return await handleApiStations(request, env);
      }

      if (path === "/api/fleet" && request.method === "GET") {
        return await handleApiFleetOverview(request, env);
      }

      if (path.startsWith("/api/station/") && path.endsWith("/history") && request.method === "GET") {
        const parts = path.split("/");
        const stationId = decodeURIComponent(parts[3] || "");
        return await handleApiStationHistory(stationId, request, env);
      }

      if (path.startsWith("/api/station/") && request.method === "GET") {
        const stationId = decodeURIComponent(path.substring("/api/station/".length));
        return await handleApiStationDetail(stationId, request, env);
      }

      if (path === "/api/export" && request.method === "GET") {
        return await handleApiExport(request, env);
      }

      // 5b. Public Opt-in Environmental Sensor API (10-min temperature & humidity + OpenAPI 3.1)
      if (path === "/api/sensors" || path.startsWith("/api/sensors/")) {
        const subPath = path === "/api/sensors" ? "" : path.substring("/api/sensors/".length);
        return await handleSensorsApi(subPath, request, env);
      }

      // 6. Admin & Fleet Management APIs
      if (path.startsWith("/api/admin/")) {
        const subPath = path.substring("/api/admin/".length);
        return await handleAdminApi(subPath, request, env);
      }

      // 7. Web Dashboard Frontend (Root or direct station route e.g. /9E1-9)
      if ((request.method === "GET" || request.method === "HEAD") && !path.startsWith("/api/")) {
        return new Response(request.method === "HEAD" ? null : renderDashboardHtml(), {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "public, max-age=60"
          }
        });
      }

      // 404 Fallback
      return new Response(JSON.stringify({ error: "Not Found", path }), {
        status: 404,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      });
    } catch (err: unknown) {
      console.error("[Worker Error]", err);
      const errMsg = err instanceof Error ? err.message : String(err);
      return new Response(JSON.stringify({ error: "Internal Server Error", message: errMsg }), {
        status: 500,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
      });
    }
  },

  async scheduled(event: ScheduledEvent, env: Env, _ctx: ExecutionContext): Promise<void> {
    await handleScheduledMaintenance(event, env);
  }
};
