import { pgTable, text, timestamp, jsonb, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import type { z } from "zod/v4";

export const accountsTable = pgTable("applicant_accounts", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  role: text("role", { enum: ["applicant", "staff", "admin"] }).notNull().default("applicant"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [index("applicant_email_idx").on(table.email)]);

export const profilesTable = pgTable("applicant_profiles", {
  accountId: text("account_id").primaryKey().references(() => accountsTable.id),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const adminGrantsTable = pgTable("initial_admin_grants", {
  identifierHash: text("identifier_hash").primaryKey(),
  accountId: text("account_id").notNull().references(() => accountsTable.id),
  grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertAccountSchema = createInsertSchema(accountsTable).omit({ createdAt: true, lastSeenAt: true });
export const insertProfileSchema = createInsertSchema(profilesTable).omit({ updatedAt: true });
export type AccountRecord = typeof accountsTable.$inferSelect;
export type InsertProfile = z.infer<typeof insertProfileSchema>;
