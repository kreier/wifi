import { EncryptedConfigEnvelope, StationRemoteConfigPayload } from "./types";

const KEY_DERIVATION_PREFIX = "kreier-wifi-config-v1:";
const GCM_IV_BYTES = 12;
const GCM_TAG_BYTES = 16;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64.trim());
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function deriveConfigKey(deviceToken: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const material = enc.encode(KEY_DERIVATION_PREFIX + deviceToken);
  const digest = await crypto.subtle.digest("SHA-256", material);
  return await crypto.subtle.importKey(
    "raw",
    digest,
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt"]
  );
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

    const combined = new Uint8Array(ct.length + tag.length);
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
