import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db, applicationsTable, matchingChecklistsTable, referralsTable, type SavedChecklistAnswer } from "@workspace/db";
import {
  GetMatchingChecklistResponse, SaveMatchingChecklistBody, SaveMatchingChecklistResponse, GetApplicationMatchesResponse,
  RequestForwardingBody, RequestForwardingResponse, ListApplicationReferralsResponse,
} from "@workspace/api-zod";
import { accountContext, requireAccount } from "../middlewares/account";
import { checklistView, evaluateMatches, MatchingError, questionFor, validAnswer } from "../lib/matching-engine";
import { auditMatching, loadMatching, matchingHandler, ownedApplication, serializeReferral } from "../lib/matching-records";
import { serializeApplication } from "../lib/application-records";

const router: IRouter = Router();
router.get("/applications/:id/matching", requireAccount, matchingHandler(async (req, res) => {
  const data = await db.transaction(async tx => (await loadMatching(tx, String(req.params.id), accountContext(res).account.id)).view);
  res.json(GetMatchingChecklistResponse.parse(data));
}));
router.put("/applications/:id/matching", requireAccount, matchingHandler(async (req, res) => {
  const parsed = SaveMatchingChecklistBody.safeParse(req.body);
  if (!parsed.success) throw new MatchingError(400, "Provide the checklist stage, current configuration and valid responses.");
  const data = parsed.data;
  const result = await db.transaction(async tx => {
    const { application, config, saved, view } = await loadMatching(tx, String(req.params.id), accountContext(res).account.id);
    if (data.configurationToken !== config.configurationToken) throw new MatchingError(409, "Financier criteria changed. Reload the checklists and review your responses.");
    if (!view.availableFacilityCount) throw new MatchingError(409, "No active facilities are currently configured for the requested products.");
    if (data.stage === "facility" && !view.prequalificationComplete) throw new MatchingError(409, "Complete and save pre-qualification before the facility checklist.");
    const questions = data.stage === "prequalification" ? config.prequalificationQuestions : config.facilityQuestions;
    const submitted = new Map(data.answers.map(a => [a.key, a.value]));
    if (submitted.size !== data.answers.length || submitted.size !== questions.length ||
      questions.some(q => !validAnswer(q, submitted.get(q.key)))) {
      throw new MatchingError(400, "Answer every question in this stage with a valid response; unknown or duplicate responses are not accepted.");
    }
    const combined = new Map(view.savedAnswers.map(a => [a.key, a.value]));
    for (const answer of data.answers) combined.set(answer.key, answer.value);
    const values = {
      configurationToken: config.configurationToken, answers: [...combined].map(([key, value]) => ({ key, value })),
      prequalificationComplete: true, facilityComplete: data.stage === "facility", updatedAt: new Date(),
    };
    const [row] = await tx.insert(matchingChecklistsTable).values({ applicationId: application.id, ...values })
      .onConflictDoUpdate({ target: matchingChecklistsTable.applicationId, set: values }).returning();
    await auditMatching(tx, accountContext(res).account.id, `Applicant saved ${data.stage} matching checklist`, application);
    return checklistView(application, config, row ?? saved);
  });
  res.json(SaveMatchingChecklistResponse.parse(result));
}));
router.get("/applications/:id/matches", requireAccount, matchingHandler(async (req, res) => {
  const result = await db.transaction(async tx => {
    const { application, config, view } = await loadMatching(tx, String(req.params.id), accountContext(res).account.id);
    if (!view.prequalificationComplete || !view.facilityComplete) throw new MatchingError(409, "Complete both current checklists before viewing matched financiers.");
    const matches = evaluateMatches(application, config, view.savedAnswers);
    return {
      configurationToken: config.configurationToken, matches, evaluatedAt: new Date().toISOString(),
      message: matches.length
        ? "These facilities meet the saved criteria based on your answers. This is not credit approval. Choose where FinSOUQ staff may forward your request."
        : "No configured financier currently meets all your answers, requested product, amount and tenor. This is not a credit decision.",
    };
  });
  res.json(GetApplicationMatchesResponse.parse(result));
}));
router.get("/applications/:id/referrals", requireAccount, matchingHandler(async (req, res) => {
  const rows = await db.transaction(async tx => {
    await ownedApplication(tx, String(req.params.id), accountContext(res).account.id, true);
    return tx.select().from(referralsTable).where(eq(referralsTable.applicationId, String(req.params.id))).orderBy(desc(referralsTable.createdAt));
  });
  res.json(ListApplicationReferralsResponse.parse(rows.map(serializeReferral)));
}));
router.post("/applications/:id/referrals", requireAccount, matchingHandler(async (req, res) => {
  const parsed = RequestForwardingBody.safeParse(req.body);
  if (!parsed.success || !parsed.data.consent) throw new MatchingError(400, "Choose matched facilities and explicitly consent to staff forwarding your application.");
  const data = parsed.data;
  const actor = accountContext(res).account;
  const result = await db.transaction(async tx => {
    const { application, config, view } = await loadMatching(tx, String(req.params.id), actor.id);
    if (data.configurationToken !== config.configurationToken || !view.prequalificationComplete || !view.facilityComplete) {
      throw new MatchingError(409, "The checklists or financier criteria changed. Review both stages and refresh your matches before requesting forwarding.");
    }
    const matches = evaluateMatches(application, config, view.savedAnswers);
    const selected = new Set(data.selections.map(s => JSON.stringify([s.financierId, s.facilityId])));
    if (selected.size !== data.selections.length || data.selections.some(s => !matches.some(m => m.financierId === s.financierId && m.facilityId === s.facilityId))) {
      throw new MatchingError(400, "Every selected facility must be one of your current matched facilities.");
    }
    const now = new Date();
    const rows = [];
    for (const selection of data.selections) {
      const condition = and(eq(referralsTable.applicationId, application.id), eq(referralsTable.financierId, selection.financierId), eq(referralsTable.facilityId, selection.facilityId));
      const [existing] = await tx.select().from(referralsTable).where(condition);
      // Retry-safe: do not duplicate referral, consent event or staff queue entry.
      if (existing) { rows.push(existing); continue; }
      const match = matches.find(m => m.financierId === selection.financierId && m.facilityId === selection.facilityId)!;
      const candidate = config.candidates.find(c => c.financier.id === match.financierId)!;
      const facility = candidate.facilities.find(f => f.id === match.facilityId)!;
      const relevantQuestions = [
        ...candidate.financier.definition.prequalificationRules.map(r => questionFor(r)),
        ...facility.rules.map(r => questionFor(r, facility.product)),
      ].filter((q, index, questions) => questions.findIndex(other => other.key === q.key) === index);
      const questionKeys = new Set(relevantQuestions.map(q => q.key));
      const answers: SavedChecklistAnswer[] = view.savedAnswers.filter(a => questionKeys.has(a.key));
      const [row] = await tx.insert(referralsTable).values({
        id: randomUUID(), applicationId: application.id, financierId: match.financierId, facilityId: match.facilityId,
        snapshot: {
          application: serializeApplication(application), answers, financier: match, consentedAt: now.toISOString(),
          questions: relevantQuestions,
          criteria: { prequalificationRules: candidate.financier.definition.prequalificationRules, facility },
        },
        events: [{
          id: randomUUID(), status: "queued", message: "You authorized FinSOUQ staff to forward this request. It has not been sent yet.",
          internalNote: "", actorId: actor.id, createdAt: now.toISOString(),
        }],
      }).returning();
      rows.push(row);
      await auditMatching(tx, actor.id, `Applicant consented to staff forwarding referral ${row.id}`, application);
    }
    await tx.update(applicationsTable).set({ updatedAt: now }).where(eq(applicationsTable.id, application.id));
    return rows;
  });
  res.status(201).json(RequestForwardingResponse.parse(result.map(serializeReferral)));
}));
export default router;
