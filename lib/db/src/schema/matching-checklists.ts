import { boolean, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { applicationsTable } from "./applications";

export type SavedChecklistAnswer = { key: string; value: string };
export const matchingChecklistsTable = pgTable("matching_checklists", {
  applicationId: text("application_id").primaryKey().references(() => applicationsTable.id, { onDelete: "cascade" }),
  configurationToken: text("configuration_token").notNull(),
  answers: jsonb("answers").$type<SavedChecklistAnswer[]>().notNull().default([]),
  prequalificationComplete: boolean("prequalification_complete").notNull().default(false),
  facilityComplete: boolean("facility_complete").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
export const insertMatchingChecklistSchema = createInsertSchema(matchingChecklistsTable).omit({ updatedAt: true });
export type MatchingChecklistRecord = typeof matchingChecklistsTable.$inferSelect;
