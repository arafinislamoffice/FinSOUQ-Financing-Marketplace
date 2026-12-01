import { PageShell } from '@/components/site';

const DOCS = {
  terms: {
    title: 'Terms of Service',
    sections: [
      ['What this site does', 'FinSOUQ is an SME financing marketplace operated by Bluebay Financial Services LLC. You can save a financing request, complete financier-configured pre-qualification and product checklists, and see the financier programmes whose saved criteria your answers meet. Matching is indicative, based on your supplied information, and is not credit approval.'],
      ['Forwarding and follow-up', 'You choose the matched financiers and explicitly authorize FinSOUQ staff to forward your application details and relevant checklist answers to them. A queued request has not been sent. Staff forward requests outside this website and record forwarding and follow-up updates here. There is no automated financier delivery or direct status synchronization. No credit report is retrieved, payment taken or approval guaranteed by this website.'],
      ['FinSOUQ Advantage', 'Advantage is an independent Credit Review Service with its own service-request page and records. Its stated price is AED 499 including 5% VAT; no payment is taken or review reserved on this website. It is not required for financing and never changes eligibility, matching, match order or forwarding.'],
      ['Your responsibilities', 'Provide accurate information about your business. Screening results are indicative and based only on your own answers.'],
    ],
  },
  privacy: {
    title: 'Privacy Notice',
    sections: [
      ['What we store', 'Business details, contact details, screening and checklist answers, financing requests, selected recipients, forwarding consent, referral snapshots and follow-up history. Independent Advantage service requests are stored separately from facility matching.'],
      ['How your account works', 'You sign in with a FinSOUQ account. Saved applications and your business profile are linked to that account, not to a browser. Authorised FinSOUQ staff can view applications to review them; they cannot approve credit on behalf of any bank. Intakes saved before accounts existed can be imported by the browser that created them, after you sign in with a verified email.'],
      ['Sharing with your chosen financiers', 'Authorised staff can review your application. Staff may forward your consented application details and relevant checklist answers only to the financiers you select. Internal staff notes are not displayed to applicants. The website does not automatically send financier or marketing emails or retrieve credit bureau data.'],
      ['Removing or withdrawing your application', 'You may delete a saved application that has no forwarding history. Once you request forwarding, its consent and referral history are retained: withdraw the application instead. Withdrawal cancels queued, unsent referrals and flags previously forwarded requests for staff follow-up; it cannot automatically recall information already shared with a financier. For other data requests, contact hello@finsouq.co.'],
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
