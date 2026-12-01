import { index, jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { applicationsTable } from "./applications";
import { financiersTable } from "./financiers";
import type { SavedChecklistAnswer } from "./matching-checklists";

export type ReferralMatchSnapshot = {
  financierId: string; facilityId: string; financierName: string; type: string;
  description: string; website: string; contactName: string; contactEmail: string;
  phone: string; licenceReference: string; facilityName: string; product: string; revision: number;
};
export type ReferralSnapshot = {
  application: Record<string, unknown>; answers: SavedChecklistAnswer[];
  financier: ReferralMatchSnapshot; consentedAt: string;
  // Immutable rule definitions preserve why this referral matched when requested.
  criteria: Record<string, unknown>;
  questions: { key: string; label: string; answerType: string; product: string }[];
};
export type ReferralHistoryEvent = {
  id: string; status: string; message: string; internalNote: string; actorId: string; createdAt: string;
};
export const referralsTable = pgTable("financier_referrals", {
  id: text("id").primaryKey(),
  applicationId: text("application_id").notNull().references(() => applicationsTable.id, { onDelete: "restrict" }),
  financierId: text("financier_id").notNull().references(() => financiersTable.id, { onDelete: "restrict" }),
  facilityId: text("facility_id").notNull(),
  status: text("status").notNull().default("queued"),
  snapshot: jsonb("snapshot").$type<ReferralSnapshot>().notNull(),
  events: jsonb("events").$type<ReferralHistoryEvent[]>().notNull(),
  nextFollowUpAt: timestamp("next_follow_up_at", { withTimezone: true }),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, table => [
  uniqueIndex("referral_application_facility_unique").on(table.applicationId, table.financierId, table.facilityId),
  index("referral_status_idx").on(table.status),
  index("referral_followup_idx").on(table.nextFollowUpAt),
]);
export const insertReferralSchema = createInsertSchema(referralsTable).omit({ createdAt: true, updatedAt: true });
export type ReferralRecord = typeof referralsTable.$inferSelect;
