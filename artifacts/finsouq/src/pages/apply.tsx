import { useMemo, useRef, useState } from 'react';
import { Link, useSearch, useLocation } from 'wouter';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  useScreenBusiness, useCreateApplication, getListApplicationsQueryKey,
  getApplicationDraft, screenBusiness,
  getListApplicationDraftsQueryKey, type ApplicationDraft, type ApplicationDraftInput,
  type ScreeningResult, type Application, type ApplicationInputProductsItem, type ApplicationInputDocumentsReadyItem,
} from '@workspace/api-client-react';
import { ArrowLeft, Check, Loader2, AlertTriangle, ShieldCheck, Info } from 'lucide-react';
import { PageShell, ArrowBtn } from '@/components/site';
import { GateMessage, useMe } from '@/lib/account';
import { STATUS, normaliseMobile } from '@/lib/status';
import { InterestDialog } from '@/components/interest-dialog';
import { AUTHORITIES, SECTORS, QUESTIONS, PRODUCTS, DOCUMENTS, errorMessage, fmtAED } from '@/lib/content';
import { cn } from '@/lib/utils';
import { useDraftAutosave } from '@/lib/use-draft-autosave';
import { useUnsavedNavigation } from '@/lib/use-unsaved-navigation';

const STEPS = ['Business', 'Pre-screen', 'Result', 'Financing', 'Checklist', 'Confirm'];
const field = 'w-full rounded-[10px] border-[1.5px] border-input bg-card px-3.5 py-3 text-[15px] outline-none transition-colors focus:border-ink';
const label = 'mb-1.5 block text-[12px] font-bold uppercase tracking-[0.08em] text-stone';

export default function Apply() {
  const me = useMe();
  return <AccountApplication key={me.id} />;
}

function AccountApplication() {
  const me = useMe();
  const search = useSearch();
  const draftId = new URLSearchParams(search).get('draft');
  const createdDraftId = useRef<string | null>(null);
  const createdHere = !!draftId && draftId === createdDraftId.current;
  const load = useQuery({
    queryKey: ['resume-application-draft', me.id, draftId],
    enabled: !!draftId && !createdHere,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
    queryFn: async () => {
      const draft = await getApplicationDraft(draftId!);
      const d = draft.data;
      // Never restore a screening claim from draft data. Ask the server again.
      const result = d.creditConsent && d.answers.every(a => typeof a === 'boolean')
        ? await screenBusiness({ answers: d.answers as boolean[], creditConsent: d.creditConsent }) : null;
      return { draft, result };
    },
  });
  if (draftId && !createdHere && load.isError) return <GateMessage title="Could not open this draft." body={errorMessage(load.error)} action={<button onClick={() => load.refetch()} className="font-semibold underline">Try again</button>} />;
  // A form initializes its local edits only once. Do not mount it from a stale
  // cached snapshot while the fresh server copy is still being fetched.
  if (draftId && !createdHere && (load.isFetching || !load.data)) return <PageShell><div className="mx-auto max-w-[880px] p-12" aria-busy="true">Loading your saved draft…</div></PageShell>;
  return <ApplicationForm key={createdHere ? 'new' : draftId ?? 'new'} initialDraft={createdHere ? undefined : load.data?.draft} initialResult={createdHere ? null : load.data?.result} onDraftCreated={id => { createdDraftId.current = id; }} />;
}

function ApplicationForm({ initialDraft, initialResult, onDraftCreated }: { initialDraft?: ApplicationDraft; initialResult?: ScreeningResult | null; onDraftCreated: (id: string) => void }) {
  const search = useSearch();
  const [, navigate] = useLocation();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const qc = useQueryClient();
  const me = useMe();
  const prof = me.profile;
  const screen = useScreenBusiness();
  const create = useCreateApplication({ mutation: { onSuccess: () => qc.invalidateQueries({ queryKey: getListApplicationsQueryKey() }) } });

  const d = initialDraft?.data;
  const [step, setStep] = useState(d ? (d.step >= 2 && !initialResult ? 1 : d.step) : 0);
  const [err, setErr] = useState('');
  const [biz, setBiz] = useState(() => ({ co: d?.companyName ?? prof?.companyName ?? '', auth: d?.authority ?? prof?.authority ?? AUTHORITIES[0], sec: d?.sector ?? prof?.sector ?? SECTORS[0], em: d?.email ?? prof?.email ?? '', mob: d?.mobile ?? prof?.mobile ?? '' }));
  const [answers, setAnswers] = useState<(boolean | null)[]>(d?.answers ?? Array(10).fill(null));
  const [credit, setCredit] = useState(d?.creditConsent ?? false);
  const [result, setResult] = useState<ScreeningResult | null>(initialResult ?? null);
  const [products, setProducts] = useState<ApplicationInputProductsItem[]>(() => {
    const p = (params.get('products') ?? '').split(',').filter((x) => PRODUCTS.some((pp) => pp.id === x)) as ApplicationInputProductsItem[];
    return d?.products ?? (p.length ? p : ['SME Financing']);
  });
  const [amount, setAmount] = useState(() => { const a = Number(params.get('amount')); return d?.amount ?? (a ? a.toLocaleString('en-US') : ''); });
  const [tenor, setTenor] = useState(d?.tenor ?? '24');
  const [docs, setDocs] = useState<ApplicationInputDocumentsReadyItem[]>(d?.documentsReady ?? []);
  const [terms, setTerms] = useState(d?.termsConsent ?? false);
  const [saved, setSaved] = useState<Application | null>(null);
  const [advisory, setAdvisory] = useState(false);
  const [manualAction, setManualAction] = useState(false);
  const draftData: ApplicationDraftInput = {
    step: Math.min(step, 5), companyName: biz.co, authority: biz.auth, sector: biz.sec,
    email: biz.em, mobile: biz.mob, products, amount, tenor, answers,
    creditConsent: credit, termsConsent: terms, advantageInterest: false, documentsReady: docs,
  };
  const autosave = useDraftAutosave({
    data: draftData, initialDraft, ownerId: me.id,
    onCreated: id => {
      // Adopt the URL without remounting the live form or losing edits made
      // while the first save was in flight.
      onDraftCreated(id);
      const url = new URL(window.location.href);
      url.searchParams.set('draft', id);
      allowNavigation(() => window.history.replaceState(window.history.state, '', url));
    },
  });
  const savingDraft = autosave.saving;
  const allowNavigation = useUnsavedNavigation(step !== 6 && (autosave.dirty || savingDraft || manualAction));
  const saveDraft = async (exit: boolean) => {
    if (manualAction) return;
    setManualAction(true);
    autosave.pause();
    try {
      if (await autosave.flush()) {
        if (exit) allowNavigation(() => navigate('/applications'));
      }
    } finally {
      autosave.resume();
      setManualAction(false);
    }
  };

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
  const submit = async () => {
    if (answers.some(a => typeof a !== 'boolean') || !credit || !result) return setErr('Complete the pre-check and credit consent first.');
    if (!terms) return setErr('Please accept the Terms and Privacy Notice.');
    if (manualAction) return;
    setErr('');
    setManualAction(true);
    autosave.pause();
    // Finish pending saves before using the draft revision for submission.
    // A failed/conflicting save never turns into a new submitted application.
    if (!await autosave.flush()) {
      setManualAction(false);
      autosave.resume();
      return;
    }
    const draft = autosave.getDraft();
    create.mutate({
      data: {
        companyName: biz.co.trim(), authority: biz.auth, sector: biz.sec, email: biz.em.trim(), mobile: normaliseMobile(biz.mob),
        products, amount: amountNum, tenorMonths: Number(tenor), answers: answers as boolean[], creditConsent: credit, termsConsent: terms,
        documentsReady: docs,
        ...(draft ? { draftId: draft.id, draftUpdatedAt: draft.updatedAt } : {}),
      },
    }, {
      onSuccess: (a) => { setSaved(a); go(6); setManualAction(false); qc.invalidateQueries({ queryKey: getListApplicationDraftsQueryKey() }); },
      onError: (e) => { setErr(errorMessage(e, 'Could not save your application.')); setManualAction(false); autosave.resume(); },
    });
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
        <fieldset disabled={manualAction || create.isPending || screen.isPending}>
        {step < 6 && <div className="mb-6 rounded-xl border border-input bg-card p-4" data-testid="draft-controls">
          <p className="text-sm" role="status" aria-live="polite" data-testid="draft-save-status">{autosave.status} Drafts are unfinished, not submitted applications or passed pre-checks.</p>
          {autosave.error && <p role="alert" className="mt-2 text-sm text-destructive">{autosave.error}</p>}
          <div className="mt-3 flex flex-wrap gap-4">
            <button disabled={savingDraft || create.isPending || autosave.blocked} onClick={() => saveDraft(false)} className="font-semibold underline disabled:opacity-50" data-testid="button-save-draft">{savingDraft ? 'Saving draft…' : autosave.error && !autosave.blocked ? 'Retry save' : 'Save draft'}</button>
            <button disabled={savingDraft || create.isPending || autosave.blocked} onClick={() => saveDraft(true)} className="font-semibold underline disabled:opacity-50" data-testid="button-save-draft-exit">Save draft and exit</button>
            {autosave.blocked && <button onClick={() => window.location.reload()} className="font-semibold underline" data-testid="button-reload-draft">Reload saved version</button>}
          </div>
        </div>}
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
                          onClick={() => { const n = [...answers]; n[i] = v; setAnswers(n); setResult(null); }}
                          className={cn('min-w-[84px] rounded-full border-[1.5px] px-5 py-2 text-sm font-semibold transition-colors', answers[i] === v ? 'border-ink bg-ink text-paper' : 'border-input bg-card hover:border-ink')}
                          data-testid={`button-q${i}-${v ? 'yes' : 'no'}`}>{v ? 'Yes' : 'No'}</button>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </div>
              <label className="mt-4 flex cursor-pointer gap-3 rounded-xl bg-sand p-4 text-[14px]">
                <input type="checkbox" className="mt-1 h-4 w-4 accent-ink" checked={credit} onChange={(e) => { setCredit(e.target.checked); setResult(null); }} data-testid="checkbox-credit-consent" />
                <span>I consent to Bluebay Financial Services LLC obtaining a credit report on the business and its owners from the UAE credit bureau for the purpose of this pre-check.<span className="mt-1 block text-[12.5px] text-stone">In this version no credit report is actually retrieved. Screening uses only your answers.</span></span>
              </label>
              <Footer err={err}>
                <Back onClick={() => go(0)} />
                <Next onClick={next1} disabled={screen.isPending} testid="button-see-result">{screen.isPending ? <><Loader2 className="h-4 w-4 animate-spin" />Screening</> : 'See result'}</Next>
              </Footer>
            </Card>
          )}

          {step === 2 && result && (
            <Card eyebrow="Step 3 of 6 · Indicative only" title={result.eligible ? result.label : 'Pre-check flagged'} sub={result.eligible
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
                  You can continue and save this intake with a pre-check flag. This does not prevent matching: each financier's own saved criteria determine your matches.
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
            <Card eyebrow="Step 6 of 6" title="Review and save" sub="Check the summary, then save. Next you can answer the financier matching checklist.">
              <dl className="grid gap-x-6 gap-y-3 rounded-[14px] border-[1.5px] border-ink bg-card p-5 text-[14px] sm:grid-cols-2">
                <Sum k="Company" v={biz.co} /><Sum k="Authority / sector" v={`${biz.auth} · ${biz.sec}`} />
                <Sum k="Products" v={products.join(', ')} /><Sum k="Request" v={`${fmtAED(amountNum)} · ${tenor} months`} />
                <Sum k="Screening" v={result?.label ?? ''} /><Sum k="Documents ready" v={`${docs.length} of 5`} />
              </dl>
              <p className="mt-4 flex gap-2 text-[13px] text-stone"><Info className="mt-0.5 h-4 w-4 flex-none" />The pre-screen above is indicative only. Actual financier matching uses each financier's configured criteria, answered on the next screen.</p>
              <label className="mt-5 flex cursor-pointer gap-3 rounded-xl bg-sand p-4 text-[14px]">
                <input type="checkbox" className="mt-1 h-4 w-4 accent-ink" checked={terms} onChange={(e) => setTerms(e.target.checked)} data-testid="checkbox-terms" />
                <span>I agree to the FinSOUQ <Link href="/terms" className="font-semibold underline" target="_blank">Terms of Service</Link> and <Link href="/privacy" className="font-semibold underline" target="_blank">Privacy Notice</Link> (provisional notices).</span>
              </label>
              <Footer err={err}>
                <Back onClick={() => go(4)} />
                <Next onClick={submit} disabled={create.isPending || savingDraft} testid="button-save-application">{create.isPending ? <><Loader2 className="h-4 w-4 animate-spin" />Saving</> : 'Save application'}</Next>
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
                <div className="rounded-xl border border-input p-4"><div className="eyebrow text-stone">Indicative pre-check</div><div className="mt-1 font-semibold">{saved.screening.eligible ? saved.screening.label : 'Pre-check flagged'}</div></div>
              </div>
              <div className="mt-6 rounded-xl bg-sand p-5 text-[14px] leading-relaxed text-ink-2">
                <p className="mb-2 font-semibold text-ink">What this does and does not mean</p>
                <ul className="list-disc space-y-1 pl-5">
                  <li>Your intake is saved to your FinSOUQ account and listed under My applications, on any device you sign in from.</li>
                  <li>FinSOUQ staff may review it and update its workflow status. That is not a credit decision.</li>
                  <li>No credit report has been retrieved, and nothing has been sent to any bank or financier yet.</li>
                  <li>Next: answer the matching checklist to see which financier programmes your answers meet. The indicative pre-screen does not block this.</li>
                  <li>No email has been sent and no call has been booked.</li>
                </ul>
              </div>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href={`/applications/${saved.id}/matching`} className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-ink bg-ink px-6 py-3.5 font-semibold text-paper" data-testid="link-start-matching">Continue to financier matching</Link>
                <Link href="/applications" className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-ink px-6 py-3.5 font-semibold" data-testid="link-view-applications">View my applications</Link>
                <Link href="/" className="inline-flex items-center rounded-full border-[1.5px] border-ink px-6 py-3.5 font-semibold" data-testid="link-done">Back to home</Link>
              </div>
            </div>
          )}
        </div>
        </fieldset>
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
