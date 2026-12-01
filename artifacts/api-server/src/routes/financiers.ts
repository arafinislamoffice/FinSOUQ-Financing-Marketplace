import { randomUUID } from "node:crypto";
import { Router, type IRouter, type RequestHandler } from "express";
import { desc, eq } from "drizzle-orm";
import { db, financiersTable } from "@workspace/db";
import { CreateFinancierBody, CreateFinancierResponse, ListFinanciersResponse, SaveFinancierBody, SaveFinancierResponse } from "@workspace/api-zod";
import { accountContext, requireAccount, requireStaff } from "../middlewares/account";
import { MatchingError, validateDefinition } from "../lib/matching-engine";
import { auditMatching, lockConfiguration, matchingHandler } from "../lib/matching-records";

const router: IRouter = Router();
const requireAdmin: RequestHandler = (_req, res, next) => {
  if (accountContext(res).account.role !== "admin") { res.status(403).json({ error: "Only administrators may manage financier profiles and checklists." }); return; }
  next();
};
const serialize = (row: typeof financiersTable.$inferSelect) => ({
  ...row.definition, id: row.id, active: row.active, revision: row.revision, updatedAt: row.updatedAt.toISOString(),
});
router.get("/admin/financiers", requireAccount, requireStaff, requireAdmin, matchingHandler(async (_req, res) => {
  const rows = await db.select().from(financiersTable).orderBy(desc(financiersTable.updatedAt));
  res.json(ListFinanciersResponse.parse(rows.map(serialize)));
}));
router.post("/admin/financiers", requireAccount, requireStaff, requireAdmin, matchingHandler(async (req, res) => {
  const parsed = CreateFinancierBody.safeParse(req.body);
  if (!parsed.success) throw new MatchingError(400, "Check the financier details, checklist items and facility ranges.");
  validateDefinition(parsed.data);
  const { active, revision: _revision, ...definition } = parsed.data;
  const row = await db.transaction(async tx => {
    await lockConfiguration(tx, true);
    const [saved] = await tx.insert(financiersTable).values({ id: randomUUID(), active, definition }).returning();
    await auditMatching(tx, accountContext(res).account.id, `Administrator created financier ${saved.id}`);
    return saved;
  });
  res.status(201).json(CreateFinancierResponse.parse(serialize(row)));
}));
router.put("/admin/financiers/:id", requireAccount, requireStaff, requireAdmin, matchingHandler(async (req, res) => {
  const parsed = SaveFinancierBody.safeParse(req.body);
  if (!parsed.success) throw new MatchingError(400, "Check the financier details, checklist items and facility ranges.");
  validateDefinition(parsed.data);
  const { active, revision, ...definition } = parsed.data;
  const row = await db.transaction(async tx => {
    await lockConfiguration(tx, true);
    const [existing] = await tx.select().from(financiersTable).where(eq(financiersTable.id, String(req.params.id))).for("update");
    if (!existing) throw new MatchingError(404, "Financier not found.");
    if (existing.revision !== revision) throw new MatchingError(409, "Another administrator changed this financier. Reload the latest profile before saving again.");
    const [saved] = await tx.update(financiersTable).set({
      active, definition, revision: revision + 1, updatedAt: new Date(),
    }).where(eq(financiersTable.id, existing.id)).returning();
    await auditMatching(tx, accountContext(res).account.id, `Administrator updated financier ${saved.id} to revision ${saved.revision}`);
    return saved;
  });
  res.json(SaveFinancierResponse.parse(serialize(row)));
}));
export default router;
