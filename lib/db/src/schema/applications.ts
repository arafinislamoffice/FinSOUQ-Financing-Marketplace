import { pgTable, text, timestamp, jsonb, index } from "drizzle-orm/pg-core";
import { accountsTable } from "./accounts";
import { createInsertSchema } from "drizzle-zod";
import type { z } from "zod/v4";

export const applicationsTable = pgTable("financing_applications", {
  id: text("id").primaryKey(),
  ownerHash: text("owner_hash").notNull(),
  applicantId: text("applicant_id").references(() => accountsTable.id),
  reference: text("reference").notNull().unique(),
  status: text("status").notNull(),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  screening: jsonb("screening").$type<Record<string, unknown>>().notNull(),
  staffNotes: text("staff_notes").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, table => [
  index("application_applicant_idx").on(table.applicantId),
  index("application_owner_idx").on(table.ownerHash),
  index("application_status_idx").on(table.status),
]);
export const insertApplicationSchema = createInsertSchema(applicationsTable).omit({ createdAt: true });
export type InsertApplication = z.infer<typeof insertApplicationSchema>;
export type ApplicationRecord = typeof applicationsTable.$inferSelect;

// Incomplete work never carries a submitted status or a screening result.
export const applicationDraftsTable = pgTable("financing_application_drafts", {
  id: text("id").primaryKey(),
  applicantId: text("applicant_id").notNull().references(() => accountsTable.id),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, table => [index("draft_applicant_idx").on(table.applicantId)]);
export const insertApplicationDraftSchema = createInsertSchema(applicationDraftsTable).omit({ createdAt: true, updatedAt: true });
export type InsertApplicationDraft = z.infer<typeof insertApplicationDraftSchema>;
export type ApplicationDraftRecord = typeof applicationDraftsTable.$inferSelect;
