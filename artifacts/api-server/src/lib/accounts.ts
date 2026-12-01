import { createHash, randomUUID } from "node:crypto";
import { clerkClient } from "@clerk/express";
import { eq } from "drizzle-orm";
import { db, accountsTable, adminGrantsTable, auditTable } from "@workspace/db";
import { logger } from "./logger";

type Identity = { id: string; email: string; verifiedEmails: string[] };

export async function getVerifiedIdentity(userId: string): Promise<Identity | null> {
  const user = await clerkClient.users.getUser(userId);
  const verified = user.emailAddresses.filter(email => email.verification?.status === "verified");
  const primary = verified.find(email => email.id === user.primaryEmailAddressId) ?? verified[0];
  if (!primary) return null;
  return {
    id: user.id,
    email: primary.emailAddress.toLowerCase(),
    verifiedEmails: verified.map(email => email.emailAddress.toLowerCase()),
  };
}

export async function provisionAccount(identity: Identity) {
  await db.insert(accountsTable).values({ id: identity.id, email: identity.email })
    .onConflictDoUpdate({
      target: accountsTable.id,
      set: { email: identity.email, lastSeenAt: new Date() },
    });
  const configured = process.env.FINSOUQ_INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  if (configured && identity.verifiedEmails.includes(configured)) {
    // A consumed grant never restores revoked privileges.
    await db.transaction(async tx => {
      const grants = await tx.insert(adminGrantsTable).values({
        identifierHash: createHash("sha256").update(configured).digest("hex"),
        accountId: identity.id,
      }).onConflictDoNothing().returning();
      if (grants.length) {
        await tx.update(accountsTable).set({ role: "admin" }).where(eq(accountsTable.id, identity.id));
        await tx.insert(auditTable).values({
          id: randomUUID(), actorId: identity.id, accountId: identity.id,
          action: "Initial administrator access granted after verified email match",
        });
      }
    });
  }
  const [account] = await db.select().from(accountsTable).where(eq(accountsTable.id, identity.id));
  return account;
}

export async function seedInitialAdministrator() {
  const email = process.env.FINSOUQ_INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  if (!email) return;
  const users = await clerkClient.users.getUserList({ emailAddress: [email], limit: 10 });
  for (const user of users.data) {
    const identity = await getVerifiedIdentity(user.id);
    if (identity?.verifiedEmails.includes(email)) await provisionAccount(identity);
  }
  logger.info("Initial administrator setup checked; only verified configured accounts are eligible");
}
