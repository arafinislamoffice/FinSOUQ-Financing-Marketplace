import { and, eq, ilike, or, sql } from "drizzle-orm";
import { accountsTable, profilesTable, applicationsTable } from "@workspace/db";

const pattern = (value: string) => `%${value.replace(/[\\%_]/g, "\\$&")}%`;

// Lists, export previews and downloads must use exactly the same predicates.
export const applicantFilter = (search?: string) => search ? or(
  ilike(accountsTable.email, pattern(search)),
  ilike(sql`${profilesTable.payload}->>'companyName'`, pattern(search)),
  ilike(sql`${profilesTable.payload}->>'contactName'`, pattern(search)),
) : undefined;

export const applicationFilter = (search?: string, status?: string) => and(
  status ? eq(applicationsTable.status, status) : undefined,
  search ? or(
    ilike(applicationsTable.reference, pattern(search)),
    ilike(sql`${applicationsTable.payload}->>'companyName'`, pattern(search)),
    ilike(sql`${applicationsTable.payload}->>'email'`, pattern(search)),
  ) : undefined,
);

export const applicantSummaryFields = {
  id: accountsTable.id, email: accountsTable.email, role: accountsTable.role,
  companyName: sql<string>`coalesce(${profilesTable.payload}->>'companyName', '')`,
  contactName: sql<string>`coalesce(${profilesTable.payload}->>'contactName', '')`,
  createdAt: accountsTable.createdAt,
};
