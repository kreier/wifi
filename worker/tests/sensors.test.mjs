import test from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKER_DIR = path.resolve(__dirname, "..");
const TMP_DIR = path.join(WORKER_DIR, ".tmp_sensors_test_out");

fs.rmSync(TMP_DIR, { recursive: true, force: true });
try {
  execSync(
    `./node_modules/.bin/tsc src/sensors.ts --outDir "${TMP_DIR}" --module commonjs --moduleResolution node --target es2020 --types @cloudflare/workers-types --strict --skipLibCheck --esModuleInterop`,
    { cwd: WORKER_DIR, stdio: "inherit" }
  );
} catch (err) {
  fs.rmSync(TMP_DIR, { recursive: true, force: true });
  throw err;
}

const {
  filterPublicSensors,
  normalizeMac,
  slugifySensorName,
  resolveSensorMatch,
  bucketReadings10Min,
  buildOpenApiSpec,
  handleSensorsApi
} = await import(path.join(TMP_DIR, "sensors.js"));

test("filterPublicSensors exposes only explicitly API-enabled sensors", () => {
  const rows = [
    { station_id: "Home", mac: "A4:C1:38:11:22:33", timestamp: 1700000000, advertised_name: "ATC_1", custom_name: "Desk", api_enabled: 1, temp_c: 23.0, humidity: 50.0 },
    { station_id: "Home", mac: "A4:C1:38:44:55:66", timestamp: 1700000000, advertised_name: "ATC_2", custom_name: "Bedroom", api_enabled: 0, temp_c: 21.0, humidity: 55.0 }
  ];
  const pub = filterPublicSensors(rows);
  assert.equal(pub.length, 1);
  assert.equal(pub[0].mac, "A4:C1:38:11:22:33");
});

test("resolveSensorMatch supports MAC, custom name, slug, advertised name, and ambiguity", () => {
  const sensors = [
    {
      station_id: "Home",
      mac: "A4:C1:38:11:22:33",
      timestamp: 1700000000,
      advertised_name: "ATC_112233",
      custom_name: "Living Room",
      api_enabled: 1,
      temp_c: 23.4,
      humidity: 51.2
    },
    {
      station_id: "Home",
      mac: "A4:C1:38:44:55:66",
      timestamp: 1700000000,
      advertised_name: "LYWSD03MMC",
      custom_name: null,
      api_enabled: 1,
      temp_c: 24.1,
      humidity: 49.0
    },
    {
      station_id: "Home",
      mac: "A4:C1:38:77:88:99",
      timestamp: 1700000000,
      advertised_name: "LYWSD03MMC",
      custom_name: null,
      api_enabled: 1,
      temp_c: 22.8,
      humidity: 55.0
    }
  ];

  assert.equal(normalizeMac("a4-c1:38:11:22:33"), "A4C138112233");
  assert.equal(slugifySensorName("  Living Room #1  "), "living-room-1");

  const byMac = resolveSensorMatch(sensors, "a4c138112233");
  assert.equal(byMac.status, "matched");
  assert.equal(byMac.sensor.mac, "A4:C1:38:11:22:33");

  const byCustom = resolveSensorMatch(sensors, "living room");
  assert.equal(byCustom.status, "matched");
  assert.equal(byCustom.sensor.mac, "A4:C1:38:11:22:33");

  const bySlug = resolveSensorMatch(sensors, "living-room");
  assert.equal(bySlug.status, "matched");
  assert.equal(bySlug.sensor.mac, "A4:C1:38:11:22:33");

  const byAdvUnique = resolveSensorMatch(sensors, "ATC_112233");
  assert.equal(byAdvUnique.status, "matched");
  assert.equal(byAdvUnique.sensor.mac, "A4:C1:38:11:22:33");

  const byAdvDup = resolveSensorMatch(sensors, "LYWSD03MMC");
  assert.equal(byAdvDup.status, "ambiguous");
  assert.equal(byAdvDup.matches.length, 2);

  const missing = resolveSensorMatch(sensors, "nonexistent");
  assert.equal(missing.status, "not_found");
});

test("bucketReadings10Min averages temperature and humidity into 600s slots", () => {
  const rows = [
    { timestamp: 1700000405, temp_c: 22.0, humidity: 50.0 },
    { timestamp: 1700000999, temp_c: 23.0, humidity: 52.5 },
    { timestamp: 1700000700, temp_c: null, humidity: null },
    { timestamp: 1700001000, temp_c: 24.126, humidity: null }
  ];

  const out = bucketReadings10Min(rows);
  assert.equal(out.length, 2);
  assert.deepEqual(out[0], {
    timestamp: 1700000400,
    iso: new Date(1700000400 * 1000).toISOString(),
    temp_c: 22.5,
    humidity: 51.3
  });
  assert.deepEqual(out[1], {
    timestamp: 1700001000,
    iso: new Date(1700001000 * 1000).toISOString(),
    temp_c: 24.13,
    humidity: null
  });
});

test("buildOpenApiSpec and /api/sensors/openapi.json return valid OpenAPI 3.1.0 without auth", async () => {
  const spec = buildOpenApiSpec("https://wifi.kreier.workers.dev");
  assert.equal(spec.openapi, "3.1.0");
  assert.equal(spec.servers[0].url, "https://wifi.kreier.workers.dev");
  assert.ok(spec.paths["/api/sensors"]);
  assert.ok(spec.paths["/api/sensors/{station_id}/{sensor}"]);
  assert.ok(spec.paths["/api/sensors/{station_id}/{sensor}/latest"]);
  assert.equal(spec.components.schemas.Units.properties.temp_c.const, "°C");
  assert.equal(spec.components.schemas.Units.properties.humidity.const, "%RH");

  const req = new Request("https://wifi.kreier.workers.dev/api/sensors/openapi.json");
  const res = await handleSensorsApi("openapi.json", req, {});
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.openapi, "3.1.0");
  assert.equal(json.servers[0].url, "https://wifi.kreier.workers.dev");
});

test.after(() => {
  fs.rmSync(TMP_DIR, { recursive: true, force: true });
});
