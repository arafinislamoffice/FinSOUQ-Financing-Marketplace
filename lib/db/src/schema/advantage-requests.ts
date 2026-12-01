import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { accountsTable } from "./accounts";

// No application, financier or matching foreign key: this service is independent.
export const advantageRequestsTable = pgTable("advantage_service_requests", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull().references(() => accountsTable.id),
  email: text("email").notNull(),
  message: text("message").notNull(),
  status: text("status", { enum: ["requested", "in_review", "completed", "cancelled"] }).notNull().default("requested"),
  publicUpdate: text("public_update").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, table => [index("advantage_account_idx").on(table.accountId)]);
export const insertAdvantageRequestSchema = createInsertSchema(advantageRequestsTable).omit({ createdAt: true, updatedAt: true });
export type AdvantageRequestRecord = typeof advantageRequestsTable.$inferSelect;
