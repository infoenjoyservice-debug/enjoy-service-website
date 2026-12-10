import { pgTable, uuid, text, timestamp, numeric, date, index } from "drizzle-orm/pg-core";

export const LEAD_STAGES = ["Nuovo", "Qualificato", "Sopralluogo", "Preventivo", "Negoziazione", "Acquisito", "Perso"] as const;

// Richieste di preventivo inviate dagli strumenti online, gestite nel CRM (/crm/).
export const leads = pgTable(
  "leads",
  {
    id: uuid().primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    name: text().notNull(),
    email: text().notNull(),
    phone: text(),
    source: text(),
    summary: text(),
    status: text().notNull().default("Nuovo"),
    value: numeric({ precision: 12, scale: 2 }).notNull().default("0"),
    followup: date(),
    visit: date(),
    renewal: date(),
    notes: text(),
    quote: text(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    updatedBy: text("updated_by"),
  },
  (t) => [index("leads_created_at_idx").on(t.createdAt)],
);
