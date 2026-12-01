export type Question = { q: string; why: string; ko: boolean; pass: boolean };

// pass: the answer that passes. Indices 3 and 4 pass with "No" (false).
export const QUESTIONS: Question[] = [
  { q: 'Is your trade licence valid for at least 3 more months?', why: 'Financiers cannot onboard an expiring licence.', ko: true, pass: true },
  { q: 'Has the business been trading for 12 months or more?', why: 'Most UAE SME programmes require a year of trading history.', ko: true, pass: true },
  { q: 'Does the business hold a UAE corporate bank account?', why: 'Disbursement and repayments run through it.', ko: true, pass: true },
  { q: 'Any bounced cheques in the last 12 months?', why: 'Returned cheques are a first-look decline for most lenders.', ko: true, pass: false },
  { q: 'Any court cases or travel bans against the business or owners?', why: 'Active cases stop onboarding.', ko: true, pass: false },
  { q: 'Is annual turnover above AED 1 million?', why: 'Sets the minimum ticket most financiers will consider.', ko: true, pass: true },
  { q: 'Are VAT returns filed and up to date?', why: 'Used to cross-check declared turnover.', ko: false, pass: true },
  { q: 'Do you have audited or management accounts for the last year?', why: 'Strengthens the credit file.', ko: false, pass: true },
  { q: 'Are existing loan repayments below 50% of monthly inflows?', why: 'Indicates room for new obligations.', ko: false, pass: true },
  { q: 'Are all existing facilities being paid on time?', why: 'Recent delays reduce the number of matching financiers.', ko: false, pass: true },
];

export const AUTHORITIES = ['Dubai DET', 'Abu Dhabi ADDED', 'Sharjah SEDD', 'DMCC', 'JAFZA', 'DIFC', 'ADGM', 'Other free zone'];
export const SECTORS = ['Trading', 'Manufacturing', 'Contracting', 'Logistics', 'Services', 'Healthcare', 'Hospitality', 'Technology'];

export const PRODUCTS = [
  { id: 'SME Financing' as const, n: '01', desc: 'Working capital, trade finance and growth funding against your cash flows, receivables or contracts.', items: ['Working capital', 'Trade finance', 'Receivables-backed', 'Inventory', 'Project finance', 'Murabaha'] },
  { id: 'Guarantees' as const, n: '02', desc: 'Bank guarantees that win tenders and keep contracts moving.', items: ['Performance', 'Bid / tender', 'Advance payment', 'Financial'] },
  { id: 'Leasing' as const, n: '03', desc: 'Keep cash in the business and lease the assets that run it.', items: ['Equipment', 'Vehicles & fleet', 'Machinery'] },
];

export const DOCUMENTS = [
  { id: 'Trade licence' as const, hint: 'Valid licence plus memorandum / articles where applicable.' },
  { id: 'Bank statements' as const, hint: 'Typically the last 6 to 12 months of the corporate account.' },
  { id: 'VAT returns' as const, hint: 'Recent quarterly filings and TRN certificate.' },
  { id: 'Financial accounts' as const, hint: 'Audited or management accounts for the last year.' },
  { id: 'Owner identification' as const, hint: 'Passport and Emirates ID for shareholders and signatory.' },
];

export const MARQUEE = ['Working capital', 'Receivables finance', 'Performance guarantees', 'Equipment leasing', 'Stock2Capital · launching soon', 'Trade finance', 'Inventory finance', 'Murabaha', 'Vehicle leasing', 'Bid bonds', 'Warehouse stock finance', 'Project finance'];

export const NEEDS = ['Working capital', 'Receivables', 'Inventory', 'Trade finance', 'Guarantees', 'Equipment lease', 'Vehicle lease'];

export const FAQS: [string, string][] = [
  ['Is FinSOUQ a lender?', 'No. FinSOUQ is a marketplace operated by Bluebay Financial Services LLC. We pre-screen your business and match you with licensed banks and finance companies, who make every credit decision themselves.'],
  ['How do I choose which financiers see my application?', 'After you save an intake, open its matching checklist. Once you answer both the pre-qualification and facility questions, FinSOUQ shows only the financier programmes whose configured criteria your answers meet. You choose which of them should receive your request and give explicit consent; FinSOUQ staff then forward it to those financiers manually and record status updates for you. Matching is criteria-based and does not guarantee approval.'],
  ['What does the pre-check involve?', 'Ten indicative questions about your licence, trading history, banking and existing obligations, plus consent for a credit bureau check. They flag common concerns but do not block financier matching. Actual matching uses the separate pre-qualification and product checklists configured for each financier. No credit report is retrieved through this website.'],
  ['What is FinSOUQ Advantage?', 'Advantage is an optional, independent Credit Review Service from Bluebay Financial Services LLC, for a one-time AED 499 (inclusive of 5% VAT). Bluebay reviews your credit standing, gives you a credit score under its Internal Credit Scoring Methodology, introduces you personally to suitable financiers and follows up on your behalf. Applying through FinSOUQ without Advantage is free. It is completely separate from matching: it does not change which financiers you match, their order or forwarding. Request it from the Advantage page ; no payment is taken on this site.'],
  ['Do you guarantee approval?', 'No. We never show approval odds or percentages. The financier carries out its own onboarding, credit assessment, final approval and disbursement.'],
  ['Can I apply for more than one product?', 'Yes. You can select SME Financing, Guarantees and Leasing in one request. The entered amount and tenor apply to that request; each financier programme is checked against those requirements and its product-specific checklist. Create separate requests if you need different amounts or tenors.'],
  ['Who pays FinSOUQ when a facility is approved?', 'The financier pays FinSOUQ on disbursement. Applying is free for SMEs; Advantage is an optional paid service.'],
  ['What is Stock2Capital?', 'Stock2Capital is our upcoming warehouse stock financing product, built in collaboration with TradeFlow and Siraj Finance PJSC. It lets businesses raise working capital against verified goods held in approved warehouses. It is launching soon; register your interest to be notified.'],
  ["What if I don't pass the pre-check?", 'We show exactly which item to fix and when it makes sense to re-check. You can save the intake and register interest in an advisory call.'],
];

export function errorMessage(e: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const anyE = e as { data?: { error?: string }; message?: string } | null;
  return anyE?.data?.error || anyE?.message || fallback;
}

export const fmtAED = (n: number) => 'AED ' + n.toLocaleString('en-US');
