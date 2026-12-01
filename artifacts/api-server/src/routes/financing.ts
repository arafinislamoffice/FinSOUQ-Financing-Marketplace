import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db, applicationsTable, interestsTable, type ApplicationRecord } from "@workspace/db";
import {
  ScreenBusinessBody, ScreenBusinessResponse, ListApplicationsResponse,
  CreateApplicationBody, CreateApplicationResponse, UpdateApplicationBody,
  UpdateApplicationParams, UpdateApplicationResponse, DeleteApplicationParams,
  RegisterInterestBody, RegisterInterestResponse,
} from "@workspace/api-zod";
import { evaluateScreening } from "../lib/screening";
import { browserOwner, intakeGuard } from "../middlewares/intake";

const router: IRouter = Router();
router.use(intakeGuard);

const serialize = (row: ApplicationRecord) => ({
  ...row.payload,
  id: row.id, reference: row.reference, status: row.status,
  screening: row.screening, createdAt: row.createdAt.toISOString(),
});

router.post("/screening", (req, res): void => {
  const parsed = ScreenBusinessBody.safeParse(req.body);
  if (!parsed.success || !parsed.data.creditConsent) {
    res.status(400).json({ error: "Answer all ten questions and provide credit-check consent." }); return;
  }
  res.json(ScreenBusinessResponse.parse(evaluateScreening(parsed.data.answers)));
});

router.get("/applications", async (req, res): Promise<void> => {
  const owner = browserOwner(req, res);
  const rows = await db.select().from(applicationsTable)
    .where(eq(applicationsTable.ownerHash, owner))
    .orderBy(desc(applicationsTable.createdAt));
  res.json(ListApplicationsResponse.parse(rows.map(serialize)));
});

router.post("/applications", async (req, res): Promise<void> => {
  const parsed = CreateApplicationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please check the business details, UAE mobile number, financing request, and all ten answers." }); return;
  }
  const data = parsed.data;
  if (!data.creditConsent || !data.termsConsent || !data.companyName.trim()) {
    res.status(400).json({ error: "Company name, credit-check consent and acceptance of terms are required." }); return;
  }
  const ownerHash = browserOwner(req, res);
  const screening = evaluateScreening(data.answers);
  const id = randomUUID();
  const [row] = await db.insert(applicationsTable).values({
    id, ownerHash, reference: `FSQ-${id.slice(0, 8).toUpperCase()}`,
    status: screening.eligible ? "intake_saved" : "not_eligible",
    payload: { ...data, companyName: data.companyName.trim(), email: data.email.toLowerCase().trim() },
    screening,
  }).returning();
  res.status(201).json(CreateApplicationResponse.parse(serialize(row)));
});

router.patch("/applications/:id", async (req, res): Promise<void> => {
  const params = UpdateApplicationParams.safeParse(req.params);
  const parsed = UpdateApplicationBody.safeParse(req.body);
  if (!params.success || !parsed.success || !Object.keys(parsed.data).length) {
    res.status(400).json({ error: "Provide a valid application update." }); return;
  }
  const owner = browserOwner(req, res);
  const condition = and(eq(applicationsTable.id, params.data.id), eq(applicationsTable.ownerHash, owner));
  const updated = await db.transaction(async (tx) => {
    const [existing] = await tx.select().from(applicationsTable).where(condition).for("update");
    if (!existing) return null;
    const { status, documentsReady } = parsed.data;
    const [row] = await tx.update(applicationsTable).set({
      ...(status ? { status } : {}),
      ...(documentsReady ? { payload: { ...existing.payload, documentsReady } } : {}),
    }).where(condition).returning();
    return row;
  });
  if (!updated) { res.status(404).json({ error: "Application not found in this browser." }); return; }
  res.json(UpdateApplicationResponse.parse(serialize(updated)));
});

router.delete("/applications/:id", async (req, res): Promise<void> => {
  const parsed = DeleteApplicationParams.safeParse(req.params);
  if (!parsed.success) { res.status(400).json({ error: "Invalid application." }); return; }
  const owner = browserOwner(req, res);
  const rows = await db.delete(applicationsTable).where(and(
    eq(applicationsTable.id, parsed.data.id), eq(applicationsTable.ownerHash, owner),
  )).returning({ id: applicationsTable.id });
  if (!rows.length) { res.status(404).json({ error: "Application not found in this browser." }); return; }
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
