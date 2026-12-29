import { Env, EncryptedConfigEnvelope } from "./types";
import { Database } from "./db";
import { decryptStationConfig, wrapConfigForStorage, unwrapConfigFromStorage } from "./crypto";

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate"
    }
  });
}

export async function handleStationConfig(request: Request, env: Env): Promise<Response> {
  const authHeader = request.headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return jsonResponse({ error: "Missing or malformed Authorization header" }, 401);
  }

  const token = authHeader.substring(7).trim();
  if (!token) {
    return jsonResponse({ error: "Invalid device token" }, 401);
  }

  const db = new Database(env);
  const station = await db.getStationByToken(token);
  if (!station) {
    return jsonResponse({ error: "Invalid device token" }, 401);
  }

  // GET /api/station/config — Station checks for encrypted pending configuration
  if (request.method === "GET") {
    if (station.pending_config_enc) {
      try {
        const wireJson = await unwrapConfigFromStorage(station.pending_config_enc, env.CONFIG_KEK);
        if (!wireJson) {
          return jsonResponse({
            has_pending: false,
            config_version: station.config_version || 0
          });
        }
        const envelope = JSON.parse(wireJson) as EncryptedConfigEnvelope;
        return jsonResponse({
          has_pending: true,
          config_version: station.config_version || 1,
          encrypted_config: envelope
        });
      } catch {
        return jsonResponse({
          has_pending: false,
          config_version: station.config_version || 0
        });
      }
    }
    return jsonResponse({
      has_pending: false,
      config_version: station.config_version || 0
    });
  }

  // POST /api/station/config — Station reports or acknowledges encrypted configuration
  if (request.method === "POST") {
    let body: {
      action?: "report" | "ack";
      config_version?: number;
      encrypted_config?: EncryptedConfigEnvelope;
    };
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: "Invalid JSON body" }, 400);
    }

    if (!body || !body.encrypted_config) {
      return jsonResponse({ error: "encrypted_config is required" }, 400);
    }

    const decrypted = await decryptStationConfig(body.encrypted_config, station.device_token);
    if (!decrypted) {
      return jsonResponse({ error: "Failed to decrypt or verify encrypted_config" }, 400);
    }

    const wireEnvelopeJson = JSON.stringify(body.encrypted_config);
    const storedEnvelopeJson = await wrapConfigForStorage(wireEnvelopeJson, env.CONFIG_KEK);
    const clearIfVersion =
      body.action === "ack"
        ? (typeof body.config_version === "number" ? body.config_version : (station.config_version || 0))
        : undefined;

    await db.saveReportedStationConfig(station.station_id, storedEnvelopeJson, clearIfVersion);

    return jsonResponse({
      success: true,
      station_id: station.station_id
    });
  }

  return jsonResponse({ error: "Method not allowed" }, 405);
}
