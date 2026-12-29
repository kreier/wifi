import { EncryptedConfigEnvelope, StationRemoteConfigPayload } from "./types";

const KEY_DERIVATION_PREFIX = "kreier-wifi-config-v1:";
const KEK_DERIVATION_PREFIX = "kreier-wifi-kek-v1:";
const GCM_IV_BYTES = 12;
const GCM_TAG_BYTES = 16;

export function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  const maxLen = Math.max(ab.length, bb.length);
  let result = ab.length ^ bb.length;
  for (let i = 0; i < maxLen; i++) {
    result |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return result === 0;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64.trim());
  const buf = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesGcmKey(prefix: string, secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const material = enc.encode(prefix + secret);
  const digest = await crypto.subtle.digest("SHA-256", material);
  return await crypto.subtle.importKey(
    "raw",
    digest,
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function deriveConfigKey(deviceToken: string): Promise<CryptoKey> {
  return deriveAesGcmKey(KEY_DERIVATION_PREFIX, deviceToken);
}

export async function encryptStationConfig(
  payload: StationRemoteConfigPayload,
  deviceToken: string
): Promise<EncryptedConfigEnvelope> {
  const key = await deriveConfigKey(deviceToken);
  const iv = crypto.getRandomValues(new Uint8Array(GCM_IV_BYTES));
  const plaintextBytes = new TextEncoder().encode(JSON.stringify(payload));

  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, tagLength: GCM_TAG_BYTES * 8 },
    key,
    plaintextBytes
  );

  const encryptedBytes = new Uint8Array(encryptedBuffer);
  const splitIdx = encryptedBytes.length - GCM_TAG_BYTES;
  const ct = encryptedBytes.subarray(0, splitIdx);
  const tag = encryptedBytes.subarray(splitIdx);

  return {
    alg: "AES-256-GCM",
    iv: bytesToBase64(iv),
    ct: bytesToBase64(ct),
    tag: bytesToBase64(tag)
  };
}

export async function decryptStationConfig(
  envelopeOrJson: EncryptedConfigEnvelope | string | null | undefined,
  deviceToken: string
): Promise<StationRemoteConfigPayload | null> {
  if (!envelopeOrJson) return null;

  let envObj: EncryptedConfigEnvelope;
  if (typeof envelopeOrJson === "string") {
    try {
      envObj = JSON.parse(envelopeOrJson) as EncryptedConfigEnvelope;
    } catch {
      return null;
    }
  } else {
    envObj = envelopeOrJson;
  }

  if (
    !envObj ||
    envObj.alg !== "AES-256-GCM" ||
    typeof envObj.iv !== "string" ||
    typeof envObj.ct !== "string" ||
    typeof envObj.tag !== "string"
  ) {
    return null;
  }

  try {
    const iv = base64ToBytes(envObj.iv);
    const ct = base64ToBytes(envObj.ct);
    const tag = base64ToBytes(envObj.tag);

    if (iv.length !== GCM_IV_BYTES || tag.length !== GCM_TAG_BYTES) {
      return null;
    }

    const combinedBuf = new ArrayBuffer(ct.length + tag.length);
    const combined = new Uint8Array(combinedBuf);
    combined.set(ct, 0);
    combined.set(tag, ct.length);

    const key = await deriveConfigKey(deviceToken);
    const decryptedBuffer = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv, tagLength: GCM_TAG_BYTES * 8 },
      key,
      combined
    );

    const plaintext = new TextDecoder().decode(decryptedBuffer);
    const parsed = JSON.parse(plaintext) as StationRemoteConfigPayload;
    if (!parsed || !Array.isArray(parsed.networks)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Optional at-rest envelope wrapping using Worker secret CONFIG_KEK.
 * The wire format exchanged with ESP32 remains derived from device_token for
 * full backward compatibility with v1.1.12+ nodes, while D1 storage is
 * protected from read-only database compromise when CONFIG_KEK is configured.
 */
export async function wrapConfigForStorage(
  wireEnvelopeJson: string,
  configKek?: string
): Promise<string> {
  if (!configKek || !configKek.trim()) return wireEnvelopeJson;
  const key = await deriveAesGcmKey(KEK_DERIVATION_PREFIX, configKek.trim());
  const iv = crypto.getRandomValues(new Uint8Array(GCM_IV_BYTES));
  const pt = new TextEncoder().encode(wireEnvelopeJson);
  const encrypted = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv, tagLength: GCM_TAG_BYTES * 8 }, key, pt)
  );
  const splitIdx = encrypted.length - GCM_TAG_BYTES;
  return JSON.stringify({
    wrapped: "KEK-AES-256-GCM-v1",
    iv: bytesToBase64(iv),
    ct: bytesToBase64(encrypted.subarray(0, splitIdx)),
    tag: bytesToBase64(encrypted.subarray(splitIdx))
  });
}

export async function unwrapConfigFromStorage(
  storedJson: string | null | undefined,
  configKek?: string
): Promise<string | null> {
  if (!storedJson) return null;
  try {
    const parsed = JSON.parse(storedJson);
    if (!parsed || parsed.wrapped !== "KEK-AES-256-GCM-v1") {
      return storedJson; // Legacy/unwrapped wire envelope
    }
    if (!configKek || !configKek.trim()) {
      return null;
    }
    const key = await deriveAesGcmKey(KEK_DERIVATION_PREFIX, configKek.trim());
    const iv = base64ToBytes(parsed.iv);
    const ct = base64ToBytes(parsed.ct);
    const tag = base64ToBytes(parsed.tag);
    if (iv.length !== GCM_IV_BYTES || tag.length !== GCM_TAG_BYTES) return null;
    const combinedBuf = new ArrayBuffer(ct.length + tag.length);
    const combined = new Uint8Array(combinedBuf);
    combined.set(ct, 0);
    combined.set(tag, ct.length);
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv, tagLength: GCM_TAG_BYTES * 8 }, key, combined);
    return new TextDecoder().decode(pt);
  } catch {
    return null;
  }
}
