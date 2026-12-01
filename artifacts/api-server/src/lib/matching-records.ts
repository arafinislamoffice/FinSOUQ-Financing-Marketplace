import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import type { RequestHandler } from "express";
import {
  db, applicationsTable, auditTable, financiersTable, matchingChecklistsTable,
  type ApplicationRecord, type ReferralRecord,
} from "@workspace/db";
import { buildConfiguration, checklistView, MatchingError } from "./matching-engine";

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export const matchingHandler = (fn: RequestHandler): RequestHandler => async (req, res, next) => {
  try { await fn(req, res, next); }
  catch (error) {
    if (error instanceof MatchingError) { res.status(error.status).json({ error: error.message }); return; }
    next(error);
  }
};
// A shared configuration lock allows parallel applicant writes, but prevents a
// financier edit/activation from racing eligibility checks or referral creation.
export const lockConfiguration = async (tx: Transaction, exclusive = false) => {
  await tx.execute(exclusive
    ? sql`select pg_advisory_xact_lock(73427521)`
    : sql`select pg_advisory_xact_lock_shared(73427521)`);
};
export const auditMatching = async (tx: Transaction, actorId: string, action: string, application?: ApplicationRecord) => {
  await tx.insert(auditTable).values({
    id: randomUUID(), actorId, accountId: application?.applicantId ?? actorId,
    applicationId: application?.id, action,
  });
};
export const ownedApplication = async (tx: Transaction, id: string, accountId: string, allowClosed = false) => {
  const [app] = await tx.select().from(applicationsTable).where(and(
    eq(applicationsTable.id, id), eq(applicationsTable.applicantId, accountId),
  )).for("update");
  if (!app) throw new MatchingError(404, "Application not found in your account.");
  if (!allowClosed && ["withdrawn", "closed"].includes(app.status)) {
    throw new MatchingError(409, "This application is withdrawn or closed. Existing referrals remain available, but no new matching or forwarding is allowed.");
  }
  return app;
};
export const loadMatching = async (tx: Transaction, id: string, accountId: string) => {
  await lockConfiguration(tx);
  const application = await ownedApplication(tx, id, accountId);
  const financiers = await tx.select().from(financiersTable).where(eq(financiersTable.active, true));
  const config = buildConfiguration(application, financiers);
  const [saved] = await tx.select().from(matchingChecklistsTable).where(eq(matchingChecklistsTable.applicationId, id));
  return { application, financiers, config, saved, view: checklistView(application, config, saved) };
};
export const serializeReferral = (row: ReferralRecord) => ({
  id: row.id, applicationId: row.applicationId, financierId: row.financierId, facilityId: row.facilityId,
  reference: String(row.snapshot.application.reference), companyName: String(row.snapshot.application.companyName),
  financierName: row.snapshot.financier.financierName, facilityName: row.snapshot.financier.facilityName,
  product: row.snapshot.financier.product, status: row.status,
  createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(),
  nextFollowUpAt: row.nextFollowUpAt?.toISOString() ?? null, sentAt: row.sentAt?.toISOString() ?? null,
  events: row.events.map(({ id, status, message, createdAt }) => ({ id, status, message, createdAt })),
});
export const serializeStaffReferral = (row: ReferralRecord, applicationStatus: string) => ({
  ...serializeReferral(row), snapshot: row.snapshot, applicationStatus,
  staffEvents: row.events.map(({ id, status, message, internalNote, createdAt }) => ({ id, status, message, internalNote, createdAt })),
});
