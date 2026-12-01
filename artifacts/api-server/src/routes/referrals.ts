import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import { and, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db, applicationsTable, referralsTable } from "@workspace/db";
import {
  GetStaffReferralResponse, ListStaffReferralsQueryParams, ListStaffReferralsResponse,
  UpdateStaffReferralBody, UpdateStaffReferralResponse,
} from "@workspace/api-zod";
import { accountContext, requireAccount, requireStaff } from "../middlewares/account";
import { MatchingError } from "../lib/matching-engine";
import { auditMatching, matchingHandler, serializeReferral, serializeStaffReferral } from "../lib/matching-records";

const router: IRouter = Router();
const statuses = ["queued", "sent", "acknowledged", "in_review", "more_information_requested", "offer_received", "declined", "closed", "cancelled"];
const sentStatuses = new Set(["sent", "acknowledged", "in_review", "more_information_requested", "offer_received", "declined"]);
router.get("/staff/referrals", requireAccount, requireStaff, matchingHandler(async (req, res) => {
  const parsed = ListStaffReferralsQueryParams.safeParse(req.query);
  if (!parsed.success) throw new MatchingError(400, "Check referral search, status and page.");
  const { status, search, page = 1 } = parsed.data;
  if (status && !statuses.includes(status)) throw new MatchingError(400, "Invalid referral status.");
  const needle = `%${(search ?? "").replace(/[\\%_]/g, "\\$&")}%`;
  const condition = and(
    status ? eq(referralsTable.status, status) : undefined,
    search ? or(
      ilike(sql`${referralsTable.snapshot}->'application'->>'companyName'`, needle),
      ilike(sql`${referralsTable.snapshot}->'application'->>'reference'`, needle),
      ilike(sql`${referralsTable.snapshot}->'financier'->>'financierName'`, needle),
    ) : undefined,
  );
  const [rows, totals] = await Promise.all([
    db.select().from(referralsTable).where(condition).orderBy(desc(referralsTable.updatedAt)).limit(20).offset((page - 1) * 20),
    db.select({ total: count() }).from(referralsTable).where(condition),
  ]);
  res.json(ListStaffReferralsResponse.parse({ items: rows.map(serializeReferral), total: totals[0].total, page, pageSize: 20 }));
}));
router.get("/staff/referrals/:id", requireAccount, requireStaff, matchingHandler(async (req, res) => {
  const [row] = await db.select().from(referralsTable).where(eq(referralsTable.id, String(req.params.id)));
  if (!row) throw new MatchingError(404, "Referral not found.");
  const [application] = await db.select({ status: applicationsTable.status }).from(applicationsTable).where(eq(applicationsTable.id, row.applicationId));
  res.json(GetStaffReferralResponse.parse(serializeStaffReferral(row, application.status)));
}));
router.patch("/staff/referrals/:id", requireAccount, requireStaff, matchingHandler(async (req, res) => {
  const parsed = UpdateStaffReferralBody.safeParse(req.body);
  if (!parsed.success) throw new MatchingError(400, "Check the referral status, follow-up date and notes.");
  const data = parsed.data;
  const row = await db.transaction(async tx => {
    const [lookup] = await tx.select({ applicationId: referralsTable.applicationId }).from(referralsTable).where(eq(referralsTable.id, String(req.params.id)));
    if (!lookup) throw new MatchingError(404, "Referral not found.");
    // Same parent-first lock order as withdrawal and applicant submission.
    const [application] = await tx.select().from(applicationsTable).where(eq(applicationsTable.id, lookup.applicationId)).for("update");
    const [existing] = await tx.select().from(referralsTable).where(eq(referralsTable.id, String(req.params.id))).for("update");
    if (!application || !existing) throw new MatchingError(404, "Referral not found.");
    if (["withdrawn", "closed"].includes(application.status) && !["closed", "cancelled"].includes(data.status)) {
      throw new MatchingError(409, "The application is withdrawn or closed. Only close or cancel this referral; do not forward it.");
    }
    if (existing.sentAt && data.status === "queued") throw new MatchingError(409, "A previously forwarded referral cannot be marked as never sent.");
    if (!existing.sentAt && sentStatuses.has(data.status) && !data.forwardingConfirmed) {
      throw new MatchingError(400, "Confirm that staff actually forwarded the request before marking this referral as sent or reviewed.");
    }
    const now = new Date();
    const defaultMessage = existing.status !== data.status
      ? `FinSOUQ staff recorded status: ${data.status.replaceAll("_", " ")}.${data.status === "cancelled" && existing.sentAt ? " Previously shared information cannot be recalled automatically." : ""}`
      : "";
    const event = {
      id: randomUUID(), status: data.status, message: data.message.trim() || defaultMessage,
      internalNote: data.internalNote.trim(), actorId: accountContext(res).account.id, createdAt: now.toISOString(),
    };
    const [updated] = await tx.update(referralsTable).set({
      status: data.status, updatedAt: now,
      sentAt: existing.sentAt ?? (sentStatuses.has(data.status) ? now : null),
      nextFollowUpAt: data.nextFollowUpAt ? new Date(data.nextFollowUpAt) : null,
      events: [...existing.events, event],
    }).where(eq(referralsTable.id, existing.id)).returning();
    await auditMatching(tx, accountContext(res).account.id, `Staff recorded ${data.status} and follow-up for referral ${existing.id}`, application);
    return { referral: updated, applicationStatus: application.status };
  });
  res.json(UpdateStaffReferralResponse.parse(serializeStaffReferral(row.referral, row.applicationStatus)));
}));
export default router;
