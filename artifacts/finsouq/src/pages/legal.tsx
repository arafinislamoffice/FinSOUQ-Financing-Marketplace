import { PageShell } from '@/components/site';

const DOCS = {
  terms: {
    title: 'Terms of Service',
    sections: [
      ['What this site is today', 'FinSOUQ is an early version of an SME financing marketplace operated by Bluebay Financial Services LLC. At present it lets you run a pre-check, describe a financing request, mark document readiness and save that intake to your FinSOUQ account.'],
      ['What it does not do yet', 'No credit report is retrieved. No application is sent or matched to any bank or finance company. No emails, calls, payments or reservations are made. FinSOUQ does not lend and does not guarantee approval.'],
      ['FinSOUQ Advantage', 'Advantage (AED 499 including 5% VAT) can only be registered as interest. No payment is taken and no review is scheduled through this site.'],
      ['Your responsibilities', 'Provide accurate information about your business. Screening results are indicative and based only on your own answers.'],
    ],
  },
  privacy: {
    title: 'Privacy Notice',
    sections: [
      ['What we store', 'Business details, contact details, screening answers, financing request, checklist status and any interest forms you submit.'],
      ['How your account works', 'You sign in with a FinSOUQ account. Saved applications and your business profile are linked to that account, not to a browser. Authorised FinSOUQ staff can view applications to review them; they cannot approve credit on behalf of any bank. Intakes saved before accounts existed can be imported by the browser that created them, after you sign in with a verified email.'],
      ['What we do not do', 'We do not retrieve credit bureau data, share your intake with financiers, or send marketing email from this version of the site.'],
      ['Removing your data', 'You can delete any saved application from My applications at any time. For interest forms, contact hello@finsouq.co.'],
    ],
  },
} as const;

export default function Legal({ kind }: { kind: keyof typeof DOCS }) {
  const d = DOCS[kind];
  return (
    <PageShell>
      <div className="mx-auto max-w-[760px] px-6 py-16">
        <div className="mb-8 rounded-xl border-[1.5px] border-ink bg-sun p-4 text-[14px] font-medium" role="note">
          Provisional informational notice. This is a plain-language summary of how the current site behaves, not a final legal document.
        </div>
        <h1 className="mb-10 text-[clamp(38px,6vw,64px)] font-black">{d.title}</h1>
        <div className="space-y-8">
          {d.sections.map(([h, p]) => (
            <section key={h} className="border-t border-ink pt-5">
              <h2 className="mb-2 text-xl font-bold">{h}</h2>
              <p className="text-stone">{p}</p>
            </section>
          ))}
        </div>
      </div>
    </PageShell>
  );
}
