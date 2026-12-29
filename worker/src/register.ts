import { Env, RegisterRequest } from "./types";
import { Database } from "./db";
import { timingSafeEqual } from "./crypto";

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store"
    }
  });
}

export async function handleRegister(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  let body: RegisterRequest;
  try {
    body = await request.json<RegisterRequest>();
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  const station_id = typeof body.station_id === "string" ? body.station_id.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim().slice(0, 127) : "";
  const bootstrap_secret = typeof body.bootstrap_secret === "string" ? body.bootstrap_secret : "";

  if (!station_id || !bootstrap_secret) {
    return jsonResponse({ error: "station_id and bootstrap_secret are required" }, 400);
  }
  if (station_id.length > 63) {
    return jsonResponse({ error: "station_id must be 63 characters or fewer" }, 400);
  }

  // Fail closed when MASTER_PHRASE is not configured; compare in constant time
  const expectedSecret = env.MASTER_PHRASE;
  if (!expectedSecret || !expectedSecret.trim()) {
    return jsonResponse({ error: "Registration is disabled: MASTER_PHRASE not configured" }, 503);
  }
  if (!timingSafeEqual(bootstrap_secret, expectedSecret)) {
    return jsonResponse({ error: "Invalid bootstrap secret" }, 401);
  }

  // Generate cryptographically secure UUIDv4 token
  const deviceToken = crypto.randomUUID();

  // Persist station and token in D1
  const db = new Database(env);
  await db.upsertStation(station_id, description, deviceToken);

  return jsonResponse({
    success: true,
    station_id,
    device_token: deviceToken,
    message: "Station registered successfully. Save token in NVS and purge bootstrap secret."
  });
}
