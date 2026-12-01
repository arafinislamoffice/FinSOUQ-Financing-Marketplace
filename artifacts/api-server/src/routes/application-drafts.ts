import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db, applicationDraftsTable as drafts, type ApplicationDraftRecord } from "@workspace/db";
import {
  CreateApplicationDraftBody, UpdateApplicationDraftBody, GetApplicationDraftParams,
  GetApplicationDraftResponse, ListApplicationDraftsResponse,
} from "@workspace/api-zod";
import { requireAccount, accountContext } from "../middlewares/account";

export const serializeDraft = (row: ApplicationDraftRecord) => GetApplicationDraftResponse.parse({
  id: row.id, data: row.payload, createdAt: row.createdAt, updatedAt: row.updatedAt,
});
const router: IRouter = Router();
router.use("/application-drafts", requireAccount);
router.use("/application-drafts", (req, res, next) => {
  const expectedAccount = req.get("X-Draft-Account");
  if (expectedAccount !== undefined && expectedAccount !== accountContext(res).account.id) {
    res.status(403).json({ error: "Your account changed. Return to the original account before saving these edits." });
    return;
  }
  next();
});

router.get("/application-drafts", async (_req, res): Promise<void> => {
  const { account } = accountContext(res);
  const rows = await db.select().from(drafts).where(eq(drafts.applicantId, account.id)).orderBy(desc(drafts.updatedAt));
  res.json(ListApplicationDraftsResponse.parse(rows.map(serializeDraft)));
});

router.post("/application-drafts", async (req, res): Promise<void> => {
  const parsed = CreateApplicationDraftBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Invalid draft fields." }); return; }
  const { account } = accountContext(res);
  const key = req.get("Idempotency-Key");
  if (key !== undefined && !GetApplicationDraftParams.safeParse({ id: key }).success) {
    res.status(400).json({ error: "Invalid draft save key." }); return;
  }
  // Reusing the draft primary key makes a retry atomic, including concurrent
  // retries after a lost response. Never update an existing row here.
  const id = key ?? randomUUID();
  const [row] = await db.insert(drafts).values({
    id, applicantId: account.id, payload: parsed.data,
  }).onConflictDoNothing({ target: drafts.id }).returning();
  const existing = row ?? (await db.select().from(drafts).where(and(eq(drafts.id, id), eq(drafts.applicantId, account.id))))[0];
  if (!existing) { res.status(409).json({ error: "This save key cannot be reused. Reopen your application." }); return; }
  res.status(201).json(serializeDraft(existing));
});

router.get("/application-drafts/:id", async (req, res): Promise<void> => {
  const params = GetApplicationDraftParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "Invalid draft." }); return; }
  const { account } = accountContext(res);
  const [row] = await db.select().from(drafts).where(and(eq(drafts.id, params.data.id), eq(drafts.applicantId, account.id)));
  if (!row) { res.status(404).json({ error: "Draft not found in your account." }); return; }
  res.json(serializeDraft(row));
});

router.put("/application-drafts/:id", async (req, res): Promise<void> => {
  const params = GetApplicationDraftParams.safeParse(req.params);
  const parsed = UpdateApplicationDraftBody.safeParse(req.body);
  if (!params.success || !parsed.success) { res.status(400).json({ error: "Invalid draft update." }); return; }
  const { account } = accountContext(res);
  const condition = and(eq(drafts.id, params.data.id), eq(drafts.applicantId, account.id));
  const result = await db.transaction(async tx => {
    const [existing] = await tx.select().from(drafts).where(condition).for("update");
    if (!existing) return null;
    if (existing.updatedAt.toISOString() !== new Date(parsed.data.updatedAt).toISOString()) return "conflict";
    const [row] = await tx.update(drafts).set({
      payload: parsed.data.data, updatedAt: new Date(Math.max(Date.now(), existing.updatedAt.getTime() + 1)),
    }).where(condition).returning();
    return row;
  });
  if (!result) { res.status(404).json({ error: "Draft not found in your account." }); return; }
  if (result === "conflict") { res.status(409).json({ error: "This draft changed on another device. Reload to see the latest saved version before editing." }); return; }
  res.json(serializeDraft(result));
});

router.delete("/application-drafts/:id", async (req, res): Promise<void> => {
  const params = GetApplicationDraftParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "Invalid draft." }); return; }
  const { account } = accountContext(res);
  const rows = await db.delete(drafts).where(and(eq(drafts.id, params.data.id), eq(drafts.applicantId, account.id))).returning({ id: drafts.id });
  if (!rows.length) { res.status(404).json({ error: "Draft not found in your account." }); return; }
  res.sendStatus(204);
});

export default router;
