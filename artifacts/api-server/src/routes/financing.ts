import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db, applicationsTable, applicationDraftsTable as drafts, interestsTable, auditTable, referralsTable } from "@workspace/db";
import {
  ScreenBusinessBody, ScreenBusinessResponse, ListApplicationsResponse,
  CreateApplicationBody, CreateApplicationResponse, UpdateApplicationBody,
  UpdateApplicationParams, UpdateApplicationResponse, DeleteApplicationParams,
  RegisterInterestBody, RegisterInterestResponse,
} from "@workspace/api-zod";
import { evaluateScreening } from "../lib/screening";
import { browserOwner, intakeGuard } from "../middlewares/intake";
import { requireAccount, accountContext } from "../middlewares/account";
import { serializeApplication as serialize } from "../lib/application-records";
import draftRoutes from "./application-drafts";

const router: IRouter = Router();
router.use(intakeGuard);
router.use(draftRoutes);

router.post("/screening", (req, res): void => {
  const parsed = ScreenBusinessBody.safeParse(req.body);
  if (!parsed.success || !parsed.data.creditConsent) {
    res.status(400).json({ error: "Answer all ten questions and provide credit-check consent." }); return;
  }
  res.json(ScreenBusinessResponse.parse(evaluateScreening(parsed.data.answers)));
});

router.get("/applications", requireAccount, async (_req, res): Promise<void> => {
  const { account } = accountContext(res);
  const rows = await db.select().from(applicationsTable)
    .where(eq(applicationsTable.applicantId, account.id))
    .orderBy(desc(applicationsTable.createdAt));
  res.json(ListApplicationsResponse.parse(rows.map(serialize)));
});

router.post("/applications", requireAccount, async (req, res): Promise<void> => {
  const parsed = CreateApplicationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please check the business details, UAE mobile number, financing request, and all ten answers." }); return;
  }
  const data = parsed.data;
  if (!data.creditConsent || !data.termsConsent || data.companyName.trim().length < 2 || !data.authority.trim() || !data.sector.trim()) {
    res.status(400).json({ error: "Company name, credit-check consent and acceptance of terms are required." }); return;
  }
  const ownerHash = browserOwner(req, res);
  const { account } = accountContext(res);
  const screening = evaluateScreening(data.answers);
  const id = randomUUID();
  const row = await db.transaction(async tx => {
    if (data.draftId) {
      const [draft] = await tx.select().from(drafts).where(and(eq(drafts.id, data.draftId), eq(drafts.applicantId, account.id))).for("update");
      if (!draft) return "missing" as const;
      if (!data.draftUpdatedAt || draft.updatedAt.toISOString() !== new Date(data.draftUpdatedAt).toISOString()) return "conflict" as const;
    }
    const { draftId, draftUpdatedAt: _revision, ...payload } = data;
    const [saved] = await tx.insert(applicationsTable).values({
      id, ownerHash, applicantId: account.id, reference: `FSQ-${id.slice(0, 8).toUpperCase()}`,
      status: screening.eligible ? "intake_saved" : "not_eligible",
      payload: { ...payload, advantageInterest: false, companyName: data.companyName.trim(), email: data.email.toLowerCase().trim() },
      screening,
    }).returning();
    await tx.insert(auditTable).values({
      id: randomUUID(), actorId: account.id, accountId: account.id, applicationId: id,
      action: "Applicant saved a financing application",
    });
    if (draftId) await tx.delete(drafts).where(and(eq(drafts.id, draftId), eq(drafts.applicantId, account.id)));
    return saved;
  });
  if (row === "missing") { res.status(404).json({ error: "Draft not found in your account. It may have already been submitted or discarded." }); return; }
  if (row === "conflict") { res.status(409).json({ error: "This draft changed on another device. Reload before submitting." }); return; }
  res.status(201).json(CreateApplicationResponse.parse(serialize(row)));
});

router.patch("/applications/:id", requireAccount, async (req, res): Promise<void> => {
  const params = UpdateApplicationParams.safeParse(req.params);
  const parsed = UpdateApplicationBody.safeParse(req.body);
  if (!params.success || !parsed.success || !Object.keys(parsed.data).length) {
    res.status(400).json({ error: "Provide a valid application update." }); return;
  }
  const { account } = accountContext(res);
  const condition = and(eq(applicationsTable.id, params.data.id), eq(applicationsTable.applicantId, account.id));
  const updated = await db.transaction(async (tx) => {
    const [existing] = await tx.select().from(applicationsTable).where(condition).for("update");
    if (!existing) return null;
    if (existing.status === "closed") return "closed" as const;
    const { status, documentsReady } = parsed.data;
    const [row] = await tx.update(applicationsTable).set({
      updatedAt: new Date(),
      ...(status ? { status } : {}),
      ...(documentsReady ? { payload: { ...existing.payload, documentsReady } } : {}),
    }).where(condition).returning();
    if (status === "withdrawn" && existing.status !== "withdrawn") {
      const referrals = await tx.select().from(referralsTable).where(eq(referralsTable.applicationId, existing.id)).for("update");
      for (const referral of referrals) {
        const cancelled = referral.status === "queued";
        await tx.update(referralsTable).set({
          status: cancelled ? "cancelled" : referral.status,
          updatedAt: new Date(),
          nextFollowUpAt: cancelled ? null : (referral.sentAt ? new Date() : referral.nextFollowUpAt),
          events: [...referral.events, {
            id: randomUUID(), status: cancelled ? "cancelled" : referral.status,
            message: cancelled
              ? "Application withdrawn. This unsent forwarding request was cancelled."
              : "Application withdrawn. Staff follow-up is required; information already shared cannot be recalled automatically.",
            internalNote: "", actorId: account.id, createdAt: new Date().toISOString(),
          }],
        }).where(eq(referralsTable.id, referral.id));
      }
    }
    await tx.insert(auditTable).values({
      id: randomUUID(), actorId: account.id, accountId: account.id, applicationId: row.id,
      action: status === "withdrawn" ? "Applicant withdrew application" : "Applicant updated document readiness",
    });
    return row;
  });
  if (updated === "closed") { res.status(409).json({ error: "Closed applications cannot be changed. You can create a new application." }); return; }
  if (!updated) { res.status(404).json({ error: "Application not found in your account." }); return; }
  res.json(UpdateApplicationResponse.parse(serialize(updated)));
});

router.delete("/applications/:id", requireAccount, async (req, res): Promise<void> => {
  const parsed = DeleteApplicationParams.safeParse(req.params);
  if (!parsed.success) { res.status(400).json({ error: "Invalid application." }); return; }
  const { account } = accountContext(res);
  const rows = await db.transaction(async tx => {
    const [existing] = await tx.select().from(applicationsTable).where(and(
      eq(applicationsTable.id, parsed.data.id), eq(applicationsTable.applicantId, account.id),
    )).for("update");
    if (!existing) return [];
    const [referral] = await tx.select({ id: referralsTable.id }).from(referralsTable)
      .where(eq(referralsTable.applicationId, existing.id)).limit(1);
    if (referral) return null;
    const removed = await tx.delete(applicationsTable).where(and(
      eq(applicationsTable.id, parsed.data.id), eq(applicationsTable.applicantId, account.id),
    )).returning({ id: applicationsTable.id });
    if (removed.length) await tx.insert(auditTable).values({
      id: randomUUID(), actorId: account.id, accountId: account.id, applicationId: removed[0].id,
      action: "Applicant deleted an application",
    });
    return removed;
  });
  if (rows === null) {
    res.status(409).json({ error: "Applications with forwarding history cannot be deleted. Withdraw the application instead; the consent and follow-up record must be retained." }); return;
  }
  if (!rows.length) { res.status(404).json({ error: "Application not found in your account." }); return; }
  res.sendStatus(204);
});

router.post("/interests", async (req, res): Promise<void> => {
  const parsed = RegisterInterestBody.safeParse(req.body);
  if (!parsed.success || !parsed.data.consent || !parsed.data.companyName.trim()) {
    res.status(400).json({ error: "Enter your company, valid email and contact consent." }); return;
  }
  const id = randomUUID();
  await db.insert(interestsTable).values({ id, kind: parsed.data.kind, payload: { ...parsed.data } });
  res.status(201).json(RegisterInterestResponse.parse({
    reference: `INT-${id.slice(0, 8).toUpperCase()}`,
    message: "Your interest has been saved. No email has been sent and no appointment has been booked.",
  }));
});
export default router;
