import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import { and, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db, accountsTable, profilesTable, applicationsTable, auditTable, interestsTable } from "@workspace/db";
import {
  ListStaffApplicantsQueryParams, ListStaffApplicantsResponse,
  GetStaffApplicantParams, GetStaffApplicantResponse,
  ListStaffApplicationsQueryParams, ListStaffApplicationsResponse,
  UpdateStaffApplicationParams, UpdateStaffApplicationBody, UpdateStaffApplicationResponse,
  UpdateAccountRoleParams, UpdateAccountRoleBody, UpdateAccountRoleResponse,
  ListStaffInterestsQueryParams, ListStaffInterestsResponse,
} from "@workspace/api-zod";
import { requireAccount, requireStaff, accountContext } from "../middlewares/account";
import { intakeGuard } from "../middlewares/intake";
import { serializeStaffApplication } from "../lib/application-records";

const router: IRouter = Router();
router.use("/staff", intakeGuard, requireAccount, requireStaff);
const pageSize = 20;
const pattern = (value: string) => `%${value.replace(/[\\%_]/g, "\\$&")}%`;
const summaryFields = {
  id: accountsTable.id, email: accountsTable.email, role: accountsTable.role,
  companyName: sql<string>`coalesce(${profilesTable.payload}->>'companyName', '')`,
  contactName: sql<string>`coalesce(${profilesTable.payload}->>'contactName', '')`,
  createdAt: accountsTable.createdAt,
};
const statuses = ["intake_saved", "not_eligible", "withdrawn", "under_review", "awaiting_information", "ready_for_matching", "closed"];

router.get("/staff/applicants", async (req, res): Promise<void> => {
  const parsed = ListStaffApplicantsQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: "Invalid search or page." }); return; }
  const { search, page = 1 } = parsed.data;
  const condition = search ? or(
    ilike(accountsTable.email, pattern(search)),
    ilike(sql`${profilesTable.payload}->>'companyName'`, pattern(search)),
    ilike(sql`${profilesTable.payload}->>'contactName'`, pattern(search)),
  ) : undefined;
  const [items, totals] = await Promise.all([
    db.select(summaryFields).from(accountsTable).leftJoin(profilesTable, eq(profilesTable.accountId, accountsTable.id))
      .where(condition).orderBy(desc(accountsTable.createdAt), accountsTable.id).limit(pageSize).offset((page - 1) * pageSize),
    db.select({ value: count() }).from(accountsTable).leftJoin(profilesTable, eq(profilesTable.accountId, accountsTable.id)).where(condition),
  ]);
  res.json(ListStaffApplicantsResponse.parse({ items, total: totals[0].value, page, pageSize }));
});

router.get("/staff/applicants/:id", async (req, res): Promise<void> => {
  const parsed = GetStaffApplicantParams.safeParse(req.params);
  if (!parsed.success) { res.status(400).json({ error: "Invalid applicant." }); return; }
  const id = parsed.data.id;
  const [applicants, profiles, applications, activity] = await Promise.all([
    db.select(summaryFields).from(accountsTable).leftJoin(profilesTable, eq(profilesTable.accountId, accountsTable.id)).where(eq(accountsTable.id, id)),
    db.select().from(profilesTable).where(eq(profilesTable.accountId, id)),
    db.select().from(applicationsTable).where(eq(applicationsTable.applicantId, id)).orderBy(desc(applicationsTable.createdAt)),
    db.select({ id: auditTable.id, action: auditTable.action, createdAt: auditTable.createdAt })
      .from(auditTable).where(eq(auditTable.accountId, id)).orderBy(desc(auditTable.createdAt)).limit(100),
  ]);
  if (!applicants[0]) { res.status(404).json({ error: "Applicant not found." }); return; }
  const profile = profiles[0];
  res.json(GetStaffApplicantResponse.parse({
    applicant: applicants[0], profile: profile ? { ...profile.payload, updatedAt: profile.updatedAt } : null,
    applications: applications.map(serializeStaffApplication), activity,
  }));
});

router.get("/staff/applications", async (req, res): Promise<void> => {
  const parsed = ListStaffApplicationsQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: "Invalid filters." }); return; }
  const { search, status, page = 1 } = parsed.data;
  if (status && !statuses.includes(status)) { res.status(400).json({ error: "Invalid application status." }); return; }
  const condition = and(
    status ? eq(applicationsTable.status, status) : undefined,
    search ? or(
      ilike(applicationsTable.reference, pattern(search)),
      ilike(sql`${applicationsTable.payload}->>'companyName'`, pattern(search)),
      ilike(sql`${applicationsTable.payload}->>'email'`, pattern(search)),
    ) : undefined,
  );
  const [items, totals] = await Promise.all([
    db.select().from(applicationsTable).where(condition).orderBy(desc(applicationsTable.createdAt), applicationsTable.id)
      .limit(pageSize).offset((page - 1) * pageSize),
    db.select({ value: count() }).from(applicationsTable).where(condition),
  ]);
  res.json(ListStaffApplicationsResponse.parse({
    items: items.map(serializeStaffApplication), total: totals[0].value, page, pageSize,
  }));
});

router.patch("/staff/applications/:id", async (req, res): Promise<void> => {
  const params = UpdateStaffApplicationParams.safeParse(req.params);
  const body = UpdateStaffApplicationBody.safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: "Check the status and notes." }); return; }
  const { account } = accountContext(res);
  const row = await db.transaction(async tx => {
    const [existing] = await tx.select().from(applicationsTable).where(eq(applicationsTable.id, params.data.id)).for("update");
    if (!existing) return null;
    const [saved] = await tx.update(applicationsTable).set({ ...body.data, updatedAt: new Date() })
      .where(eq(applicationsTable.id, existing.id)).returning();
    await tx.insert(auditTable).values({
      id: randomUUID(), actorId: account.id, accountId: existing.applicantId, applicationId: existing.id,
      action: `Staff updated application status from ${existing.status} to ${saved.status} and saved internal notes`,
    });
    return saved;
  });
  if (!row) { res.status(404).json({ error: "Application not found." }); return; }
  res.json(UpdateStaffApplicationResponse.parse(serializeStaffApplication(row)));
});

router.patch("/staff/users/:id/role", async (req, res): Promise<void> => {
  const { account } = accountContext(res);
  if (account.role !== "admin") { res.status(403).json({ error: "Only an administrator may grant or revoke staff access." }); return; }
  const params = UpdateAccountRoleParams.safeParse(req.params);
  const body = UpdateAccountRoleBody.safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: "Invalid role change." }); return; }
  if (params.data.id === account.id) { res.status(400).json({ error: "You cannot change your own administrator role." }); return; }
  const outcome = await db.transaction(async tx => {
    // Serialize privilege changes and re-check the caller within the transaction.
    await tx.execute(sql`select pg_advisory_xact_lock(7804132)`);
    const [actor] = await tx.select().from(accountsTable).where(eq(accountsTable.id, account.id));
    if (actor?.role !== "admin") return "forbidden";
    const [target] = await tx.select().from(accountsTable).where(eq(accountsTable.id, params.data.id));
    if (!target) return "missing";
    await tx.update(accountsTable).set({ role: body.data.role }).where(eq(accountsTable.id, target.id));
    await tx.insert(auditTable).values({
      id: randomUUID(), actorId: account.id, accountId: target.id,
      action: `Administrator changed account role from ${target.role} to ${body.data.role}`,
    });
    return "saved";
  });
  if (outcome === "missing") { res.status(404).json({ error: "Account not found." }); return; }
  if (outcome === "forbidden") { res.status(403).json({ error: "Administrator access is required." }); return; }
  const [summary] = await db.select(summaryFields).from(accountsTable)
    .leftJoin(profilesTable, eq(profilesTable.accountId, accountsTable.id)).where(eq(accountsTable.id, params.data.id));
  res.json(UpdateAccountRoleResponse.parse(summary));
});

router.get("/staff/interests", async (req, res): Promise<void> => {
  const parsed = ListStaffInterestsQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: "Invalid search or page." }); return; }
  const { search, page = 1 } = parsed.data;
  const condition = search ? or(
    ilike(sql`${interestsTable.payload}->>'companyName'`, pattern(search)),
    ilike(sql`${interestsTable.payload}->>'email'`, pattern(search)),
    ilike(interestsTable.kind, pattern(search)),
  ) : undefined;
  const [rows, totals] = await Promise.all([
    db.select().from(interestsTable).where(condition).orderBy(desc(interestsTable.createdAt), interestsTable.id)
      .limit(pageSize).offset((page - 1) * pageSize),
    db.select({ value: count() }).from(interestsTable).where(condition),
  ]);
  res.json(ListStaffInterestsResponse.parse({
    items: rows.map(row => ({ ...row.payload, id: row.id, kind: row.kind, createdAt: row.createdAt })),
    total: totals[0].value, page, pageSize,
  }));
});
export default router;
