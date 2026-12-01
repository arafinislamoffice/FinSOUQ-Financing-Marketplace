import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import { desc, eq } from "drizzle-orm";
import { advantageRequestsTable, db } from "@workspace/db";
import {
  CreateAdvantageRequestBody, CreateAdvantageRequestResponse, ListAdvantageRequestsResponse,
  ListStaffAdvantageRequestsResponse, UpdateAdvantageRequestBody, UpdateAdvantageRequestResponse,
} from "@workspace/api-zod";
import { accountContext, requireAccount, requireStaff } from "../middlewares/account";
import { auditMatching, matchingHandler } from "../lib/matching-records";
import { MatchingError } from "../lib/matching-engine";

const router: IRouter = Router();
const serialize = (r: typeof advantageRequestsTable.$inferSelect) => ({ ...r, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString() });
router.get("/advantage-requests", requireAccount, matchingHandler(async (_req, res) => {
  const rows = await db.select().from(advantageRequestsTable).where(eq(advantageRequestsTable.accountId, accountContext(res).account.id)).orderBy(desc(advantageRequestsTable.createdAt));
  res.json(ListAdvantageRequestsResponse.parse(rows.map(serialize)));
}));
router.post("/advantage-requests", requireAccount, matchingHandler(async (req, res) => {
  const parsed = CreateAdvantageRequestBody.safeParse(req.body);
  if (!parsed.success || !parsed.data.consent) throw new MatchingError(400, "Consent to contact about the separate Advantage service is required.");
  const { account } = accountContext(res);
  const row = await db.transaction(async tx => {
    const [saved] = await tx.insert(advantageRequestsTable).values({
      id: randomUUID(), accountId: account.id, email: account.email, message: parsed.data.message.trim(),
    }).returning();
    await auditMatching(tx, account.id, `Applicant requested independent Advantage service ${saved.id}`);
    return saved;
  });
  res.status(201).json(CreateAdvantageRequestResponse.parse(serialize(row)));
}));
router.get("/staff/advantage-requests", requireAccount, requireStaff, matchingHandler(async (_req, res) => {
  const rows = await db.select().from(advantageRequestsTable).orderBy(desc(advantageRequestsTable.updatedAt));
  res.json(ListStaffAdvantageRequestsResponse.parse(rows.map(serialize)));
}));
router.patch("/staff/advantage-requests/:id", requireAccount, requireStaff, matchingHandler(async (req, res) => {
  const parsed = UpdateAdvantageRequestBody.safeParse(req.body);
  if (!parsed.success) throw new MatchingError(400, "Check the independent service status and applicant update.");
  const result = await db.transaction(async tx => {
    const [row] = await tx.update(advantageRequestsTable).set({
      ...parsed.data, updatedAt: new Date(),
    }).where(eq(advantageRequestsTable.id, String(req.params.id))).returning();
    if (!row) throw new MatchingError(404, "Advantage request not found.");
    await auditMatching(tx, accountContext(res).account.id, `Staff updated independent Advantage service ${row.id}`);
    return row;
  });
  res.json(UpdateAdvantageRequestResponse.parse(serialize(result)));
}));
export default router;
