import { pgTable, text, timestamp, index } from "drizzle-orm/pg-core";

export const auditTable = pgTable("applicant_audit_events", {
  id: text("id").primaryKey(),
  actorId: text("actor_id").notNull(),
  accountId: text("account_id"),
  applicationId: text("application_id"),
  action: text("action").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [index("audit_account_idx").on(table.accountId)]);
