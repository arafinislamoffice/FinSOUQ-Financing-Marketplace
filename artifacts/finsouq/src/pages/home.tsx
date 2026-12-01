import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { Plus, Check } from 'lucide-react';
import type { InterestInputKind } from '@workspace/api-client-react';
import { SiteNav, SiteFooter, ArrowBtn, useReveal, goToAnchor } from '@/components/site';
import { InterestDialog } from '@/components/interest-dialog';
import { FAQS, MARQUEE, NEEDS, PRODUCTS } from '@/lib/content';
import { cn } from '@/lib/utils';

export default function Home() {
  useReveal();
  const [, setLocation] = useLocation();
  const [interest, setInterest] = useState<InterestInputKind | null>(null);
  const [needs, setNeeds] = useState<string[]>(['Working capital']);
  const [amt, setAmt] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const apply = (extra?: Record<string, string>) => {
    const q = new URLSearchParams(extra).toString();
    setLocation('/apply' + (q ? `?${q}` : ''));
  };
  const fromFinder = () => {
    const a = amt.replace(/\D/g, '');
    const products = new Set<string>();
    needs.forEach((n) => products.add(n === 'Guarantees' ? 'Guarantees' : n.includes('lease') ? 'Leasing' : 'SME Financing'));
    apply({ ...(a ? { amount: a } : {}), products: [...products].join(',') });
  };

  return (
    <div className="grain min-h-[100dvh] bg-paper text-ink">
      <SiteNav />

      {/* HERO */}
      <header id="top" className="relative overflow-hidden bg-sun pt-[140px]">
        <div className="grid-bg absolute inset-0" aria-hidden />
        <div className="relative mx-auto grid max-w-[1240px] items-end gap-14 px-6 pb-[72px] lg:grid-cols-[1.15fr_.85fr]">
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-700">
            <span className="inline-flex items-center gap-2 rounded-full border border-ink/35 py-1.5 pl-2 pr-3.5 text-[13px] font-medium">
              <i className="h-2 w-2 rounded-full bg-ink shadow-[0_0_0_4px_rgba(18,16,10,.15)]" />SME financing marketplace · UAE
            </span>
            <h1 className="my-6 text-[clamp(46px,7.4vw,104px)] font-black">Financing for<br />business, <em className="outline-text not-italic">matched.</em></h1>
            <p className="mb-8 max-w-[560px] text-[19px] text-umber">One application. SME financing, guarantees and leasing from licensed banks and finance companies, matched to your business after a quick pre-check.</p>
            <div className="flex flex-wrap gap-3">
              <ArrowBtn onClick={() => apply()} className="border-ink bg-ink text-paper" data-testid="button-hero-start">Start your pre-check</ArrowBtn>
              <button onClick={() => goToAnchor('how')} className="rounded-full border-[1.5px] border-ink px-6 py-3.5 text-[15px] font-semibold transition-transform hover:-translate-y-px" data-testid="button-hero-how">See how it works</button>
            </div>
          </div>
          <div className="rounded-[20px] border-[1.5px] border-ink bg-paper p-6 shadow-[0_30px_60px_rgba(90,70,0,.25)] animate-in fade-in slide-in-from-bottom-6 duration-1000">
            <h3 className="mb-1 text-xl font-bold">What does your business need?</h3>
            <p className="mb-4 text-[13px] text-stone">Pick one or more. Takes about 4 minutes.</p>
            <div className="mb-4 flex flex-wrap gap-2">
              {NEEDS.map((n) => {
                const on = needs.includes(n);
                return (
                  <button key={n} aria-pressed={on} onClick={() => setNeeds(on ? needs.filter((x) => x !== n) : [...needs, n])}
                    className={cn('rounded-full border-[1.5px] px-3.5 py-2 text-[13.5px] font-medium transition-colors', on ? 'border-ink bg-sun' : 'border-input bg-card hover:border-ink')}
                    data-testid={`chip-need-${n}`}>{n}</button>
                );
              })}
            </div>
            <div className="mb-4">
              <label htmlFor="amt" className="mb-1.5 block text-[12px] font-bold uppercase tracking-[0.08em] text-stone">Amount (AED)</label>
              <input id="amt" inputMode="numeric" placeholder="e.g. 500,000" value={amt}
                onChange={(e) => { const v = e.target.value.replace(/\D/g, ''); setAmt(v ? Number(v).toLocaleString('en-US') : ''); }}
                className="w-full rounded-[10px] border-[1.5px] border-input bg-card px-3.5 py-3 outline-none focus:border-ink" data-testid="input-finder-amount" />
            </div>
            <ArrowBtn onClick={fromFinder} className="w-full border-ink bg-ink text-paper" data-testid="button-finder-check">Check eligibility</ArrowBtn>
            <p className="mt-3 text-center text-[12px] text-stone">No credit report is retrieved · Licensed financiers decide</p>
          </div>
        </div>
        <div className="overflow-hidden whitespace-nowrap bg-ink" aria-hidden>
          <div className="marquee-track inline-flex py-5">
            {[...MARQUEE, ...MARQUEE].map((t, i) => (
              <span key={i} className="inline-flex items-center gap-14 px-7 font-display text-[22px] font-semibold text-sun">{t}<span className="text-[14px] text-[#6b5a00]">/</span></span>
            ))}
          </div>
        </div>
      </header>

      {/* STATS */}
      <section className="py-[110px]">
        <div className="mx-auto max-w-[1240px] px-6">
          <div className="reveal grid grid-cols-2 border-y border-ink md:grid-cols-4">
            {[['4', 'product categories, one application'], ['1', 'application, shared only with your selections'], ['~15', 'minutes from sign-up to submission'], ['0', 'approval-odds guesswork. Lenders decide.']].map(([b, s], i) => (
              <div key={i} className={cn('px-6 py-8', i < 3 && 'md:border-r', i % 2 === 0 && 'border-r', i < 2 && 'border-b md:border-b-0')}>
                <b className="inline-block rounded-lg bg-sun px-2.5 py-1 font-display text-[44px] font-bold leading-none tracking-tight">{b}</b>
                <span className="mt-2.5 block text-[14px] text-stone">{s}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* PRODUCTS */}
      <section id="products" className="scroll-mt-20 pb-[110px]">
        <div className="mx-auto max-w-[1240px] px-6">
          <SecHead title="Four ways to finance a business, in one marketplace." sub="Select across categories. Your checklist adapts to what you choose, so you only prepare what financiers will actually ask for." />
          <div className="grid gap-4 md:grid-cols-6">
            {PRODUCTS.map((p) => (
              <button key={p.id} onClick={() => apply({ products: p.id })} className="reveal group flex min-h-[320px] flex-col gap-3.5 rounded-[14px] border-[1.5px] border-ink bg-card p-7 text-left transition-colors duration-200 hover:bg-sun md:col-span-2" data-testid={`card-product-${p.n}`}>
                <span className="font-display text-sm font-semibold opacity-50">{p.n}</span>
                <h3 className="text-[30px] font-bold">{p.id}</h3>
                <p className="text-[15px] opacity-75">{p.desc}</p>
                <ul className="mt-auto flex flex-wrap gap-1.5">
                  {p.items.map((it) => <li key={it} className="rounded-full border border-input px-2.5 py-1 text-[12.5px] text-ink-2 group-hover:border-ink group-hover:bg-paper">{it}</li>)}
                </ul>
                <span className="self-end text-[22px] transition-transform group-hover:translate-x-1" aria-hidden>&rarr;</span>
              </button>
            ))}
            <div className="reveal on-ink grid gap-10 rounded-[14px] bg-ink p-8 text-paper md:col-span-6 md:p-10 lg:grid-cols-[1.1fr_.9fr]">
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 rounded-full border border-sun px-3.5 py-1.5 text-[13px] font-semibold text-sun"><i className="pulse-dot h-2 w-2 rounded-full bg-sun" />Launching soon</span>
                  <span className="font-display text-sm font-semibold opacity-50">Featured</span>
                </div>
                <h3 className="text-[clamp(36px,4.5vw,56px)] font-extrabold text-sun">Stock2Capital</h3>
                <p className="max-w-[520px] opacity-70">Turn warehouse stock into working capital. Finance against verified goods held in approved warehouses, without selling them or pledging property.</p>
                <div className="border-t border-[#333] pt-3.5 text-[14px] text-[#bdb8a6]">In collaboration with <b className="text-sun">TradeFlow</b> and <b className="text-sun">Siraj Finance PJSC</b></div>
                <ArrowBtn onClick={() => setInterest('stock2capital')} className="self-start border-sun bg-sun text-ink" data-testid="button-s2c-notify">Notify me at launch</ArrowBtn>
              </div>
              <ol className="flex flex-col overflow-hidden rounded-[14px] border border-[#333]">
                {['Store goods in an approved warehouse', 'Stock verified and recorded on TradeFlow', 'Financing against the stock from Siraj Finance', 'Repay and release goods as you sell'].map((s, i) => (
                  <li key={i} className="flex flex-1 items-center gap-4 border-t border-[#222] px-5 py-4 text-[15px] text-[#d3cfbf] first:border-t-0">
                    <b className="grid h-8 w-8 flex-none place-items-center rounded-full bg-sun font-display font-bold text-ink">{i + 1}</b>{s}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* HOW */}
      <section id="how" className="on-ink scroll-mt-16 bg-ink py-[110px] text-paper">
        <div className="mx-auto max-w-[1240px] px-6">
          <SecHead dark title="Six steps. One application. No wasted time." sub="We ask what a bank asks in the first call, before asking for documents. Only pre-qualified businesses with a complete checklist reach financiers, and you choose which ones." />
          <div className="reveal grid border-t border-[#333] sm:grid-cols-2 lg:grid-cols-6">
            {[
              ['Create account', 'Work email, UAE mobile and OTP verification.', '~2 min', ''],
              ['Business profile', 'Trade licence, legal form, sector, TRN, shareholders and signatory.', '~5 min', ''],
              ['Pre-screening', 'Ten required questions plus credit bureau consent.', '~4 min', 'Gate 1'],
              ['Financing type', 'Select the financing you need. Amount and tenor per request.', '~4 min · Pre-qualified only', ''],
              ['Document checklist', 'Complete the checklist provided for your selection and upload the documents it lists.', 'Tailored to your request', 'Checklist'],
              ['Choose & track', 'See your matched financiers, choose which to forward your application to, and track its status.', 'Live dashboard', ''],
            ].map(([h, p, s, tag], i) => (
              <div key={i} className="border-b border-[#222] py-8 pr-5 lg:border-b-0 lg:border-r lg:pl-5 lg:first:pl-0 lg:last:border-r-0">
                <div className={cn('mb-5 font-display text-[56px] font-bold leading-none', tag ? 'text-sun' : 'outline-text-dim')}>0{i + 1}</div>
                {tag && <span className="mb-2.5 inline-block rounded-full bg-sun px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.08em] text-ink">{tag}</span>}
                <h4 className="mb-2.5 text-[19px] font-bold">{h}</h4>
                <p className="mb-3.5 text-[14px] text-[#aaa594]">{p}</p>
                <small className="block border-t border-dashed border-[#333] pt-2.5 text-[12px] text-[#7a7464]">{s}</small>
              </div>
            ))}
          </div>
          <p className="reveal mt-6 max-w-3xl text-[13px] text-[#8a8473]">Today this site covers business details, pre-screening, financing request, checklist readiness and a saved intake. Matching is criteria-based: you see financiers only after your checklist meets their configured rules, and FinSOUQ staff forward your request manually to the financiers you choose. No approval is guaranteed.</p>
          <div className="mt-14 grid gap-4 md:grid-cols-3">
            {[
              ['Pre-qualified', 'All knockout checks passed. You continue to select your financing and complete the document checklist.', 'bg-sun'],
              ['With conditions', 'Knockouts passed, some answers flagged. You can continue; we show what the flags are and how they affect matching.', 'bg-[linear-gradient(90deg,#ffcc00_50%,transparent_50%)]'],
              ['Pre-check flagged', 'Review the concerns and continue. This indicative result does not block matching against the criteria saved for each financier.', ''],
            ].map(([h, p, dot]) => (
              <div key={h} className="reveal rounded-[14px] border border-[#2c2a22] p-6">
                <div className="mb-2.5 flex items-center gap-2 text-[13px] font-semibold"><i className={cn('h-2.5 w-2.5 rounded-full border-[1.5px] border-sun', dot)} />{h}</div>
                <p className="text-[14.5px] text-[#aaa594]">{p}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* PRICING */}
      <section id="pricing" className="scroll-mt-16 py-[110px]">
        <div className="mx-auto max-w-[1240px] px-6">
          <SecHead title="FinSOUQ Advantage" sub="An optional, independent Credit Review Service from Bluebay Financial Services LLC. Know where you stand, and get a personal introduction to the right financiers." />
          <div className="grid max-w-[1000px] gap-4 md:grid-cols-[1.1fr_.9fr]">
            <div className="reveal on-ink relative flex flex-col rounded-[20px] bg-ink p-8 text-paper">
              <span className="absolute -top-3.5 left-8 rounded-full border-[1.5px] border-ink bg-sun px-3 py-1 text-[12px] font-semibold text-ink">Optional add-on</span>
              <h3 className="mb-1.5 text-2xl font-bold">Advantage</h3>
              <p className="mb-6 text-[14px] opacity-65">Bluebay reviews your credit standing, scores it under its Internal Credit Scoring Methodology, and introduces you personally to suitable financiers.</p>
              <div className="font-display text-[52px] font-bold leading-none tracking-tight text-sun">499 <small className="text-base font-medium tracking-normal text-paper/60">AED one-time · incl. 5% VAT</small></div>
              <ul className="my-7 flex flex-col gap-3 text-[14.5px]">
                {['Independent review of your business’s credit standing', 'Credit score under Bluebay’s Internal Credit Scoring Methodology', 'Written summary of strengths and points to address', 'Personalised introductions to suitable financiers', 'Follow-ups with financiers on your behalf'].map((l) => (
                  <li key={l} className="flex gap-2.5"><span className="mt-0.5 grid h-[18px] w-[18px] flex-none place-items-center rounded-full bg-sun text-ink"><Check className="h-3 w-3" strokeWidth={3} /></span>{l}</li>
                ))}
              </ul>
              <ArrowBtn onClick={() => setLocation('/advantage')} className="mt-auto border-sun bg-sun text-ink" data-testid="button-advantage">Request Advantage</ArrowBtn>
              <p className="mt-3 text-center text-[12px] text-paper/50">Request only. No payment is taken on this site.</p>
            </div>
            <div className="reveal flex flex-col justify-center gap-3.5 p-2 md:p-8">
              <h3 className="text-2xl font-bold">Applying is free</h3>
              <p className="text-stone">The FinSOUQ journey itself, from pre-screening and the document checklist to matching and tracking, is free for SMEs.</p>
              <p className="text-stone">Advantage is a separate, paid service: AED 499 one-time (AED 475.24 + AED 23.76 VAT). It is independent of matching: there is no prerequisite, and it does not change eligibility, match order or forwarding.</p>
              <p className="text-stone">The Bluebay credit score is an internal assessment to support your application. Each financier still makes its own credit decision.</p>
            </div>
          </div>
          <p className="reveal mt-6 max-w-[900px] text-[13px] text-stone">Services are provided by Bluebay Financial Services LLC under its Credit Review, Credit Restructuring and Financing Broker activities. FinSOUQ does not lend, does not guarantee approval and never publishes approval rates. The Advantage fee is for the credit review service, not for credit, and does not change any financier’s decision.</p>
        </div>
      </section>

      {/* SPLIT */}
      <section id="financiers" className="scroll-mt-24 pb-[110px]">
        <div className="mx-auto grid max-w-[1240px] gap-4 px-6 md:grid-cols-2">
          <Panel dark eyebrow="For businesses" title="Stop applying bank by bank." body="Build one profile, pass one pre-check, and let suitable lenders come to you."
            rows={[['One application', 'Every product line'], ['Saved progress', 'Every step'], ['Clear outcomes', 'No black boxes']]}
            cta={<ArrowBtn onClick={() => apply()} className="mt-auto self-start border-sun bg-sun text-ink" data-testid="button-panel-start">Start your pre-check</ArrowBtn>} />
          <Panel eyebrow="For financiers" title="Pre-qualified deal flow. Pay on disbursement." body="Banks and finance companies receive structured, screened SME requests that match their appetite."
            rows={[['Screened', 'Knockouts applied up-front'], ['Structured', 'Standard credit pack'], ['Aligned', 'Fee only on disbursement']]}
            cta={<ArrowBtn onClick={() => setInterest('partner')} className="mt-auto self-start border-ink bg-ink text-paper" data-testid="button-partner">Become a financier partner</ArrowBtn>} />
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-24 pb-[110px]">
        <div className="mx-auto max-w-[1240px] px-6">
          <SecHead title="Questions, answered." />
          <div className="max-w-[900px] border-b border-ink">
            {FAQS.map(([q, a], i) => {
              const open = openFaq === i;
              return (
                <div key={i} className="border-t border-ink">
                  <h3>
                    <button onClick={() => setOpenFaq(open ? null : i)} aria-expanded={open} aria-controls={`faq-${i}`} id={`faq-q-${i}`}
                      className="flex w-full items-center justify-between gap-6 py-6 text-left font-display text-[21px] font-semibold tracking-tight" data-testid={`button-faq-${i}`}>
                      {q}
                      <span className={cn('grid h-[34px] w-[34px] flex-none place-items-center rounded-full bg-sun transition-transform duration-200', open && 'rotate-45')}><Plus className="h-5 w-5" /></span>
                    </button>
                  </h3>
                  <div id={`faq-${i}`} role="region" aria-labelledby={`faq-q-${i}`} className={cn('grid transition-[grid-template-rows] duration-300', open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
                    <div className="overflow-hidden"><p className="mb-6 max-w-[760px] text-stone">{a}{q === 'What is FinSOUQ Advantage?' && <> <Link href="/advantage" className="font-semibold text-ink underline decoration-sun decoration-[3px] underline-offset-2" data-testid="link-faq-advantage">Go to FinSOUQ Advantage</Link></>}</p></div>
                  </div>
                </div>
              );
            })}
          </div>
          <button onClick={() => setInterest('advisory')} className="mt-8 text-[15px] font-semibold underline decoration-sun decoration-[3px] underline-offset-4" data-testid="button-faq-advisory">Still unsure? Register interest in an advisory call</button>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-sun py-[130px] text-center">
        <div className="mx-auto max-w-[1240px] px-6">
          <h2 className="reveal mb-6 text-[clamp(44px,7vw,96px)] font-black">Ready when<br />you are.</h2>
          <p className="mx-auto mb-8 max-w-[560px] text-[18px] text-umber">Four minutes to find out where your business stands. No documents needed to start.</p>
          <ArrowBtn onClick={() => apply()} className="border-ink bg-ink text-paper" data-testid="button-cta-start">Start your pre-check</ArrowBtn>
        </div>
      </section>

      <SiteFooter />
      <InterestDialog kind={interest ?? 'stock2capital'} open={!!interest} onOpenChange={(o) => !o && setInterest(null)} />
    </div>
  );
}

function SecHead({ title, sub, dark }: { title: string; sub?: string; dark?: boolean }) {
  return (
    <div className="reveal mb-14 flex flex-wrap items-end justify-between gap-8">
      <h2 className="max-w-[720px] text-[clamp(36px,4.6vw,60px)] font-bold">{title}</h2>
      {sub && <p className={cn('max-w-[420px] text-[16.5px]', dark ? 'text-[#9c9684]' : 'text-stone')}>{sub}</p>}
    </div>
  );
}

function Panel({ dark, eyebrow, title, body, rows, cta }: { dark?: boolean; eyebrow: string; title: string; body: string; rows: [string, string][]; cta: React.ReactNode }) {
  return (
    <div className={cn('reveal flex min-h-[420px] flex-col gap-4 rounded-[20px] p-8 md:p-11', dark ? 'on-ink bg-ink text-paper' : 'bg-sun')}>
      <span className={cn('eyebrow', dark ? 'opacity-60' : 'text-umber')}>{eyebrow}</span>
      <h3 className="text-[38px] font-bold">{title}</h3>
      <p className="max-w-[460px] opacity-75">{body}</p>
      <ul>{rows.map(([b, s]) => <li key={b} className="flex justify-between gap-4 border-t border-current/20 py-3.5 text-[15px]"><b className="font-semibold">{b}</b><span className="opacity-80">{s}</span></li>)}</ul>
      {cta}
    </div>
  );
}
