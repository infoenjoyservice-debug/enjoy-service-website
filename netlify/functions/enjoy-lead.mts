import type { Config } from "@netlify/functions";
import { db } from "../../db/index.js";
import { leads } from "../../db/schema.js";

// Riceve le richieste di preventivo inviate dagli strumenti (/strumenti/*) e le salva nel CRM.
const reply = (status: number, data: unknown) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export default async (req: Request) => {
  if (req.method !== "POST") return reply(405, { error: "Metodo non consentito" });

  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return reply(403, { error: "Richiesta non valida" });

  const raw = await req.text();
  if (!raw || raw.length > 16000) return reply(400, { error: "Richiesta non valida" });

  let d: Record<string, unknown>;
  try {
    d = JSON.parse(raw);
  } catch {
    return reply(400, { error: "Richiesta non valida" });
  }
  // Honeypot antispam + consenso privacy obbligatorio
  if (d.website || d.privacy !== true) return reply(400, { error: "Richiesta non valida" });

  const s = (k: string, max: number) => (typeof d[k] === "string" ? (d[k] as string).trim().slice(0, max) : "");
  const row = {
    name: s("name", 150),
    email: s("email", 254),
    phone: s("phone", 50) || null,
    source: s("source", 500) || null,
    summary: s("summary", 6000),
  };
  if (!row.name || !/^\S+@\S+\.\S+$/.test(row.email) || !row.summary) {
    return reply(400, { error: "Compila i campi richiesti" });
  }

  try {
    await db.insert(leads).values(row);
    return reply(201, { ok: true });
  } catch (e) {
    console.error("enjoy-lead insert failed", e);
    return reply(500, { error: "Servizio temporaneamente non disponibile. Usa WhatsApp." });
  }
};

export const config: Config = {
  path: "/api/lead",
  method: "POST",
  rateLimit: { windowLimit: 5, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
