import test from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKER_DIR = path.resolve(__dirname, "..");
const TMP_DIR = path.join(WORKER_DIR, ".tmp_test_out");

fs.rmSync(TMP_DIR, { recursive: true, force: true });
try {
  execSync(
    `./node_modules/.bin/tsc src/ota.ts src/crypto.ts src/alerts.ts src/api.ts --outDir "${TMP_DIR}" --module commonjs --moduleResolution node --target es2020 --types @cloudflare/workers-types --skipLibCheck --esModuleInterop`,
    { cwd: WORKER_DIR, stdio: "inherit" }
  );
} catch (err) {
  fs.rmSync(TMP_DIR, { recursive: true, force: true });
  throw err;
}

const { compareSemVer, isSafeOtaUrl, isSafeFirmwareFilename } = await import(path.join(TMP_DIR, "ota.js"));
const { timingSafeEqual } = await import(path.join(TMP_DIR, "crypto.js"));
const { isValidWebhookUrl, maskWebhookUrl } = await import(path.join(TMP_DIR, "alerts.js"));
const { escapeCsvCell } = await import(path.join(TMP_DIR, "api.js"));

test("compareSemVer handles releases and numeric pre-releases", () => {
  assert.equal(compareSemVer("1.4.0", "1.4.0"), 0);
  assert.ok(compareSemVer("1.4.0", "1.3.3") > 0);
  assert.ok(compareSemVer("1.3.3", "1.4.0") < 0);
  assert.ok(compareSemVer("1.4.0-canary.1", "1.4.0-canary.2") < 0);
  assert.ok(compareSemVer("1.4.0-canary.2", "1.4.0-canary.10") < 0);
  assert.ok(compareSemVer("1.4.0-canary.10", "1.4.0") < 0);
  assert.equal(compareSemVer("v1.4.0", "1.4.0"), 0);
});

test("OTA URL and firmware filename validation blocks unsafe inputs", () => {
  assert.equal(isSafeOtaUrl("https://wifi.kreier.workers.dev/api/ota/download/firmware-esp32-v1.4.0.bin"), true);
  assert.equal(isSafeOtaUrl("http://evil.example/fw.bin"), false);
  assert.equal(isSafeOtaUrl("javascript:alert(1)"), false);
  assert.equal(isSafeFirmwareFilename("firmware-esp32c5-v1.4.0.bin"), true);
  assert.equal(isSafeFirmwareFilename("../secret.bin"), false);
  assert.equal(isSafeFirmwareFilename("a/b/fw.bin"), false);
  assert.equal(isSafeFirmwareFilename("notes.txt"), false);
});

test("timingSafeEqual handles equal, unequal, and differing lengths", () => {
  assert.equal(timingSafeEqual("secret123", "secret123"), true);
  assert.equal(timingSafeEqual("secret123", "secret124"), false);
  assert.equal(timingSafeEqual("short", "longer-string"), false);
  assert.equal(timingSafeEqual("", ""), true);
});

test("webhook URL validation and masking", () => {
  assert.equal(isValidWebhookUrl("https://discord.com/api/webhooks/12345/abcdef123456"), true);
  assert.equal(isValidWebhookUrl("http://discord.com/api/webhooks/123/abc"), false);
  const masked = maskWebhookUrl("https://discord.com/api/webhooks/12345/abcdef123456");
  assert.ok(!masked.includes("abcdef123456"));
  assert.ok(masked.startsWith("https://discord.com/"));
});

test("escapeCsvCell mitigates formula injection and escapes quotes/commas", () => {
  assert.equal(escapeCsvCell("Cafe Wi-Fi"), "Cafe Wi-Fi");
  assert.equal(escapeCsvCell('My "Net", 5G'), '"My ""Net"", 5G"');
  assert.equal(escapeCsvCell("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0");
  assert.equal(escapeCsvCell("+1+2"), "'+1+2");
  assert.equal(escapeCsvCell("@SUM(A1:A2)"), "'@SUM(A1:A2)");
  assert.equal(escapeCsvCell(null), "");
});

test.after(() => {
  fs.rmSync(TMP_DIR, { recursive: true, force: true });
});
