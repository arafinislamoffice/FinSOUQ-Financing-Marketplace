import { boolean, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export type MatchingRule = {
  id: string; label: string; answerType: "boolean" | "number" | "select";
  options: string[]; operator: "equals" | "at_least" | "at_most" | "one_of";
  expectedValue: string; expectedValues: string[];
};
export type FacilityDefinition = {
  id: string; name: string; product: "SME Financing" | "Guarantees" | "Leasing"; active: boolean;
  minAmount: number; maxAmount: number; minTenorMonths: number; maxTenorMonths: number;
  rules: MatchingRule[];
};
export type FinancierDefinition = {
  name: string; type: "bank" | "finance_company"; description: string; website: string;
  contactName: string; contactEmail: string; phone: string; licenceReference: string;
  prequalificationRules: MatchingRule[]; facilities: FacilityDefinition[];
};
export const financiersTable = pgTable("financiers", {
  id: text("id").primaryKey(),
  active: boolean("active").notNull().default(false),
  revision: integer("revision").notNull().default(1),
  definition: jsonb("definition").$type<FinancierDefinition>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
export const insertFinancierSchema = createInsertSchema(financiersTable).omit({ createdAt: true, updatedAt: true });
export type FinancierRecord = typeof financiersTable.$inferSelect;
