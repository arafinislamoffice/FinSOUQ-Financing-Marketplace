import { useMemo, useState } from 'react';
import { Link, useSearch } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import {
  useScreenBusiness, useCreateApplication, getListApplicationsQueryKey,
  type ScreeningResult, type Application, type ApplicationInputProductsItem, type ApplicationInputDocumentsReadyItem,
} from '@workspace/api-client-react';
import { ArrowLeft, Check, Loader2, AlertTriangle, ShieldCheck, Info } from 'lucide-react';
import { PageShell, ArrowBtn } from '@/components/site';
import { useMe } from '@/lib/account';
import { STATUS, normaliseMobile } from '@/lib/status';
import { InterestDialog } from '@/components/interest-dialog';
import { AUTHORITIES, SECTORS, QUESTIONS, PRODUCTS, DOCUMENTS, errorMessage, fmtAED } from '@/lib/content';
import { cn } from '@/lib/utils';

const STEPS = ['Business', 'Pre-screen', 'Result', 'Financing', 'Checklist', 'Confirm'];
const field = 'w-full rounded-[10px] border-[1.5px] border-input bg-card px-3.5 py-3 text-[15px] outline-none transition-colors focus:border-ink';
const label = 'mb-1.5 block text-[12px] font-bold uppercase tracking-[0.08em] text-stone';

export default function Apply() {
  const search = useSearch();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const qc = useQueryClient();
  const me = useMe();
  const prof = me.profile;
  const screen = useScreenBusiness();
  const create = useCreateApplication({ mutation: { onSuccess: () => qc.invalidateQueries({ queryKey: getListApplicationsQueryKey() }) } });

  const [step, setStep] = useState(0);
  const [err, setErr] = useState('');
  const [biz, setBiz] = useState(() => ({ co: prof?.companyName ?? '', auth: prof?.authority ?? AUTHORITIES[0], sec: prof?.sector ?? SECTORS[0], em: prof?.email ?? '', mob: prof?.mobile ?? '' }));
  const [answers, setAnswers] = useState<(boolean | null)[]>(Array(10).fill(null));
  const [credit, setCredit] = useState(false);
  const [result, setResult] = useState<ScreeningResult | null>(null);
  const [products, setProducts] = useState<ApplicationInputProductsItem[]>(() => {
    const p = (params.get('products') ?? '').split(',').filter((x) => PRODUCTS.some((pp) => pp.id === x)) as ApplicationInputProductsItem[];
    return p.length ? p : ['SME Financing'];
  });
  const [amount, setAmount] = useState(() => { const a = Number(params.get('amount')); return a ? a.toLocaleString('en-US') : ''; });
  const [tenor, setTenor] = useState('24');
  const [docs, setDocs] = useState<ApplicationInputDocumentsReadyItem[]>([]);
  const [adv, setAdv] = useState(params.get('advantage') === '1');
  const [terms, setTerms] = useState(false);
  const [saved, setSaved] = useState<Application | null>(null);
  const [advisory, setAdvisory] = useState(false);

  const go = (n: number) => { setErr(''); setStep(n); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  const next0 = () => {
    if (biz.co.trim().length < 2) return setErr('Enter the company name.');
    if (!/^\S+@\S+\.\S+$/.test(biz.em.trim())) return setErr('Enter a valid work email.');
    if (!/^\+9715\d{8}$/.test(normaliseMobile(biz.mob))) return setErr('Enter a UAE mobile number, e.g. 050 123 4567.');
    go(1);
  };
  const next1 = () => {
    if (answers.some((a) => a === null)) return setErr('Answer all ten questions.');
    if (!credit) return setErr('Credit bureau consent is required to pre-qualify.');
    setErr('');
    screen.mutate({ data: { answers: answers as boolean[], creditConsent: true } }, {
      onSuccess: (r) => { setResult(r); go(2); },
      onError: (e) => setErr(errorMessage(e, 'Screening failed. Please try again.')),
    });
  };
  const amountNum = Number(amount.replace(/\D/g, ''));
  const next3 = () => {
    if (!products.length) return setErr('Select at least one product.');
    if (!amountNum || amountNum < 10000 || amountNum > 100000000) return setErr('Amount must be between AED 10,000 and AED 100,000,000.');
    const t = Number(tenor);
    if (!Number.isInteger(t) || t < 1 || t > 120) return setErr('Tenor must be between 1 and 120 months.');
    go(4);
  };
  const submit = () => {
    if (!terms) return setErr('Please accept the Terms and Privacy Notice.');
    setErr('');
    create.mutate({
      data: {
        companyName: biz.co.trim(), authority: biz.auth, sector: biz.sec, email: biz.em.trim(), mobile: normaliseMobile(biz.mob),
        products, amount: amountNum, tenorMonths: Number(tenor), answers: answers as boolean[], creditConsent: true, termsConsent: true,
        advantageInterest: adv, documentsReady: docs,
      },
    }, { onSuccess: (a) => { setSaved(a); go(6); }, onError: (e) => setErr(errorMessage(e, 'Could not save your application.')) });
  };

  const progressIdx = Math.min(step, 5);

  return (
    <PageShell>
      <div className="bg-sun">
        <div className="mx-auto max-w-[880px] px-6 pb-10 pt-12">
          <Link href="/" className="mb-6 inline-flex items-center gap-1.5 text-sm font-semibold opacity-70 hover:opacity-100" data-testid="link-back-home"><ArrowLeft className="h-4 w-4" />FinSOUQ</Link>
          <h1 className="text-[clamp(36px,6vw,64px)] font-black">{step === 6 ? 'Saved.' : <>Your pre-check, <span className="outline-text">one go.</span></>}</h1>
          <ol className="mt-8 grid grid-cols-6 gap-1.5" aria-label="Progress">
            {STEPS.map((s, i) => (
              <li key={s} className="min-w-0">
                <div className={cn('h-1.5 rounded-full transition-colors duration-500', i <= progressIdx || step === 6 ? 'bg-ink' : 'bg-ink/15')} />
                <span className={cn('mt-2 hidden truncate text-[12px] font-semibold sm:block', i === progressIdx && step !== 6 ? 'opacity-100' : 'opacity-50')} aria-current={i === progressIdx ? 'step' : undefined}>{s}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="mx-auto max-w-[880px] px-6 py-12">
        <div key={step} className="animate-in fade-in slide-in-from-bottom-3 duration-500">
          {step === 0 && (
            <Card eyebrow="Step 1 of 6" title="About your business" sub={prof ? <>Prefilled from your <Link href="/profile" className="font-semibold underline decoration-sun decoration-[3px] underline-offset-2">business profile</Link>. Changes here apply to this application only.</> : <>Basic details so we can screen against the right financiers. Save a <Link href="/profile" className="font-semibold underline decoration-sun decoration-[3px] underline-offset-2">business profile</Link> to skip this next time.</>}>
              <div className="space-y-4">
                <div><label className={label} htmlFor="f-co">Company name (as on trade licence)</label><input id="f-co" className={field} value={biz.co} onChange={(e) => setBiz({ ...biz, co: e.target.value })} data-testid="input-company" /></div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div><label className={label} htmlFor="f-auth">Issuing authority</label><select id="f-auth" className={field} value={biz.auth} onChange={(e) => setBiz({ ...biz, auth: e.target.value })} data-testid="select-authority">{(AUTHORITIES.includes(biz.auth) ? AUTHORITIES : [biz.auth, ...AUTHORITIES]).map((a) => <option key={a}>{a}</option>)}</select></div>
                  <div><label className={label} htmlFor="f-sec">Sector</label><select id="f-sec" className={field} value={biz.sec} onChange={(e) => setBiz({ ...biz, sec: e.target.value })} data-testid="select-sector">{(SECTORS.includes(biz.sec) ? SECTORS : [biz.sec, ...SECTORS]).map((a) => <option key={a}>{a}</option>)}</select></div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div><label className={label} htmlFor="f-em">Work email</label><input id="f-em" type="email" className={field} value={biz.em} onChange={(e) => setBiz({ ...biz, em: e.target.value })} data-testid="input-email" /></div>
                  <div><label className={label} htmlFor="f-mob">UAE mobile</label><input id="f-mob" inputMode="tel" placeholder="+971 50 123 4567" className={field} value={biz.mob} onChange={(e) => setBiz({ ...biz, mob: e.target.value })} data-testid="input-mobile" /></div>
                </div>
              </div>
              <Footer err={err}><span /><Next onClick={next0} testid="button-step-business">Continue</Next></Footer>
            </Card>
          )}

          {step === 1 && (
            <Card eyebrow="Step 2 of 6" title="Pre-screening" sub={<>Questions marked <Ko /> are ones a bank would decline on at first look.</>}>
              <div className="divide-y divide-border">
                {QUESTIONS.map((x, i) => (
                  <fieldset key={i} className="py-5 first:pt-0">
                    <legend className="font-semibold">{i + 1}. {x.q}{x.ko && <Ko />}</legend>
                    <p className="mb-3 mt-1 text-[13.5px] text-stone">{x.why}</p>
                    <div className="flex gap-2">
                      {[true, false].map((v) => (
                        <button key={String(v)} type="button" aria-pressed={answers[i] === v}
                          onClick={() => { const n = [...answers]; n[i] = v; setAnswers(n); }}
                          className={cn('min-w-[84px] rounded-full border-[1.5px] px-5 py-2 text-sm font-semibold transition-colors', answers[i] === v ? 'border-ink bg-ink text-paper' : 'border-input bg-card hover:border-ink')}
                          data-testid={`button-q${i}-${v ? 'yes' : 'no'}`}>{v ? 'Yes' : 'No'}</button>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </div>
              <label className="mt-4 flex cursor-pointer gap-3 rounded-xl bg-sand p-4 text-[14px]">
                <input type="checkbox" className="mt-1 h-4 w-4 accent-ink" checked={credit} onChange={(e) => setCredit(e.target.checked)} data-testid="checkbox-credit-consent" />
                <span>I consent to Bluebay Financial Services LLC obtaining a credit report on the business and its owners from the UAE credit bureau for the purpose of this pre-check.<span className="mt-1 block text-[12.5px] text-stone">In this version no credit report is actually retrieved. Screening uses only your answers.</span></span>
              </label>
              <Footer err={err}>
                <Back onClick={() => go(0)} />
                <Next onClick={next1} disabled={screen.isPending} testid="button-see-result">{screen.isPending ? <><Loader2 className="h-4 w-4 animate-spin" />Screening</> : 'See result'}</Next>
              </Footer>
            </Card>
          )}

          {step === 2 && result && (
            <Card eyebrow="Step 3 of 6" title={result.label} sub={result.eligible
              ? (result.conditions.length ? 'You can continue. These answers will narrow the set of matching financiers:' : 'All knockout checks passed. You can continue to your financing request.')
              : 'These items would stop a financier at first look. Fix them, then re-check.'}>
              <div className={cn('stamp mb-6 grid h-16 w-16 place-items-center rounded-full ring-[1.5px] ring-ink', result.eligible ? 'bg-sun' : 'bg-paper')} data-testid="status-screening">
                {result.eligible ? <Check className="h-8 w-8" strokeWidth={2.5} /> : <AlertTriangle className="h-7 w-7" />}
              </div>
              {[...result.blockers.map((b) => ['blocker', b]), ...result.conditions.map((c) => ['condition', c])].length > 0 && (
                <ul className="space-y-2">
                  {result.blockers.map((b) => <li key={b} className="flex gap-3 rounded-xl border-[1.5px] border-ink bg-card p-3.5 text-[14.5px]"><span className="mt-0.5 rounded-full bg-ink px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sun">Fix</span>{b}</li>)}
                  {result.conditions.map((c) => <li key={c} className="flex gap-3 rounded-xl border border-input bg-card p-3.5 text-[14.5px]"><span className="mt-0.5 rounded-full bg-sun px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">Flag</span>{c}</li>)}
                </ul>
              )}
              {!result.eligible && (
                <div className="mt-6 rounded-xl bg-sand p-4 text-[14px] text-ink-2">
                  You can still save this intake as a record (it will be marked not eligible), or register interest in an advisory call.
                  <button onClick={() => setAdvisory(true)} className="ml-1 font-semibold underline decoration-sun decoration-[3px] underline-offset-2" data-testid="button-advisory">Register advisory interest</button>
                </div>
              )}
              <Footer err="">
                <Back onClick={() => go(1)} label="Edit answers" />
                <Next onClick={() => go(3)} testid="button-continue-financing">{result.eligible ? 'Continue to financing' : 'Continue and save anyway'}</Next>
              </Footer>
            </Card>
          )}

          {step === 3 && (
            <Card eyebrow="Step 4 of 6" title="Financing request" sub="Choose one or more products. Amount and tenor apply to this request.">
              <div className="grid gap-3 sm:grid-cols-3">
                {PRODUCTS.map((p) => {
                  const on = products.includes(p.id);
                  return (
                    <button key={p.id} type="button" aria-pressed={on} onClick={() => setProducts(on ? products.filter((x) => x !== p.id) : [...products, p.id])}
                      className={cn('flex flex-col gap-2 rounded-[14px] border-[1.5px] p-4 text-left transition-colors', on ? 'border-ink bg-sun' : 'border-input bg-card hover:border-ink')} data-testid={`toggle-product-${p.n}`}>
                      <span className="flex items-center justify-between font-display text-xs font-bold opacity-60">{p.n}{on && <Check className="h-4 w-4 opacity-100" />}</span>
                      <span className="font-display text-lg font-bold">{p.id}</span>
                      <span className="text-[12.5px] opacity-70">{p.items.slice(0, 3).join(' · ')}</span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <div><label className={label} htmlFor="f-amt">Amount (AED)</label>
                  <input id="f-amt" inputMode="numeric" className={field} placeholder="e.g. 500,000" value={amount} onChange={(e) => { const v = e.target.value.replace(/\D/g, ''); setAmount(v ? Number(v).toLocaleString('en-US') : ''); }} data-testid="input-amount" />
                  <p className="mt-1 text-[12px] text-stone">AED 10,000 to 100,000,000</p></div>
                <div><label className={label} htmlFor="f-ten">Tenor (months)</label>
                  <input id="f-ten" inputMode="numeric" className={field} value={tenor} onChange={(e) => setTenor(e.target.value.replace(/\D/g, '').slice(0, 3))} data-testid="input-tenor" />
                  <div className="mt-2 flex flex-wrap gap-1.5">{[12, 24, 36, 60].map((t) => <button key={t} type="button" onClick={() => setTenor(String(t))} className={cn('rounded-full border px-2.5 py-0.5 text-[12px]', tenor === String(t) ? 'border-ink bg-ink text-paper' : 'border-input')}>{t}m</button>)}</div></div>
              </div>
              <Footer err={err}><Back onClick={() => go(2)} /><Next onClick={next3} testid="button-continue-checklist">Continue</Next></Footer>
            </Card>
          )}

          {step === 4 && (
            <Card eyebrow="Step 5 of 6" title="Document readiness" sub="Tick what you already have ready. Nothing is uploaded here; this only tells you, and us, how close the file is.">
              <DocChecklist value={docs} onChange={setDocs} />
              <Footer err=""><Back onClick={() => go(3)} /><Next onClick={() => go(5)} testid="button-continue-confirm">Continue</Next></Footer>
            </Card>
          )}

          {step === 5 && (
            <Card eyebrow="Step 6 of 6" title="Review and save" sub="Check the summary, choose whether to register Advantage interest, then save.">
              <dl className="grid gap-x-6 gap-y-3 rounded-[14px] border-[1.5px] border-ink bg-card p-5 text-[14px] sm:grid-cols-2">
                <Sum k="Company" v={biz.co} /><Sum k="Authority / sector" v={`${biz.auth} · ${biz.sec}`} />
                <Sum k="Products" v={products.join(', ')} /><Sum k="Request" v={`${fmtAED(amountNum)} · ${tenor} months`} />
                <Sum k="Screening" v={result?.label ?? ''} /><Sum k="Documents ready" v={`${docs.length} of 5`} />
              </dl>
              <div className="mt-5 space-y-2.5" role="radiogroup" aria-label="Advantage">
                <Choice on={!adv} onClick={() => setAdv(false)} title="Continue free" sub="Standard FinSOUQ application" price="AED 0" testid="radio-free" />
                <Choice on={adv} onClick={() => setAdv(true)} title="Register interest in FinSOUQ Advantage" sub="Bluebay credit review, credit score, personal financier introductions & follow-ups" price="AED 499" testid="radio-advantage" />
              </div>
              <p className="mt-2 flex gap-2 text-[13px] text-stone"><Info className="mt-0.5 h-4 w-4 flex-none" />Advantage: AED 475.24 + AED 23.76 VAT (5%) = AED 499.00. This records interest only. Nothing is reserved and no payment is taken.</p>
              <label className="mt-5 flex cursor-pointer gap-3 rounded-xl bg-sand p-4 text-[14px]">
                <input type="checkbox" className="mt-1 h-4 w-4 accent-ink" checked={terms} onChange={(e) => setTerms(e.target.checked)} data-testid="checkbox-terms" />
                <span>I agree to the FinSOUQ <Link href="/terms" className="font-semibold underline" target="_blank">Terms of Service</Link> and <Link href="/privacy" className="font-semibold underline" target="_blank">Privacy Notice</Link> (provisional notices).</span>
              </label>
              <Footer err={err}>
                <Back onClick={() => go(4)} />
                <Next onClick={submit} disabled={create.isPending} testid="button-save-application">{create.isPending ? <><Loader2 className="h-4 w-4 animate-spin" />Saving</> : 'Save application'}</Next>
              </Footer>
            </Card>
          )}

          {step === 6 && saved && (
            <div className="rounded-[20px] border-[1.5px] border-ink bg-card p-7 sm:p-10" data-testid="card-confirmation">
              <div className="stamp mb-6 inline-flex items-center gap-2 rounded-full bg-sun px-4 py-2 font-display text-sm font-bold ring-[1.5px] ring-ink"><ShieldCheck className="h-4 w-4" />Intake saved</div>
              <h2 className="text-[clamp(30px,4vw,44px)] font-extrabold">Thanks, {saved.companyName}.</h2>
              <div className="mt-6 grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl bg-ink p-4 text-paper"><div className="eyebrow text-sun">Reference</div><div className="mt-1 font-mono text-lg font-semibold" data-testid="text-reference">{saved.reference}</div></div>
                <div className="rounded-xl border border-input p-4"><div className="eyebrow text-stone">Status</div><div className="mt-1 font-semibold" data-testid="text-status">{STATUS[saved.status].label}</div></div>
                <div className="rounded-xl border border-input p-4"><div className="eyebrow text-stone">Screening</div><div className="mt-1 font-semibold">{saved.screening.label}</div></div>
              </div>
              <div className="mt-6 rounded-xl bg-sand p-5 text-[14px] leading-relaxed text-ink-2">
                <p className="mb-2 font-semibold text-ink">What this does and does not mean</p>
                <ul className="list-disc space-y-1 pl-5">
                  <li>Your intake is saved to your FinSOUQ account and listed under My applications, on any device you sign in from.</li>
                  <li>FinSOUQ staff may review it and update its workflow status. That is not a credit decision.</li>
                  <li>No credit report has been retrieved, and nothing has been sent to any bank or financier.</li>
                  <li>No email has been sent and no call has been booked.</li>
                  {saved.advantageInterest && <li>Your Advantage interest is noted. No review is reserved and no payment has been taken.</li>}
                </ul>
              </div>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/applications" className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-ink bg-ink px-6 py-3.5 font-semibold text-paper" data-testid="link-view-applications">View my applications</Link>
                <Link href="/" className="inline-flex items-center rounded-full border-[1.5px] border-ink px-6 py-3.5 font-semibold" data-testid="link-done">Back to home</Link>
              </div>
            </div>
          )}
        </div>
      </div>
      <InterestDialog kind="advisory" open={advisory} onOpenChange={setAdvisory} defaults={{ companyName: biz.co, email: biz.em }} />
    </PageShell>
  );
}

export function DocChecklist({ value, onChange }: { value: ApplicationInputDocumentsReadyItem[]; onChange: (v: ApplicationInputDocumentsReadyItem[]) => void }) {
  return (
    <div>
      <div className="mb-3 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full origin-left rounded-full bg-ink transition-transform duration-500" style={{ transform: `scaleX(${value.length / 5})` }} /></div>
        <span className="font-mono text-sm font-semibold" data-testid="text-docs-count">{value.length}/5</span>
      </div>
      <ul className="space-y-2">
        {DOCUMENTS.map((d) => {
          const on = value.includes(d.id);
          return (
            <li key={d.id}>
              <label className={cn('flex cursor-pointer items-start gap-3.5 rounded-xl border-[1.5px] p-4 transition-colors', on ? 'border-ink bg-sun/40' : 'border-input bg-card hover:border-ink')}>
                <input type="checkbox" className="sr-only" checked={on} onChange={() => onChange(on ? value.filter((x) => x !== d.id) : [...value, d.id])} data-testid={`checkbox-doc-${d.id}`} />
                <span className={cn('mt-0.5 grid h-5 w-5 flex-none place-items-center rounded-md border-[1.5px] border-ink transition-colors', on && 'bg-ink text-sun')} aria-hidden>{on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</span>
                <span><span className="block font-semibold">{d.id}</span><span className="text-[13px] text-stone">{d.hint}</span></span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Card({ eyebrow, title, sub, children }: { eyebrow: string; title: string; sub: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-[20px] border-[1.5px] border-ink bg-card p-6 sm:p-9">
      <span className="eyebrow text-stone">{eyebrow}</span>
      <h2 className="mt-2 text-[clamp(28px,4vw,40px)] font-extrabold">{title}</h2>
      <p className="mb-7 mt-2 text-stone">{sub}</p>
      {children}
    </section>
  );
}
function Ko() { return <span className="ml-2 inline-block rounded-full bg-ink px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wider text-sun">Knockout</span>; }
function Footer({ err, children }: { err: string; children: React.ReactNode }) {
  return (
    <>
      {err && <p role="alert" className="mt-5 text-sm font-medium text-destructive" data-testid="text-error">{err}</p>}
      <div className="mt-7 flex items-center justify-between gap-3">{children}</div>
    </>
  );
}
function Next({ onClick, children, disabled, testid }: { onClick: () => void; children: React.ReactNode; disabled?: boolean; testid: string }) {
  return <ArrowBtn onClick={onClick} disabled={disabled} className="border-ink bg-ink text-paper" data-testid={testid}>{children}</ArrowBtn>;
}
function Back({ onClick, label: l = 'Back' }: { onClick: () => void; label?: string }) {
  return <button onClick={onClick} className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-ink px-5 py-3 text-[15px] font-semibold" data-testid="button-back"><ArrowLeft className="h-4 w-4" />{l}</button>;
}
function Sum({ k, v }: { k: string; v: string }) {
  return <div><dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-stone">{k}</dt><dd className="font-semibold">{v}</dd></div>;
}
function Choice({ on, onClick, title, sub, price, testid }: { on: boolean; onClick: () => void; title: string; sub: string; price: string; testid: string }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onClick} data-testid={testid}
      className={cn('flex w-full items-center justify-between gap-4 rounded-xl border-[1.5px] p-4 text-left transition-colors', on ? 'border-ink bg-sun' : 'border-input bg-card hover:border-ink')}>
      <span className="flex gap-3"><span className={cn('mt-1 h-4 w-4 flex-none rounded-full border-[1.5px] border-ink', on && 'bg-ink shadow-[inset_0_0_0_3px_#ffcc00]')} /><span><b>{title}</b><span className="block text-[13px] opacity-75">{sub}</span></span></span>
      <b className="whitespace-nowrap font-display">{price}</b>
    </button>
  );
}
