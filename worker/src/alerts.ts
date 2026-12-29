import { Env, AlertConfigRecord, TelemetryCyclePayload } from "./types";
import { Database } from "./db";

export function isValidWebhookUrl(raw: string | null | undefined): boolean {
  if (!raw || !raw.trim()) return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:" && u.hostname.length > 0;
  } catch {
    return false;
  }
}

export function maskWebhookUrl(raw: string | null | undefined): string {
  if (!raw) return "";
  try {
    const u = new URL(raw);
    const parts = u.pathname.split("/").filter(Boolean);
    if (parts.length === 0) return `${u.origin}/***`;
    const last = parts[parts.length - 1];
    const maskedLast = last.length > 6 ? `${last.slice(0, 3)}***${last.slice(-3)}` : "***";
    parts[parts.length - 1] = maskedLast;
    return `${u.origin}/${parts.join("/")}`;
  } catch {
    return "***";
  }
}

export async function sendAlertNotification(
  cfg: AlertConfigRecord,
  env: Env,
  title: string,
  message: string,
  severity: "critical" | "warning" | "resolved" = "warning"
): Promise<{ ok: boolean; error?: string }> {
  const type = cfg.webhook_type || "generic";
  const prefix = severity === "critical" ? "🚨" : (severity === "resolved" ? "✅" : "⚠️");
  const fullText = `${prefix} **${title}**\n${message}`;

  try {
    if (type === "telegram") {
      const botToken = env.TELEGRAM_BOT_TOKEN?.trim() || (cfg.webhook_url?.startsWith("http") ? "" : cfg.webhook_url?.trim() || "");
      const chatId = cfg.telegram_chat_id?.trim() || env.TELEGRAM_CHAT_ID?.trim() || "";
      if (!botToken || !chatId) {
        return { ok: false, error: "Telegram requires TELEGRAM_BOT_TOKEN secret and Chat ID" };
      }
      const resp = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: `${prefix} ${title}\n${message}`,
          disable_web_page_preview: true
        })
      });
      return resp.ok ? { ok: true } : { ok: false, error: `Telegram HTTP ${resp.status}` };
    }

    const targetUrl = (cfg.webhook_url || env.ALERT_WEBHOOK_URL || "").trim();
    if (!isValidWebhookUrl(targetUrl)) {
      return { ok: false, error: "No valid https:// webhook URL configured" };
    }

    const payload = type === "discord"
      ? {
          content: fullText,
          username: "kreier/wifi Monitor"
        }
      : {
          source: "kreier/wifi",
          title,
          message,
          severity,
          timestamp: Math.floor(Date.now() / 1000)
        };

    const resp = await fetch(targetUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    return resp.ok ? { ok: true } : { ok: false, error: `Webhook HTTP ${resp.status}` };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

async function processCondition(
  db: Database,
  cfg: AlertConfigRecord,
  env: Env,
  now: number,
  stationId: string,
  ruleType: string,
  alertKey: string,
  triggered: boolean,
  title: string,
  message: string,
  severity: "critical" | "warning" = "warning"
): Promise<void> {
  const prev = await db.getAlertState(alertKey);
  const cooldownSec = Math.max(5, cfg.cooldown_minutes || 60) * 60;

  if (triggered) {
    const shouldNotify = !prev || prev.status !== "open" || (now - prev.last_triggered) >= cooldownSec;
    if (shouldNotify) {
      const sent = await sendAlertNotification(cfg, env, title, message, severity);
      if (!sent.ok) {
        console.warn(`[Alerts] Delivery failed for ${alertKey}: ${sent.error}`);
      }
      await db.upsertAlertState(alertKey, stationId, ruleType, "open", now, prev?.last_resolved ?? null, message);
    }
  } else if (prev && prev.status === "open") {
    await sendAlertNotification(cfg, env, `${title} — Resolved`, `Condition cleared for station ${stationId}.`, "resolved");
    await db.upsertAlertState(alertKey, stationId, ruleType, "resolved", prev.last_triggered, now, "Resolved");
  }
}

export async function evaluateTelemetryAlerts(
  env: Env,
  stationId: string,
  cycles: TelemetryCyclePayload[]
): Promise<void> {
  const db = new Database(env);
  const cfg = await db.getAlertConfig();
  if (!cfg || !cfg.enabled) return;

  const now = Math.floor(Date.now() / 1000);
  const latest = cycles[cycles.length - 1];
  if (!latest) return;

  // 1. Low battery voltage alert
  if (typeof latest.battery_mv === "number" && latest.battery_mv >= 2500 && latest.battery_mv <= 5000) {
    const lowMv = cfg.battery_low_mv || 3450;
    await processCondition(
      db, cfg, env, now, stationId, "battery_low", `${stationId}:battery_low`,
      latest.battery_mv < lowMv,
      `Low Battery: ${stationId}`,
      `Battery dropped to ${(latest.battery_mv / 1000).toFixed(2)}V (${latest.battery_mv} mV, threshold ${lowMv} mV).`,
      latest.battery_mv < 3350 ? "critical" : "warning"
    );
  }

  // 2. Network outage & captive portal alerts
  if (Array.isArray(latest.networks) && latest.networks.length > 0) {
    if (cfg.alert_outage) {
      const failedNets = latest.networks.filter(n =>
        n.status === "assoc_timeout" || n.status === "dhcp_timeout" || n.gateway_ms === -1
      );
      await processCondition(
        db, cfg, env, now, stationId, "network_outage", `${stationId}:network_outage`,
        failedNets.length === latest.networks.length,
        `Network Outage: ${stationId}`,
        `All ${latest.networks.length} visible monitored networks failed probing (${failedNets.map(n => `${n.ssid}: ${n.status || "timeout"}`).join(", ")}).`,
        "critical"
      );
    }
    if (cfg.alert_captive_portal && Array.isArray(latest.diagnostics)) {
      const hijacked = latest.diagnostics.filter(d => d.captive_portal_detected);
      await processCondition(
        db, cfg, env, now, stationId, "captive_portal", `${stationId}:captive_portal`,
        hijacked.length > 0,
        `Captive Portal Intercept: ${stationId}`,
        `HTTP canary interception detected on ${hijacked.map(d => d.ssid || "primary").join(", ")}.`,
        "warning"
      );
    }
  }

  // 3. Sustained high airtime alert
  if (Array.isArray(latest.channel_utilization) && latest.channel_utilization.length > 0 && cfg.airtime_high_pct > 0) {
    let peak = latest.channel_utilization[0];
    for (const cu of latest.channel_utilization) {
      if ((cu.airtime_pct || 0) > (peak.airtime_pct || 0)) peak = cu;
    }
    await processCondition(
      db, cfg, env, now, stationId, "airtime_high", `${stationId}:airtime_high`,
      peak.airtime_pct >= cfg.airtime_high_pct,
      `High RF Airtime: ${stationId}`,
      `Channel ${peak.channel} reached ${peak.airtime_pct.toFixed(1)}% airtime (threshold ${cfg.airtime_high_pct}%).`,
      "warning"
    );
  }

  // 4. Environmental BLE sensor battery & temperature alerts
  const bleDevices = latest.bluetooth?.ble_devices || [];
  for (const d of bleDevices) {
    const mac = (d.address || "").trim().toUpperCase();
    if (!mac) continue;
    const label = d.name ? `${d.name} (${mac})` : mac;

    if (typeof d.battery === "number" && cfg.sensor_batt_low_pct > 0) {
      await processCondition(
        db, cfg, env, now, stationId, "sensor_battery_low", `${stationId}:sensor_batt:${mac}`,
        d.battery <= cfg.sensor_batt_low_pct,
        `Low BLE Sensor Battery: ${label}`,
        `Station ${stationId} reports sensor battery at ${d.battery}% (threshold ${cfg.sensor_batt_low_pct}%).`,
        "warning"
      );
    }

    if (typeof d.temp_c === "number" && (cfg.sensor_temp_min !== null || cfg.sensor_temp_max !== null)) {
      const below = cfg.sensor_temp_min !== null && d.temp_c < cfg.sensor_temp_min;
      const above = cfg.sensor_temp_max !== null && d.temp_c > cfg.sensor_temp_max;
      await processCondition(
        db, cfg, env, now, stationId, "sensor_temp", `${stationId}:sensor_temp:${mac}`,
        below || above,
        `Sensor Temp Alert: ${label}`,
        `Station ${stationId} reports ${d.temp_c.toFixed(1)}°C (limits: ${cfg.sensor_temp_min ?? "—"}°C to ${cfg.sensor_temp_max ?? "—"}°C).`,
        "warning"
      );
    }
  }
}

export async function evaluateOfflineAlerts(env: Env): Promise<number> {
  const db = new Database(env);
  const cfg = await db.getAlertConfig();
  if (!cfg || !cfg.enabled) return 0;

  const now = Math.floor(Date.now() / 1000);
  const thresholdSec = Math.max(15, cfg.offline_minutes || 45) * 60;
  const stations = await db.listStations();
  let evaluated = 0;

  for (const st of stations) {
    const lastSeen = st.last_seen || 0;
    const ageSec = now - lastSeen;
    const isOffline = lastSeen <= 0 || ageSec > thresholdSec;
    const mins = lastSeen > 0 ? Math.round(ageSec / 60) : -1;
    await processCondition(
      db, cfg, env, now, st.station_id, "station_offline", `${st.station_id}:offline`,
      isOffline,
      `Station Offline: ${st.station_id}`,
      mins >= 0
        ? `No telemetry received for ${mins} minutes (threshold ${cfg.offline_minutes}m).`
        : `Station has never reported telemetry.`,
      "critical"
    );
    evaluated++;
  }
  return evaluated;
}
