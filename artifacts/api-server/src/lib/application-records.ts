import type { ApplicationRecord } from "@workspace/db";

export const serializeApplication = (row: ApplicationRecord) => ({
  ...row.payload,
  id: row.id, reference: row.reference, status: row.status,
  screening: row.screening, createdAt: row.createdAt.toISOString(),
});

export const serializeStaffApplication = (row: ApplicationRecord) => ({
  ...serializeApplication(row),
  applicantId: row.applicantId,
  staffNotes: row.staffNotes,
  updatedAt: row.updatedAt.toISOString(),
});
