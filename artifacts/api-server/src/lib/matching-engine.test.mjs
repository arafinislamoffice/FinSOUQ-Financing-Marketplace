import assert from "node:assert/strict";
import { test } from "node:test";
import { buildConfiguration, checklistView, evaluateMatches, questionFor, rulePasses, validateDefinition, validAnswer } from "./matching-engine.ts";

const rule = (changes = {}) => ({
  id: "licensed", label: "Does your business have a valid licence?",
  answerType: "boolean", options: [], operator: "equals", expectedValue: "true", expectedValues: [], ...changes,
});
const facility = (changes = {}) => ({
  id: "working-capital", name: "Working capital", product: "SME Financing", active: true,
  minAmount: 100000, maxAmount: 500000, minTenorMonths: 6, maxTenorMonths: 36,
  rules: [rule({ id: "turnover", label: "Annual turnover in AED", answerType: "number", operator: "at_least", expectedValue: "1000000" })], ...changes,
});
const financier = (changes = {}) => ({
  id: "test-financier", active: true, revision: 1, createdAt: new Date(), updatedAt: new Date(),
  definition: {
    name: "Fixture financier", type: "bank", description: "Test data only", website: "https://example.com",
    contactName: "Finance team", contactEmail: "test@example.com", phone: "", licenceReference: "",
    prequalificationRules: [rule()], facilities: [facility()],
  }, ...changes,
});
const application = (payload = {}) => ({
  id: "test-application", applicantId: "owner", status: "not_eligible",
  payload: { products: ["SME Financing"], amount: 100000, tenorMonths: 6, ...payload },
});
const answerAll = (config, pre = "true", amount = "1000000") => [
  ...config.prequalificationQuestions.map(q => ({ key: q.key, value: pre })),
  ...config.facilityQuestions.map(q => ({ key: q.key, value: amount })),
];
const currentSaved = (config) => ({
  applicationId: "test-application", configurationToken: config.configurationToken,
  answers: answerAll(config), prequalificationComplete: true, facilityComplete: true,
});

test("both financier pre-qualification and facility rules must pass", () => {
  const app = application(), config = buildConfiguration(app, [financier()]);
  assert.equal(evaluateMatches(app, config, answerAll(config)).length, 1);
  assert.equal(evaluateMatches(app, config, answerAll(config, "false")).length, 0);
  assert.equal(evaluateMatches(app, config, answerAll(config, "true", "999999")).length, 0);
  assert.equal(evaluateMatches(app, config, []).length, 0);
});
test("product, amount and tenor bounds are enforced inclusively", () => {
  for (const changes of [{ amount: 100000 }, { amount: 500000 }, { tenorMonths: 36 }]) {
    const app = application(changes), config = buildConfiguration(app, [financier()]);
    assert.equal(evaluateMatches(app, config, answerAll(config)).length, 1);
  }
  for (const changes of [{ amount: 99999 }, { amount: 500001 }, { tenorMonths: 5 }, { tenorMonths: 37 }, { products: ["Leasing"] }]) {
    const app = application(changes), config = buildConfiguration(app, [financier()]);
    assert.equal(evaluateMatches(app, config, answerAll(config)).length, 0);
  }
});
test("inactive financiers and facilities never produce matches", () => {
  const off = financier(); off.definition.facilities[0].active = false;
  for (const banks of [[], [financier({ active: false })], [off]]) {
    const app = application(), config = buildConfiguration(app, banks);
    assert.equal(evaluateMatches(app, config, answerAll(config)).length, 0);
    assert.equal(checklistView(app, config).prequalificationComplete, false);
    assert.equal(checklistView(app, config).facilityComplete, false);
  }
});
test("number comparisons are numeric, reject blanks, NaN, infinity and injected text", () => {
  const r = rule({ answerType: "number", operator: "at_least", expectedValue: "20" });
  assert.equal(rulePasses(r, "100"), true);
  assert.equal(rulePasses(r, "3"), false);
  for (const value of ["", " ", "NaN", "Infinity", "20 AED", "1e999", "0xFF"]) assert.equal(rulePasses(r, value), false);
  assert.equal(rulePasses({ ...r, operator: "equals", expectedValue: "20" }, "20.0"), true);
  assert.equal(rulePasses({ ...r, operator: "at_most", expectedValue: "100" }, "100"), true);
});
test("boolean false is an actual answer, not a missing answer", () => {
  const r = rule({ expectedValue: "false" });
  assert.equal(rulePasses(r, "false"), true);
  assert.equal(rulePasses(r, "true"), false);
  assert.equal(rulePasses(r, undefined), false);
  assert.equal(validAnswer(questionFor(r), "False"), false);
});
test("choice rules accept only configured options", () => {
  const r = rule({ answerType: "select", options: ["Trading", "Manufacturing", "Other"], operator: "one_of", expectedValues: ["Trading", "Manufacturing"] });
  assert.equal(rulePasses(r, "Trading"), true);
  assert.equal(rulePasses(r, "Manufacturing"), true);
  assert.equal(rulePasses(r, "Other"), false);
  assert.equal(rulePasses(r, "injected"), false);
});
test("shared questions are asked once without exposing financier identities or thresholds", () => {
  const first = financier(), second = financier({ id: "second-bank" });
  second.definition.name = "Another confidential financier";
  second.definition.facilities[0].rules[0].expectedValue = "2000000";
  const app = application(), config = buildConfiguration(app, [first, second]);
  assert.equal(config.prequalificationQuestions.length, 1);
  assert.equal(config.facilityQuestions.length, 1);
  const publicView = JSON.stringify(checklistView(app, config));
  for (const secret of ["Fixture financier", "Another confidential financier", "expectedValue", "prequalificationRules", "test@example.com"]) {
    assert.equal(publicView.includes(secret), false);
  }
  assert.equal(evaluateMatches(app, config, answerAll(config)).length, 1);
});
test("saved stages survive retrieval; new criteria require both stages to be reviewed", () => {
  const app = application(), bank = financier(), config = buildConfiguration(app, [bank]);
  const saved = currentSaved(config);
  assert.equal(checklistView(app, config, saved).facilityComplete, true);
  bank.revision += 1;
  const updated = buildConfiguration(app, [bank]);
  assert.notEqual(updated.configurationToken, config.configurationToken);
  const view = checklistView(app, updated, saved);
  assert.equal(view.prequalificationComplete, false);
  assert.equal(view.facilityComplete, false);
  assert.equal(view.savedAnswers.length, 2);
});
test("partial, invalid or missing saved answers cannot mark stages complete", () => {
  const app = application(), config = buildConfiguration(app, [financier()]);
  const saved = currentSaved(config);
  saved.answers[0].value = "";
  const view = checklistView(app, config, saved);
  assert.equal(view.prequalificationComplete, false);
  assert.equal(view.facilityComplete, false);
  assert.equal(checklistView(app, config).savedAnswers.length, 0);
});
test("Advantage participation never changes the configuration or match results", () => {
  const banks = [financier()], free = application({ advantageInterest: false }), advantage = application({ advantageInterest: true });
  const first = buildConfiguration(free, banks), second = buildConfiguration(advantage, banks);
  assert.equal(first.configurationToken, second.configurationToken);
  assert.deepEqual(evaluateMatches(free, first, answerAll(first)), evaluateMatches(advantage, second, answerAll(second)));
});
test("activation validates complete checklists and consistent facility ranges", () => {
  const bank = financier(), input = { ...bank.definition, active: true };
  assert.doesNotThrow(() => validateDefinition(input));
  assert.throws(() => validateDefinition({ ...input, prequalificationRules: [] }));
  assert.throws(() => validateDefinition({ ...input, facilities: [] }));
  assert.throws(() => validateDefinition({ ...input, facilities: [facility({ rules: [] })] }));
  assert.throws(() => validateDefinition({ ...input, facilities: [facility({ minAmount: 500001 })] }));
  assert.throws(() => validateDefinition({ ...input, facilities: [facility({ minTenorMonths: 40 })] }));
  assert.throws(() => validateDefinition({ ...input, website: "javascript:alert(1)" }));
  assert.doesNotThrow(() => validateDefinition({ ...input, active: false, prequalificationRules: [], facilities: [] }));
});
test("empty rule arrays fail closed even if malformed stored data bypasses activation validation", () => {
  const bank = financier(); bank.definition.prequalificationRules = [];
  const app = application(), config = buildConfiguration(app, [bank]);
  assert.equal(evaluateMatches(app, config, answerAll(config)).length, 0);
});
