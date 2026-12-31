import { Env, SensorApiDirectoryRow, SensorApiReading } from "./types";
import { Database } from "./db";

export const SENSOR_BUCKET_SECONDS = 600; // 10-minute resolution
const DEFAULT_HOURS = 24;
const MAX_HOURS = 24 * 30; // 30-day raw retention window

export const SENSOR_UNITS = {
  temp_c: "°C",
  humidity: "%RH"
} as const;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

function jsonResponse(data: unknown, status = 200, maxAge = 60): Response {
  const cacheControl = status === 200 && maxAge > 0
    ? `public, max-age=${maxAge}`
    : "no-store";
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": cacheControl,
      ...CORS_HEADERS
    }
  });
}

export function normalizeMac(value: string): string {
  return value.trim().toUpperCase().replace(/[^0-9A-F]/g, "");
}

export function slugifySensorName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function getEffectiveName(row: SensorApiDirectoryRow): string {
  if (row.custom_name && row.custom_name.trim()) return row.custom_name.trim();
  if (row.advertised_name && row.advertised_name.trim()) return row.advertised_name.trim();
  return row.mac;
}

export function filterPublicSensors(rows: SensorApiDirectoryRow[]): SensorApiDirectoryRow[] {
  return rows.filter(r => Boolean(r.api_enabled));
}

function formatSensorSummary(row: SensorApiDirectoryRow, origin: string) {
  const effectiveName = getEffectiveName(row);
  const customName = row.custom_name && row.custom_name.trim() ? row.custom_name.trim() : null;
  const advertisedName = row.advertised_name && row.advertised_name.trim() ? row.advertised_name.trim() : null;
  const slug = slugifySensorName(effectiveName) || normalizeMac(row.mac).toLowerCase();
  const baseUrl = `${origin}/api/sensors/${encodeURIComponent(row.station_id)}/${encodeURIComponent(slug)}`;

  return {
    mac: row.mac,
    name: effectiveName,
    custom_name: customName,
    advertised_name: advertisedName,
    slug,
    url: `${baseUrl}?hours=24`,
    latest_url: `${baseUrl}/latest`,
    latest: {
      timestamp: row.timestamp,
      iso: new Date(row.timestamp * 1000).toISOString(),
      temp_c: typeof row.temp_c === "number" && Number.isFinite(row.temp_c) ? row.temp_c : null,
      humidity: typeof row.humidity === "number" && Number.isFinite(row.humidity) ? row.humidity : null
    }
  };
}

export type SensorMatchResult =
  | { status: "matched"; sensor: SensorApiDirectoryRow }
  | { status: "ambiguous"; matches: SensorApiDirectoryRow[] }
  | { status: "not_found" };

export function resolveSensorMatch(
  sensors: SensorApiDirectoryRow[],
  rawQuery: string
): SensorMatchResult {
  const query = rawQuery.trim();
  if (!query || sensors.length === 0) return { status: "not_found" };

  // 1. Exact MAC match (normalized: ignores :, -, case)
  const queryMac = normalizeMac(query);
  if (queryMac.length === 12) {
    const macMatches = sensors.filter(s => normalizeMac(s.mac) === queryMac);
    if (macMatches.length === 1) return { status: "matched", sensor: macMatches[0] };
    if (macMatches.length > 1) return { status: "ambiguous", matches: macMatches };
  }

  const lower = query.toLowerCase();
  const slug = slugifySensorName(query);

  const pick = (matches: SensorApiDirectoryRow[]): SensorMatchResult | null => {
    if (matches.length === 1) return { status: "matched", sensor: matches[0] };
    if (matches.length > 1) return { status: "ambiguous", matches };
    return null;
  };

  // 2. Exact case-insensitive custom_name
  const exactCustom = pick(
    sensors.filter(s => s.custom_name && s.custom_name.trim().toLowerCase() === lower)
  );
  if (exactCustom) return exactCustom;

  // 3. Slugified custom_name
  if (slug) {
    const slugCustom = pick(
      sensors.filter(s => s.custom_name && slugifySensorName(s.custom_name) === slug)
    );
    if (slugCustom) return slugCustom;
  }

  // 4. Exact case-insensitive advertised_name
  const exactAdv = pick(
    sensors.filter(s => s.advertised_name && s.advertised_name.trim().toLowerCase() === lower)
  );
  if (exactAdv) return exactAdv;

  // 5. Slugified advertised_name
  if (slug) {
    const slugAdv = pick(
      sensors.filter(s => s.advertised_name && slugifySensorName(s.advertised_name) === slug)
    );
    if (slugAdv) return slugAdv;
  }

  return { status: "not_found" };
}

export function bucketReadings10Min(
  rows: Array<{ timestamp: number; temp_c: number | null; humidity: number | null }>
): SensorApiReading[] {
  const buckets = new Map<number, { tempSum: number; tempCount: number; humSum: number; humCount: number }>();

  for (const r of rows) {
    if (typeof r.timestamp !== "number" || !Number.isFinite(r.timestamp)) continue;
    const hasTemp = typeof r.temp_c === "number" && Number.isFinite(r.temp_c);
    const hasHum = typeof r.humidity === "number" && Number.isFinite(r.humidity);
    if (!hasTemp && !hasHum) continue;

    const bucketTs = Math.floor(r.timestamp / SENSOR_BUCKET_SECONDS) * SENSOR_BUCKET_SECONDS;
    let b = buckets.get(bucketTs);
    if (!b) {
      b = { tempSum: 0, tempCount: 0, humSum: 0, humCount: 0 };
      buckets.set(bucketTs, b);
    }
    if (hasTemp) {
      b.tempSum += r.temp_c as number;
      b.tempCount += 1;
    }
    if (hasHum) {
      b.humSum += r.humidity as number;
      b.humCount += 1;
    }
  }

  return Array.from(buckets.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([ts, b]) => ({
      timestamp: ts,
      iso: new Date(ts * 1000).toISOString(),
      temp_c: b.tempCount > 0 ? Math.round((b.tempSum / b.tempCount) * 100) / 100 : null,
      humidity: b.humCount > 0 ? Math.round((b.humSum / b.humCount) * 10) / 10 : null
    }));
}

export function buildOpenApiSpec(origin: string) {
  return {
    openapi: "3.1.0",
    info: {
      title: "kreier/wifi Environmental Sensor API",
      version: "1.4.0",
      description:
        "Public read-only temperature (°C) and relative humidity (%RH) API for explicitly published BLE environmental sensors, resampled into 10-minute (600 s) intervals. Enable individual sensors from the dashboard UI."
    },
    servers: [{ url: origin }],
    paths: {
      "/api/sensors/openapi.json": {
        get: {
          operationId: "getSensorsOpenApi",
          summary: "Get OpenAPI 3.1.0 specification",
          responses: {
            "200": {
              description: "OpenAPI 3.1.0 JSON document",
              content: { "application/json": { schema: { type: "object" } } }
            }
          }
        }
      },
      "/api/sensors": {
        get: {
          operationId: "listPublishedSensors",
          summary: "List all stations with published environmental sensors",
          responses: {
            "200": {
              description: "Stations and their API-enabled sensors",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["resolution_seconds", "units", "openapi_url", "station_count", "stations"],
                    properties: {
                      resolution_seconds: { type: "integer", const: 600 },
                      units: { $ref: "#/components/schemas/Units" },
                      openapi_url: { type: "string", format: "uri" },
                      station_count: { type: "integer" },
                      stations: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            station_id: { type: "string" },
                            sensor_count: { type: "integer" },
                            sensors: { type: "array", items: { $ref: "#/components/schemas/SensorSummary" } }
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      },
      "/api/sensors/{station_id}": {
        get: {
          operationId: "listStationPublishedSensors",
          summary: "List published environmental sensors for a station",
          parameters: [
            { name: "station_id", in: "path", required: true, schema: { type: "string" } }
          ],
          responses: {
            "200": {
              description: "Published sensors on the station",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      station_id: { type: "string" },
                      resolution_seconds: { type: "integer", const: 600 },
                      units: { $ref: "#/components/schemas/Units" },
                      openapi_url: { type: "string", format: "uri" },
                      sensor_count: { type: "integer" },
                      sensors: { type: "array", items: { $ref: "#/components/schemas/SensorSummary" } }
                    }
                  }
                }
              }
            },
            "404": { description: "Station not found" }
          }
        }
      },
      "/api/sensors/{station_id}/{sensor}": {
        get: {
          operationId: "getSensorReadings",
          summary: "Get 10-minute averaged temperature and humidity readings",
          parameters: [
            { name: "station_id", in: "path", required: true, schema: { type: "string" } },
            {
              name: "sensor",
              in: "path",
              required: true,
              description: "Sensor slug, custom name, advertised name, or MAC address",
              schema: { type: "string" }
            },
            {
              name: "hours",
              in: "query",
              description: "Lookback window in hours (default 24, max 720)",
              schema: { type: "integer", minimum: 1, maximum: 720, default: 24 }
            },
            {
              name: "days",
              in: "query",
              description: "Lookback window in days (1–30, overrides hours)",
              schema: { type: "integer", minimum: 1, maximum: 30 }
            },
            {
              name: "from",
              in: "query",
              description: "Start time as Unix epoch seconds or ISO 8601 timestamp",
              schema: { type: "string" }
            },
            {
              name: "to",
              in: "query",
              description: "End time as Unix epoch seconds or ISO 8601 timestamp",
              schema: { type: "string" }
            }
          ],
          responses: {
            "200": {
              description: "10-minute bucketed temperature and humidity time series",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["station_id", "sensor", "resolution_seconds", "units", "from", "to", "count", "readings"],
                    properties: {
                      station_id: { type: "string" },
                      sensor: { $ref: "#/components/schemas/SensorMeta" },
                      resolution_seconds: { type: "integer", const: 600 },
                      units: { $ref: "#/components/schemas/Units" },
                      from: { type: "integer" },
                      to: { type: "integer" },
                      count: { type: "integer" },
                      readings: { type: "array", items: { $ref: "#/components/schemas/Reading" } }
                    }
                  }
                }
              }
            },
            "400": { description: "Invalid query parameter" },
            "404": { description: "Station or published sensor not found" },
            "409": { description: "Ambiguous sensor name; use MAC or a unique custom name" }
          }
        }
      },
      "/api/sensors/{station_id}/{sensor}/latest": {
        get: {
          operationId: "getSensorLatest",
          summary: "Get latest temperature and humidity reading for a published sensor",
          parameters: [
            { name: "station_id", in: "path", required: true, schema: { type: "string" } },
            { name: "sensor", in: "path", required: true, schema: { type: "string" } }
          ],
          responses: {
            "200": {
              description: "Latest reading",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      station_id: { type: "string" },
                      sensor: { $ref: "#/components/schemas/SensorMeta" },
                      units: { $ref: "#/components/schemas/Units" },
                      timestamp: { type: "integer" },
                      iso: { type: "string", format: "date-time" },
                      temp_c: { type: ["number", "null"] },
                      humidity: { type: ["number", "null"] }
                    }
                  }
                }
              }
            },
            "404": { description: "Station or published sensor not found" },
            "409": { description: "Ambiguous sensor name" }
          }
        }
      }
    },
    components: {
      schemas: {
        Units: {
          type: "object",
          properties: {
            temp_c: { type: "string", const: "°C" },
            humidity: { type: "string", const: "%RH" }
          }
        },
        SensorMeta: {
          type: "object",
          properties: {
            mac: { type: "string" },
            name: { type: "string" },
            custom_name: { type: ["string", "null"] },
            advertised_name: { type: ["string", "null"] },
            slug: { type: "string" }
          }
        },
        Reading: {
          type: "object",
          required: ["timestamp", "iso", "temp_c", "humidity"],
          properties: {
            timestamp: { type: "integer", description: "Start of 10-minute UTC bucket (Unix seconds)" },
            iso: { type: "string", format: "date-time", description: "RFC 3339 UTC timestamp" },
            temp_c: { type: ["number", "null"], description: "Mean temperature in °C" },
            humidity: { type: ["number", "null"], description: "Mean relative humidity in %RH" }
          }
        },
        SensorSummary: {
          allOf: [
            { $ref: "#/components/schemas/SensorMeta" },
            {
              type: "object",
              properties: {
                url: { type: "string", format: "uri" },
                latest_url: { type: "string", format: "uri" },
                latest: { $ref: "#/components/schemas/Reading" }
              }
            }
          ]
        }
      }
    }
  };
}

function parseTimestampParam(raw: string | null): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) return parseInt(trimmed, 10);
  const ms = Date.parse(trimmed);
  return Number.isNaN(ms) ? null : Math.floor(ms / 1000);
}

export async function handleSensorsApi(subPath: string, request: Request, env: Env): Promise<Response> {
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ error: "Method Not Allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json; charset=utf-8", Allow: "GET, OPTIONS", ...CORS_HEADERS }
    });
  }

  const reqUrl = new URL(request.url);
  const origin = reqUrl.origin;
  const openapiUrl = `${origin}/api/sensors/openapi.json`;
  const cleanSubPath = subPath.replace(/^\/+|\/+$/g, "");

  // 0. GET /api/sensors/openapi.json — OpenAPI 3.1.0 machine-readable specification
  if (cleanSubPath === "openapi.json") {
    return jsonResponse(buildOpenApiSpec(origin), 200, 300);
  }

  const db = new Database(env);

  // 1. GET /api/sensors — list all stations and their published (api_enabled=1) environmental sensors
  if (!cleanSubPath) {
    const rows = filterPublicSensors(await db.getAllBleSensorsWithNames(true));
    const byStation = new Map<string, ReturnType<typeof formatSensorSummary>[]>();
    for (const r of rows) {
      const list = byStation.get(r.station_id) || [];
      list.push(formatSensorSummary(r, origin));
      byStation.set(r.station_id, list);
    }
    const stations = Array.from(byStation.entries()).map(([station_id, sensors]) => ({
      station_id,
      sensor_count: sensors.length,
      sensors
    }));
    return jsonResponse({
      resolution_seconds: SENSOR_BUCKET_SECONDS,
      units: SENSOR_UNITS,
      openapi_url: openapiUrl,
      station_count: stations.length,
      stations
    });
  }

  const parts = cleanSubPath.split("/").map(p => {
    try {
      return decodeURIComponent(p);
    } catch {
      return "";
    }
  });
  const stationId = (parts[0] || "").trim();
  if (!stationId || parts.length > 3 || (parts.length === 3 && parts[2].toLowerCase() !== "latest")) {
    return jsonResponse({ error: "Not Found" }, 404, 0);
  }

  const station = await db.getStationById(stationId);
  if (!station || station.is_hidden) {
    return jsonResponse({ error: `Station '${stationId}' not found` }, 404, 0);
  }

  const sensors = filterPublicSensors(await db.getStationBleSensorsWithNames(stationId, true));

  // 2. GET /api/sensors/:station_id — list published sensors for one station
  if (parts.length === 1) {
    const formatted = sensors.map(s => formatSensorSummary(s, origin));
    return jsonResponse({
      station_id: stationId,
      resolution_seconds: SENSOR_BUCKET_SECONDS,
      units: SENSOR_UNITS,
      openapi_url: openapiUrl,
      sensor_count: formatted.length,
      sensors: formatted
    });
  }

  // 3. GET /api/sensors/:station_id/:sensor[/latest]
  const sensorQuery = (parts[1] || "").trim();
  const isLatestOnly = parts.length === 3;
  const match = resolveSensorMatch(sensors, sensorQuery);

  if (match.status === "not_found") {
    return jsonResponse({
      error: `Published sensor '${sensorQuery}' not found on station '${stationId}'`,
      available_sensors: sensors.map(s => {
        const info = formatSensorSummary(s, origin);
        return { mac: info.mac, name: info.name, slug: info.slug };
      })
    }, 404, 0);
  }

  if (match.status === "ambiguous") {
    return jsonResponse({
      error: `Sensor name '${sensorQuery}' matches multiple published sensors on station '${stationId}'; use MAC address or set unique custom names`,
      matches: match.matches.map(s => {
        const info = formatSensorSummary(s, origin);
        return { mac: info.mac, name: info.name, slug: info.slug };
      })
    }, 409, 0);
  }

  const summary = formatSensorSummary(match.sensor, origin);
  const sensorMeta = {
    mac: summary.mac,
    name: summary.name,
    custom_name: summary.custom_name,
    advertised_name: summary.advertised_name,
    slug: summary.slug
  };

  if (isLatestOnly) {
    return jsonResponse({
      station_id: stationId,
      sensor: sensorMeta,
      units: SENSOR_UNITS,
      ...summary.latest
    });
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const toParam = reqUrl.searchParams.get("to");
  const fromParam = reqUrl.searchParams.get("from");
  const parsedTo = parseTimestampParam(toParam);
  const parsedFrom = parseTimestampParam(fromParam);

  if (toParam && parsedTo === null) {
    return jsonResponse({ error: "Invalid 'to' timestamp (use Unix seconds or ISO 8601)" }, 400, 0);
  }
  if (fromParam && parsedFrom === null) {
    return jsonResponse({ error: "Invalid 'from' timestamp (use Unix seconds or ISO 8601)" }, 400, 0);
  }

  const daysRaw = reqUrl.searchParams.get("days");
  const hoursRaw = reqUrl.searchParams.get("hours");
  let windowHours = DEFAULT_HOURS;
  if (daysRaw !== null && daysRaw.trim() !== "") {
    const parsedDays = parseFloat(daysRaw);
    if (Number.isNaN(parsedDays) || parsedDays <= 0) {
      return jsonResponse({ error: "Invalid 'days' parameter" }, 400, 0);
    }
    windowHours = Math.min(MAX_HOURS, Math.max(1, Math.round(parsedDays * 24)));
  } else if (hoursRaw !== null && hoursRaw.trim() !== "") {
    const parsedHours = parseFloat(hoursRaw);
    if (Number.isNaN(parsedHours) || parsedHours <= 0) {
      return jsonResponse({ error: "Invalid 'hours' parameter" }, 400, 0);
    }
    windowHours = Math.min(MAX_HOURS, Math.max(1, Math.round(parsedHours)));
  }

  const toTs = parsedTo ?? nowSec;
  const fromTs = parsedFrom ?? (toTs - windowHours * 3600);
  if (fromTs > toTs) {
    return jsonResponse({ error: "'from' must be less than or equal to 'to'" }, 400, 0);
  }

  const rawRows = await db.getBleSensorTempHumidityRange(stationId, match.sensor.mac, fromTs, toTs);
  const readings = bucketReadings10Min(rawRows);

  return jsonResponse({
    station_id: stationId,
    sensor: sensorMeta,
    resolution_seconds: SENSOR_BUCKET_SECONDS,
    units: SENSOR_UNITS,
    from: fromTs,
    to: toTs,
    count: readings.length,
    readings
  });
}
