const criteria = [
  "Trade licence must remain valid for at least three months.",
  "At least twelve months of trading history is required.",
  "A UAE corporate bank account is required.",
  "Bounced cheques in the last twelve months need to be resolved.",
  "Active court cases or travel bans require resolution.",
  "Annual turnover must exceed AED 1 million.",
  "Bring VAT returns up to date.",
  "Prepare audited or management accounts for the last year.",
  "Existing repayments exceed 50% of monthly inflows.",
  "Bring existing facility repayments up to date.",
];

export function evaluateScreening(answers: boolean[]) {
  const passed = answers.map((answer, i) => answer === (i !== 3 && i !== 4));
  const blockers = criteria.filter((_, i) => i < 6 && !passed[i]);
  const conditions = criteria.filter((_, i) => i >= 6 && !passed[i]);
  return {
    eligible: blockers.length === 0,
    label: blockers.length ? "Not yet eligible" : conditions.length ? "Pre-qualified, with conditions" : "Pre-qualified",
    blockers,
    conditions,
  };
}
