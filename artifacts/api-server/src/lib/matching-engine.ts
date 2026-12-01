import { createHash } from "node:crypto";
import type {
  ApplicationRecord, FinancierDefinition, FinancierRecord, MatchingChecklistRecord,
  MatchingRule, ReferralMatchSnapshot, SavedChecklistAnswer,
} from "@workspace/db";

export class MatchingError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export type Question = {
  key: string; label: string; answerType: MatchingRule["answerType"]; options: string[]; product: string;
};
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const numeric = (value: string) => value.trim() !== "" &&
  /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(value.trim()) &&
  Number.isFinite(Number(value)) && Math.abs(Number(value)) <= 1e15;

export function validateDefinition(input: FinancierDefinition & { active: boolean }): void {
  if (!input.name.trim()) throw new MatchingError(400, "Enter a financier name.");
  if (input.website) {
    try {
      const url = new URL(input.website);
      if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) throw new Error();
    } catch { throw new MatchingError(400, "Use a valid http(s) website without credentials, or leave it empty."); }
  }
  const validateRules = (rules: MatchingRule[]) => {
    if (new Set(rules.map(r => r.id)).size !== rules.length) throw new MatchingError(400, "Checklist rule IDs must be unique.");
    for (const rule of rules) {
      if (!rule.id.trim() || !rule.label.trim()) throw new MatchingError(400, "Every checklist item needs an ID and a question.");
      const choices = new Set(rule.options);
      if (rule.answerType === "boolean") {
        if (rule.operator !== "equals" || !["true", "false"].includes(rule.expectedValue)) {
          throw new MatchingError(400, "Yes/no questions require an equals rule and a true/false passing answer.");
        }
      } else if (rule.answerType === "number") {
        if (!["equals", "at_least", "at_most"].includes(rule.operator) || !numeric(rule.expectedValue)) {
          throw new MatchingError(400, "Numeric questions need a valid numeric threshold and numeric comparison.");
        }
      } else if (choices.size < 2 || choices.size !== rule.options.length || rule.options.some(v => !v.trim())) {
        throw new MatchingError(400, "Choice questions need at least two distinct, non-blank options.");
      } else if (rule.operator === "equals") {
        if (!choices.has(rule.expectedValue)) throw new MatchingError(400, "The passing answer must be one of the listed options.");
      } else if (rule.operator === "one_of") {
        if (!rule.expectedValues.length || rule.expectedValues.some(v => !choices.has(v))) {
          throw new MatchingError(400, "Choose at least one passing option from the question's options.");
        }
      } else throw new MatchingError(400, "Choice questions support equals or one-of comparisons.");
    }
  };
  validateRules(input.prequalificationRules);
  if (new Set(input.facilities.map(f => f.id)).size !== input.facilities.length) {
    throw new MatchingError(400, "Facility IDs must be unique within a financier.");
  }
  for (const facility of input.facilities) {
    if (!facility.id.trim() || !facility.name.trim() || facility.minAmount > facility.maxAmount || facility.minTenorMonths > facility.maxTenorMonths) {
      throw new MatchingError(400, "Check facility names, amount limits and tenor limits.");
    }
    validateRules(facility.rules);
    if (input.active && facility.active && !facility.rules.length) {
      throw new MatchingError(400, "Every active facility needs a product-specific checklist before publication.");
    }
  }
  if (input.active && (!input.prequalificationRules.length || !input.facilities.some(f => f.active))) {
    throw new MatchingError(400, "An active financier needs a pre-qualification checklist and at least one active facility.");
  }
}

export const questionFor = (rule: MatchingRule, product = ""): Question => ({
  key: digest([product ? "facility" : "prequalification", product, rule.label.trim().replace(/\s+/g, " ").toLowerCase(), rule.answerType, [...rule.options].sort()]),
  label: rule.label, answerType: rule.answerType, options: rule.options, product,
});
export function validAnswer(question: Question, value: string | undefined): value is string {
  if (value === undefined) return false;
  if (question.answerType === "boolean") return value === "true" || value === "false";
  if (question.answerType === "number") return numeric(value);
  return question.options.includes(value);
}
export function rulePasses(rule: MatchingRule, value: string | undefined): boolean {
  if (!validAnswer(questionFor(rule), value)) return false;
  if (rule.operator === "at_least") return Number(value) >= Number(rule.expectedValue);
  if (rule.operator === "at_most") return Number(value) <= Number(rule.expectedValue);
  if (rule.operator === "one_of") return rule.expectedValues.includes(value);
  return rule.answerType === "number" ? Number(value) === Number(rule.expectedValue) : value === rule.expectedValue;
}

export function buildConfiguration(application: ApplicationRecord, financiers: FinancierRecord[]) {
  const products = Array.isArray(application.payload.products) ? application.payload.products : [];
  const candidates = financiers.filter(f => f.active).map(f => ({
    financier: f, facilities: f.definition.facilities.filter(p => p.active && products.includes(p.product)),
  })).filter(f => f.facilities.length);
  const pre = new Map<string, Question>(), facility = new Map<string, Question>();
  for (const candidate of candidates) {
    for (const rule of candidate.financier.definition.prequalificationRules) {
      const q = questionFor(rule); pre.set(q.key, q);
    }
    for (const program of candidate.facilities) for (const rule of program.rules) {
      const q = questionFor(rule, program.product); facility.set(q.key, q);
    }
  }
  const configurationToken = digest({
    applicationId: application.id, products, amount: application.payload.amount, tenor: application.payload.tenorMonths,
    revisions: candidates.map(c => [c.financier.id, c.financier.revision]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
  });
  return { candidates, configurationToken, prequalificationQuestions: [...pre.values()], facilityQuestions: [...facility.values()] };
}
export type MatchingConfiguration = ReturnType<typeof buildConfiguration>;

export function checklistView(application: ApplicationRecord, config: MatchingConfiguration, saved?: MatchingChecklistRecord) {
  const questions = [...config.prequalificationQuestions, ...config.facilityQuestions];
  const map = new Map(questions.map(q => [q.key, q]));
  const savedAnswers = (saved?.answers ?? []).filter(a => map.has(a.key) && validAnswer(map.get(a.key)!, a.value));
  const values = new Map(savedAnswers.map(a => [a.key, a.value]));
  const same = saved?.configurationToken === config.configurationToken;
  const prequalificationComplete = !!(same && saved?.prequalificationComplete &&
    config.prequalificationQuestions.length && config.prequalificationQuestions.every(q => validAnswer(q, values.get(q.key))));
  const facilityComplete = !!(prequalificationComplete && saved?.facilityComplete &&
    config.facilityQuestions.length && config.facilityQuestions.every(q => validAnswer(q, values.get(q.key))));
  return {
    applicationId: application.id, configurationToken: config.configurationToken,
    prequalificationQuestions: config.prequalificationQuestions, facilityQuestions: config.facilityQuestions,
    savedAnswers, prequalificationComplete, facilityComplete,
    availableFacilityCount: config.candidates.reduce((n, c) => n + c.facilities.length, 0),
  };
}

export function evaluateMatches(application: ApplicationRecord, config: MatchingConfiguration, answers: SavedChecklistAnswer[]): ReferralMatchSnapshot[] {
  const values = new Map(answers.map(a => [a.key, a.value]));
  const amount = Number(application.payload.amount), tenor = Number(application.payload.tenorMonths);
  if (!Number.isFinite(amount) || !Number.isFinite(tenor)) throw new MatchingError(400, "This application needs a valid facility amount and tenor.");
  const matches: ReferralMatchSnapshot[] = [];
  for (const { financier, facilities } of config.candidates) {
    const d = financier.definition;
    // Empty checklists must never accidentally match, including malformed legacy definitions.
    if (!d.prequalificationRules.length || !d.prequalificationRules.every(r => rulePasses(r, values.get(questionFor(r).key)))) continue;
    for (const f of facilities) {
      if (!f.rules.length || amount < f.minAmount || amount > f.maxAmount || tenor < f.minTenorMonths || tenor > f.maxTenorMonths) continue;
      if (!f.rules.every(r => rulePasses(r, values.get(questionFor(r, f.product).key)))) continue;
      matches.push({
        financierId: financier.id, facilityId: f.id, financierName: d.name, type: d.type,
        description: d.description, website: d.website, contactName: d.contactName, contactEmail: d.contactEmail,
        phone: d.phone, licenceReference: d.licenceReference, facilityName: f.name, product: f.product, revision: financier.revision,
      });
    }
  }
  return matches.sort((a, b) => a.financierName.localeCompare(b.financierName) || a.facilityName.localeCompare(b.facilityName));
}
