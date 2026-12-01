import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import { and, count, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, applicationsTable, profilesTable, auditTable } from "@workspace/db";
import {
  GetCurrentAccountResponse, SaveProfileBody, SaveProfileResponse,
  ClaimBrowserApplicationsResponse,
} from "@workspace/api-zod";
import { requireAccount, accountContext } from "../middlewares/account";
import { browserOwner, intakeGuard } from "../middlewares/intake";

const router: IRouter = Router();
router.use(intakeGuard);

const legacyMatch = (owner: string, emails: string[]) => and(
  eq(applicationsTable.ownerHash, owner),
  isNull(applicationsTable.applicantId),
  inArray(sql<string>`lower(trim(${applicationsTable.payload}->>'email'))`, emails),
);

router.get("/me", requireAccount, async (req, res): Promise<void> => {
  const { account, verifiedEmails } = accountContext(res);
  const owner = browserOwner(req, res);
  const [profileRows, recovered] = await Promise.all([
    db.select().from(profilesTable).where(eq(profilesTable.accountId, account.id)),
    db.select({ value: count() }).from(applicationsTable).where(legacyMatch(owner, verifiedEmails)),
  ]);
  const profile = profileRows[0];
  res.json(GetCurrentAccountResponse.parse({
    id: account.id, email: account.email, role: account.role,
    profile: profile ? { ...profile.payload, updatedAt: profile.updatedAt.toISOString() } : null,
    recoverableApplications: recovered[0].value,
  }));
});

router.put("/profile", requireAccount, async (req, res): Promise<void> => {
  const parsed = SaveProfileBody.safeParse(req.body);
  if (!parsed.success || !parsed.data.companyName.trim() || !parsed.data.contactName.trim()) {
    res.status(400).json({ error: "Check the required profile fields and UAE mobile number." }); return;
  }
  const { account } = accountContext(res);
  const now = new Date();
  const payload = {
    ...parsed.data, companyName: parsed.data.companyName.trim(),
    contactName: parsed.data.contactName.trim(), email: parsed.data.email.trim().toLowerCase(),
  };
  const row = await db.transaction(async tx => {
    const [saved] = await tx.insert(profilesTable).values({ accountId: account.id, payload, updatedAt: now })
      .onConflictDoUpdate({ target: profilesTable.accountId, set: { payload, updatedAt: now } }).returning();
    await tx.insert(auditTable).values({
      id: randomUUID(), actorId: account.id, accountId: account.id, action: "Applicant profile saved",
    });
    return saved;
  });
  res.json(SaveProfileResponse.parse({ ...row.payload, updatedAt: row.updatedAt.toISOString() }));
});

router.post("/applications/claim", requireAccount, async (req, res): Promise<void> => {
  const { account, verifiedEmails } = accountContext(res);
  const owner = browserOwner(req, res);
  const claimed = await db.transaction(async tx => {
    const rows = await tx.update(applicationsTable).set({ applicantId: account.id, updatedAt: new Date() })
      .where(legacyMatch(owner, verifiedEmails)).returning({ id: applicationsTable.id });
    if (rows.length) {
      await tx.insert(auditTable).values(rows.map(row => ({
        id: randomUUID(), actorId: account.id, accountId: account.id, applicationId: row.id,
        action: "Previous browser application linked after verified account email match",
      })));
    }
    return rows.length;
  });
  res.json(ClaimBrowserApplicationsResponse.parse({ claimed }));
});
export default router;
