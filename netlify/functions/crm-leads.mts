import type { Config } from "@netlify/functions";
import { getUser, verifyRequestOrigin } from "@netlify/identity";
import { desc, eq } from "drizzle-orm";
import { db } from "../../db/index.js";
import { leads, LEAD_STAGES } from "../../db/schema.js";

// API del CRM: elenco e aggiornamento dei contatti. Solo utenti Netlify Identity (su invito).
const reply = (status: number, data: unknown) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default async (req: Request) => {
  const user = await getUser();
  if (!user) return reply(401, { error: "Accesso richiesto" });

  if (req.method === "GET") {
    const rows = await db.select().from(leads).orderBy(desc(leads.createdAt)).limit(2000);
    return reply(200, rows);
  }

  if (req.method === "PATCH") {
    try {
      verifyRequestOrigin(req);
    } catch {
      return reply(403, { error: "Origine non consentita" });
    }
    const id = new URL(req.url).pathname.split("/").pop() ?? "";
    if (!UUID.test(id)) return reply(400, { error: "ID non valido" });

    let d: Record<string, unknown>;
    try {
      d = await req.json();
    } catch {
      return reply(400, { error: "Richiesta non valida" });
    }
    const text = (k: string, max: number) => (typeof d[k] === "string" ? (d[k] as string).slice(0, max) : null);
    const day = (k: string) => (typeof d[k] === "string" && DATE.test(d[k] as string) ? (d[k] as string) : null);

    const status = String(d.status ?? "");
    if (!(LEAD_STAGES as readonly string[]).includes(status)) return reply(400, { error: "Fase non valida" });
    const value = Number(d.value ?? 0);
    if (!Number.isFinite(value) || value < 0 || value > 1e10) return reply(400, { error: "Valore non valido" });

    const [row] = await db
      .update(leads)
      .set({
        status,
        value: value.toFixed(2),
        visit: day("visit"),
        followup: day("followup"),
        renewal: day("renewal"),
        notes: text("notes", 10000),
        quote: text("quote", 20000),
        updatedAt: new Date(),
        updatedBy: user.email ?? user.id,
      })
      .where(eq(leads.id, id))
      .returning();
    return row ? reply(200, row) : reply(404, { error: "Contatto non trovato" });
  }

  return reply(405, { error: "Metodo non consentito" });
};

export const config: Config = {
  path: ["/api/crm/leads", "/api/crm/leads/:id"],
};
