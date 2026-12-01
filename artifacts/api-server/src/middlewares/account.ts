import { getAuth } from "@clerk/express";
import type { RequestHandler, Response } from "express";
import type { AccountRecord } from "@workspace/db";
import { getVerifiedIdentity, provisionAccount } from "../lib/accounts";

export type AccountContext = { account: AccountRecord; verifiedEmails: string[] };
export const accountContext = (res: Response) => res.locals.accountContext as AccountContext;

export const requireAccount: RequestHandler = async (req, res, next) => {
  const userId = getAuth(req).userId;
  if (!userId) { res.status(401).json({ error: "Sign in to access your saved profile and applications." }); return; }
  const identity = await getVerifiedIdentity(userId);
  if (!identity) { res.status(403).json({ error: "Verify your account email to continue." }); return; }
  const account = await provisionAccount(identity);
  res.locals.accountContext = { account, verifiedEmails: identity.verifiedEmails } satisfies AccountContext;
  next();
};

export const requireStaff: RequestHandler = (_req, res, next) => {
  const { account } = accountContext(res);
  if (account.role !== "staff" && account.role !== "admin") {
    res.status(403).json({ error: "This area is restricted to authorized staff." }); return;
  }
  next();
};
