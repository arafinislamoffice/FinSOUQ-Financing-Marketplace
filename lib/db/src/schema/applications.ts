import { pgTable, text, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import type { z } from "zod/v4";

export const applicationsTable = pgTable("financing_applications", {
  id: text("id").primaryKey(),
  ownerHash: text("owner_hash").notNull(),
  reference: text("reference").notNull().unique(),
  status: text("status").notNull(),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  screening: jsonb("screening").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
export const insertApplicationSchema = createInsertSchema(applicationsTable).omit({ createdAt: true });
export type InsertApplication = z.infer<typeof insertApplicationSchema>;
export type ApplicationRecord = typeof applicationsTable.$inferSelect;
