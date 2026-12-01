import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  useGetMatchingChecklist, getGetMatchingChecklistQueryKey, useSaveMatchingChecklist,
  useGetApplicationMatches, getGetApplicationMatchesQueryKey,
  useListApplicationReferrals, getListApplicationReferralsQueryKey, useRequestForwarding,
  useListApplications, getListApplicationsQueryKey,
  type ChecklistQuestion, type MatchingChecklist, type FinancierMatch, type Referral,
} from '@workspace/api-client-react';
import { ArrowLeft, Check, Loader2, RotateCw, Building2, Globe, Mail, Phone, ShieldCheck, AlertTriangle, PencilLine, Send, Inbox } from 'lucide-react';
import { PageShell } from '@/components/site';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { errorMessage } from '@/lib/content';
import { STATUS } from '@/lib/status';
import { REFERRAL_STATUS, isConflict } from '@/lib/referrals';
import { cn } from '@/lib/utils';

const NUM = /^-?\d+(\.\d+)?$/;
const keyOf = (m: { financierId: string; facilityId: string }) => `${m.financierId}::${m.facilityId}`;

export default function Matching() {
  const { id = '' } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { toast } = useToast();
  const checklistKey = getGetMatchingChecklistQueryKey(id);
  const cl = useGetMatchingChecklist(id, { query: { queryKey: checklistKey, refetchOnMount: 'always', retry: (n, e) => !isConflict(e) && n < 1 } });
  const apps = useListApplications({ query: { queryKey: getListApplicationsQueryKey(), staleTime: 15_000 } });
  const app = apps.data?.find((a) => a.id === id);
  const refs = useListApplicationReferrals(id, { query: { queryKey: getListApplicationReferralsQueryKey(id), refetchInterval: 45_000 } });

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [editPre, setEditPre] = useState(false);
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState('');
  const initToken = useRef<string | null>(null);

  const data = cl.data;
  // Initialise local answers from server once per configuration token, so refetches never clobber typing.
  useEffect(() => {
    if (data && initToken.current !== data.configurationToken) {
      initToken.current = data.configurationToken;
      setAnswers((prev) => {
        const next: Record<string, string> = {};
        const keys = new Set([...data.prequalificationQuestions, ...data.facilityQuestions].map((q) => q.key));
        for (const a of data.savedAnswers) if (keys.has(a.key)) next[a.key] = a.value;
        for (const k of Object.keys(prev)) if (keys.has(k) && !(k in next)) next[k] = prev[k];
        return next;
      });
    }
  }, [data]);

  const stage: 'pre' | 'facility' | 'matches' = !data ? 'pre' : (!data.prequalificationComplete || editPre) ? 'pre' : !data.facilityComplete ? 'facility' : 'matches';
  const save = useSaveMatchingChecklist();

  const refreshAfterConflict = () => {
    initToken.current = null;
    qc.removeQueries({ queryKey: getGetApplicationMatchesQueryKey(id) });
    qc.invalidateQueries({ queryKey: checklistKey });
    setEditPre(false);
    setNotice('The financier criteria changed while you were working. The checklist has been refreshed: please review your answers and submit again. Earlier matches are no longer selectable.');
  };

  const submitStage = (st: 'prequalification' | 'facility', qs: ChecklistQuestion[]) => {
    if (!data) return;
    setErr('');
    const missing = qs.filter((q) => !(answers[q.key] ?? '').trim());
    if (missing.length) return setErr(`Answer all ${qs.length} questions. ${missing.length} still open.`);
    const badNum = qs.find((q) => q.answerType === 'number' && !NUM.test(answers[q.key].trim()));
    if (badNum) return setErr(`"${badNum.label}" needs a number, e.g. 1250000 or 12.5.`);
    save.mutate({ id, data: { configurationToken: data.configurationToken, stage: st, answers: qs.map((q) => ({ key: q.key, value: answers[q.key].trim() })) } }, {
      onSuccess: (next: MatchingChecklist) => {
        initToken.current = next.configurationToken;
        qc.setQueryData(checklistKey, next);
        qc.removeQueries({ queryKey: getGetApplicationMatchesQueryKey(id) });
        setNotice('');
        if (st === 'prequalification') setEditPre(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
      onError: (e) => { if (isConflict(e)) refreshAfterConflict(); else setErr(errorMessage(e, 'Could not save your answers.')); },
    });
  };

  const locked = app && (app.status === 'withdrawn' || app.status === 'closed');

  return (
    <PageShell>
      <div className="bg-sun">
        <div className="mx-auto max-w-[1100px] px-6 pb-10 pt-12">
          <Link href="/applications" className="mb-6 inline-flex items-center gap-1.5 text-sm font-semibold opacity-70 hover:opacity-100" data-testid="link-back-applications"><ArrowLeft className="h-4 w-4" />My applications</Link>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="eyebrow text-umber" data-testid="text-app-reference">{app ? `${app.reference} · ${STATUS[app.status].label}` : 'Financier matching'}</span>
              <h1 className="mt-2 text-[clamp(36px,6vw,64px)] font-black">{app ? app.companyName : 'Matching'}</h1>
            </div>
            <Stepper stage={stage} data={data} />
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-[1100px] gap-8 px-6 py-10 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          {notice && (
            <div className="mb-6 flex gap-3 rounded-xl border-[1.5px] border-ink bg-sun/40 p-4 text-[14px] animate-in fade-in" role="alert" data-testid="text-config-changed">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" /><p>{notice}</p>
            </div>
          )}
          {cl.isLoading && <div className="space-y-4" aria-busy="true"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-32 w-full rounded-[20px]" /><Skeleton className="h-32 w-full rounded-[20px]" /></div>}
          {cl.isError && isConflict(cl.error) && (
            <Panel>
              <h2 className="text-2xl font-bold" data-testid="text-matching-disabled">Matching is closed for this application.</h2>
              <p className="mt-2 text-stone">{errorMessage(cl.error, 'This application is withdrawn or closed, so the checklist and new referrals are disabled.')} Earlier referrals remain listed alongside.</p>
            </Panel>
          )}
          {cl.isError && !isConflict(cl.error) && (
            <Panel>
              <h2 className="text-2xl font-bold">Could not load the matching checklist.</h2>
              <p className="mt-2 text-stone">{errorMessage(cl.error)}</p>
              <button onClick={() => cl.refetch()} className="mt-5 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-3 font-semibold text-paper" data-testid="button-retry-checklist"><RotateCw className={cn('h-4 w-4', cl.isFetching && 'animate-spin')} />Try again</button>
            </Panel>
          )}
          {data && !cl.isError && (
            <div key={stage} className="animate-in fade-in slide-in-from-bottom-2 duration-300">
              {stage === 'pre' && (
                data.prequalificationQuestions.length === 0 ? (
                  <EmptyConfig />
                ) : (
                  <Panel>
                    <span className="eyebrow text-stone">Stage 1 of 2</span>
                    <h2 className="mt-2 text-[clamp(26px,3.5vw,36px)] font-extrabold">Pre-qualification</h2>
                    <p className="mb-6 mt-2 text-stone">Questions set by participating financiers. Answer every one; duplicates across financiers are already merged. No financier is shown until both stages are complete.</p>
                    <QuestionList qs={data.prequalificationQuestions} answers={answers} setAnswers={setAnswers} />
                    {err && <p role="alert" className="mt-5 text-sm font-medium text-destructive" data-testid="text-error">{err}</p>}
                    <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
                      {editPre ? <button onClick={() => { setEditPre(false); setErr(''); }} className="rounded-full border-[1.5px] border-ink px-5 py-3 font-semibold" data-testid="button-cancel-edit">Cancel</button> : <span />}
                      <button onClick={() => submitStage('prequalification', data.prequalificationQuestions)} disabled={save.isPending} className="inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3.5 font-semibold text-paper disabled:opacity-60" data-testid="button-save-prequal">
                        {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Save and continue
                      </button>
                    </div>
                    {editPre && <p className="mt-3 text-[13px] text-stone">Saving changed pre-qualification answers resets the facility stage. You will submit facility answers again before matches refresh.</p>}
                  </Panel>
                )
              )}
              {stage === 'facility' && (
                data.availableFacilityCount === 0 || data.facilityQuestions.length === 0 ? (
                  <Panel>
                    <div className="mb-4 grid h-12 w-12 place-items-center rounded-xl bg-sand ring-[1.5px] ring-ink"><Inbox className="h-6 w-6" /></div>
                    <h2 className="text-2xl font-extrabold" data-testid="text-no-facilities">No configured programmes are available for your products right now.</h2>
                    <p className="mt-2 text-stone">Your pre-qualification answers are saved. No financier currently has an active programme for {app ? app.products.join(', ') : 'the products on this application'} that fits this request. When administrators add or update programmes, they will appear here.</p>
                    <EditPreBtn onClick={() => setEditPre(true)} />
                  </Panel>
                ) : (
                  <Panel>
                    <span className="eyebrow text-stone">Stage 2 of 2</span>
                    <h2 className="mt-2 text-[clamp(26px,3.5vw,36px)] font-extrabold">Facility questions</h2>
                    <p className="mb-6 mt-2 text-stone">Specific to the {data.availableFacilityCount} programme{data.availableFacilityCount === 1 ? '' : 's'} still in scope, grouped by product.</p>
                    {Object.entries(groupBy(data.facilityQuestions)).map(([product, qs]) => (
                      <section key={product} className="mb-6">
                        <h3 className="mb-3 inline-flex rounded-full bg-ink px-3 py-1 text-[13px] font-bold text-sun">{product}</h3>
                        <QuestionList qs={qs} answers={answers} setAnswers={setAnswers} />
                      </section>
                    ))}
                    {err && <p role="alert" className="mt-2 text-sm font-medium text-destructive" data-testid="text-error">{err}</p>}
                    <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
                      <button onClick={() => setEditPre(true)} className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-ink px-5 py-3 font-semibold" data-testid="button-edit-prequal"><ArrowLeft className="h-4 w-4" />Pre-qualification</button>
                      <button onClick={() => submitStage('facility', data.facilityQuestions)} disabled={save.isPending} className="inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3.5 font-semibold text-paper disabled:opacity-60" data-testid="button-save-facility">
                        {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Save and see matches
                      </button>
                    </div>
                  </Panel>
                )
              )}
              {stage === 'matches' && (
                <Matches id={id} checklist={data} referrals={refs.data ?? []} locked={!!locked} onEditPre={() => setEditPre(true)} onEditFacility={() => {
                  qc.setQueryData(checklistKey, { ...data, facilityComplete: false });
                }} onConflict={refreshAfterConflict} toast={toast} />
              )}
            </div>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-[96px] lg:self-start">
          <ReferralHistory referrals={refs.data} loading={refs.isLoading} error={refs.isError ? refs.error : null} onRetry={() => refs.refetch()} />
          <div className="rounded-[16px] bg-sand p-4 text-[13px] leading-relaxed text-ink-2">
            <p className="mb-1 font-semibold text-ink">How this works</p>
            Matching compares your answers with criteria each financier has configured with FinSOUQ. The earlier pre-screen is indicative only and does not block this. A match is not an approval; each financier runs its own onboarding and credit decision.
          </div>
        </aside>
      </div>
    </PageShell>
  );
}

function groupBy(qs: ChecklistQuestion[]) {
  const g: Record<string, ChecklistQuestion[]> = {};
  for (const q of qs) (g[q.product || 'General'] ??= []).push(q);
  return g;
}

function Stepper({ stage, data }: { stage: string; data?: MatchingChecklist }) {
  const steps = [['pre', 'Pre-qualify', data?.prequalificationComplete], ['facility', 'Facility', data?.facilityComplete], ['matches', 'Choose', false]] as const;
  return (
    <ol className="flex gap-2" aria-label="Matching progress">
      {steps.map(([k, l, done], i) => (
        <li key={k} aria-current={stage === k ? 'step' : undefined} className={cn('flex items-center gap-2 rounded-full border-[1.5px] border-ink px-3 py-1.5 text-[13px] font-semibold transition-colors', stage === k ? 'bg-ink text-paper' : done ? 'bg-paper' : 'bg-transparent opacity-60')}>
          <span className="grid h-5 w-5 place-items-center rounded-full bg-sun text-[11px] font-bold text-ink">{done && stage !== k ? <Check className="h-3 w-3" strokeWidth={3} /> : i + 1}</span>{l}
        </li>
      ))}
    </ol>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return <section className="rounded-[20px] border-[1.5px] border-ink bg-card p-6 sm:p-8">{children}</section>;
}

function EmptyConfig() {
  return (
    <Panel>
      <div className="mb-4 grid h-12 w-12 place-items-center rounded-xl bg-sand ring-[1.5px] ring-ink"><Inbox className="h-6 w-6" /></div>
      <h2 className="text-2xl font-extrabold" data-testid="text-no-config">No financier criteria are configured yet.</h2>
      <p className="mt-2 text-stone">Financier checklists are set by FinSOUQ administrators. Once a financier is activated with its criteria, the questions will appear here. Your application stays saved in the meantime.</p>
    </Panel>
  );
}

function EditPreBtn({ onClick }: { onClick: () => void }) {
  return <button onClick={onClick} className="mt-5 inline-flex items-center gap-2 rounded-full border-[1.5px] border-ink px-5 py-2.5 text-sm font-semibold" data-testid="button-edit-prequal"><PencilLine className="h-4 w-4" />Review pre-qualification answers</button>;
}

function QuestionList({ qs, answers, setAnswers }: { qs: ChecklistQuestion[]; answers: Record<string, string>; setAnswers: React.Dispatch<React.SetStateAction<Record<string, string>>> }) {
  const set = (k: string, v: string) => setAnswers((a) => ({ ...a, [k]: v }));
  return (
    <div className="divide-y divide-border rounded-[14px] border border-input bg-paper/60">
      {qs.map((q, i) => {
        const v = answers[q.key] ?? '';
        const done = q.answerType === 'number' ? NUM.test(v.trim()) : !!v;
        return (
          <fieldset key={q.key} className="p-4 sm:p-5">
            <legend className="sr-only">{q.label}</legend>
            <div className="mb-3 flex gap-3">
              <span className={cn('mt-0.5 grid h-6 w-6 flex-none place-items-center rounded-full border-[1.5px] border-ink font-mono text-[11px] font-semibold transition-colors', done && 'bg-ink text-sun')}>{done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}</span>
              <p className="font-semibold" aria-hidden>{q.label}</p>
            </div>
            <div className="pl-9">
              {q.answerType === 'boolean' && (
                <div className="flex gap-2">
                  {(['true', 'false'] as const).map((b) => (
                    <button key={b} type="button" aria-pressed={v === b} onClick={() => set(q.key, b)} data-testid={`button-answer-${q.key}-${b}`}
                      className={cn('min-w-[84px] rounded-full border-[1.5px] px-5 py-2 text-sm font-semibold transition-colors', v === b ? 'border-ink bg-ink text-paper' : 'border-input bg-card hover:border-ink')}>{b === 'true' ? 'Yes' : 'No'}</button>
                  ))}
                </div>
              )}
              {q.answerType === 'number' && (
                <input inputMode="decimal" aria-label={q.label} value={v} onChange={(e) => set(q.key, e.target.value.replace(/[^\d.-]/g, ''))} placeholder="Enter a number"
                  className="w-full max-w-[260px] rounded-[10px] border-[1.5px] border-input bg-card px-3.5 py-2.5 font-mono text-[15px] outline-none focus:border-ink" data-testid={`input-answer-${q.key}`} />
              )}
              {q.answerType === 'select' && (
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={q.label}>
                  {q.options.map((o) => (
                    <button key={o} type="button" role="radio" aria-checked={v === o} onClick={() => set(q.key, o)} data-testid={`button-answer-${q.key}-${o}`}
                      className={cn('rounded-full border-[1.5px] px-4 py-2 text-sm font-semibold transition-colors', v === o ? 'border-ink bg-sun' : 'border-input bg-card hover:border-ink')}>{o}</button>
                  ))}
                </div>
              )}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}

function Matches({ id, checklist, referrals, locked, onEditPre, onEditFacility, onConflict, toast }: {
  id: string; checklist: MatchingChecklist; referrals: Referral[]; locked: boolean;
  onEditPre: () => void; onEditFacility: () => void; onConflict: () => void; toast: ReturnType<typeof useToast>['toast'];
}) {
  const qc = useQueryClient();
  const m = useGetApplicationMatches(id, { query: { queryKey: getGetApplicationMatchesQueryKey(id), enabled: checklist.prequalificationComplete && checklist.facilityComplete, refetchOnMount: 'always' } });
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [consent, setConsent] = useState(false);
  const fwd = useRequestForwarding();
  const existing = useMemo(() => new Map(referrals.map((r) => [keyOf(r), r])), [referrals]);
  const stale = m.data && m.data.configurationToken !== checklist.configurationToken;

  useEffect(() => { if (stale || (m.isError && isConflict(m.error))) onConflictRef.current(); }, [stale, m.isError, m.error]);
  const onConflictRef = useRef(onConflict);
  onConflictRef.current = onConflict;

  const toggle = (k: string) => setSel((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const send = () => {
    if (!m.data || stale) return;
    const selections = m.data.matches.filter((x) => sel.has(keyOf(x)) && !existing.has(keyOf(x))).map((x) => ({ financierId: x.financierId, facilityId: x.facilityId }));
    if (!selections.length || !consent) return;
    fwd.mutate({ id, data: { configurationToken: checklist.configurationToken, selections, consent: true } }, {
      onSuccess: (rs) => {
        setSel(new Set()); setConsent(false);
        qc.invalidateQueries({ queryKey: getListApplicationReferralsQueryKey(id) });
        qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === 'string' && q.queryKey[0].startsWith('/api/staff') });
        toast({ title: `${rs.length} referral${rs.length === 1 ? '' : 's'} queued`, description: 'FinSOUQ staff will forward your request manually. Nothing has been sent yet.' });
      },
      onError: (e) => {
        if (isConflict(e)) { setSel(new Set()); onConflict(); }
        else toast({ title: 'Could not queue referrals', description: errorMessage(e), variant: 'destructive' });
      },
    });
  };

  if (m.isLoading || stale) return <div className="space-y-4" aria-busy="true"><Skeleton className="h-8 w-1/2" /><Skeleton className="h-40 w-full rounded-[20px]" /><Skeleton className="h-40 w-full rounded-[20px]" /></div>;
  if (m.isError) {
    return (
      <Panel>
        <h2 className="text-2xl font-bold">Could not load matches.</h2>
        <p className="mt-2 text-stone">{errorMessage(m.error)}</p>
        <button onClick={() => m.refetch()} className="mt-5 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-3 font-semibold text-paper" data-testid="button-retry-matches"><RotateCw className="h-4 w-4" />Try again</button>
      </Panel>
    );
  }
  if (!m.data) return null;
  const matches = m.data.matches;
  const selectable = matches.filter((x) => !existing.has(keyOf(x)));
  const chosen = selectable.filter((x) => sel.has(keyOf(x)));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="eyebrow text-stone">Evaluated {format(new Date(m.data.evaluatedAt), 'd MMM yyyy, HH:mm')}</span>
          <h2 className="mt-1 text-[clamp(26px,3.5vw,36px)] font-extrabold" data-testid="text-match-count">{matches.length ? `${matches.length} programme${matches.length === 1 ? '' : 's'} match your answers` : 'No eligible programmes right now'}</h2>
        </div>
        <div className="flex gap-2">
          <button onClick={onEditPre} className="rounded-full border-[1.5px] border-ink px-3.5 py-2 text-[13px] font-semibold" data-testid="button-review-prequal">Edit pre-qualification</button>
          <button onClick={onEditFacility} className="rounded-full border-[1.5px] border-ink px-3.5 py-2 text-[13px] font-semibold" data-testid="button-review-facility">Edit facility answers</button>
        </div>
      </div>
      {m.data.message && <p className="text-[14px] text-stone">{m.data.message}</p>}

      {matches.length === 0 ? (
        <Panel>
          <div className="mb-4 grid h-12 w-12 place-items-center rounded-xl bg-sand ring-[1.5px] ring-ink"><Inbox className="h-6 w-6" /></div>
          <h3 className="text-xl font-extrabold" data-testid="text-no-matches">None of the configured programmes match your current answers.</h3>
          <p className="mt-2 text-stone">Each financier sets its own minimum criteria with FinSOUQ administrators, such as amount and tenor ranges or required answers. Your current application data and checklist answers do not meet any active programme. If something has changed, update your answers. This is not a credit decision and says nothing about approval odds.</p>
        </Panel>
      ) : (
        <ul className="space-y-3">
          {matches.map((x) => {
            const k = keyOf(x);
            const ex = existing.get(k);
            const on = sel.has(k);
            return (
              <li key={k}>
                <label className={cn('block rounded-[18px] border-[1.5px] p-5 transition-all', ex ? 'border-input bg-sand/60' : on ? 'border-ink bg-sun/30 shadow-[5px_5px_0_0_#12100a]' : 'cursor-pointer border-ink bg-card hover:-translate-y-px')} data-testid={`card-match-${k}`}>
                  <div className="flex items-start gap-4">
                    {!ex && <input type="checkbox" className="sr-only" checked={on} disabled={locked} onChange={() => toggle(k)} data-testid={`checkbox-match-${k}`} />}
                    <span className={cn('mt-1 grid h-5 w-5 flex-none place-items-center rounded-md border-[1.5px] border-ink transition-colors', (on || ex) && 'bg-ink text-sun')} aria-hidden>{(on || ex) && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-sun">{x.product}</span>
                        <span className="rounded-full border border-input px-2.5 py-0.5 text-[11px] font-semibold text-stone">{x.type === 'bank' ? 'Bank' : 'Finance company'}</span>
                        {ex && <span className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-[1.5px]', REFERRAL_STATUS[ex.status].cls)}>Already requested · {REFERRAL_STATUS[ex.status].label}</span>}
                      </div>
                      <h3 className="mt-2 text-xl font-extrabold">{x.financierName}</h3>
                      <p className="font-semibold">{x.facilityName}</p>
                      {x.description && <p className="mt-1.5 text-[14px] text-stone">{x.description}</p>}
                      <MatchContact m={x} />
                    </div>
                  </div>
                </label>
              </li>
            );
          })}
        </ul>
      )}

      {matches.length > 0 && (
        <Panel>
          <h3 className="text-xl font-extrabold">Request forwarding</h3>
          {locked ? (
            <p className="mt-2 text-stone" data-testid="text-locked">This application is withdrawn or closed, so new referrals cannot be requested. Existing referrals stay visible.</p>
          ) : selectable.length === 0 ? (
            <p className="mt-2 text-stone">You have already requested every matched programme. Track progress in the referral history.</p>
          ) : (
            <>
              <p className="mt-2 text-[14px] text-stone">{chosen.length ? `${chosen.length} selected: ${chosen.map((c) => c.financierName).join(', ')}.` : 'Select one or more programmes above.'}</p>
              <label className="mt-4 flex cursor-pointer gap-3 rounded-xl bg-sand p-4 text-[14px]">
                <input type="checkbox" className="mt-1 h-4 w-4 accent-ink" checked={consent} onChange={(e) => setConsent(e.target.checked)} data-testid="checkbox-forward-consent" />
                <span>I consent to FinSOUQ staff (Bluebay Financial Services LLC) sharing this application, my checklist answers and business details with the financiers I selected above, and only those. Staff forward it manually outside this site; it is queued, not sent, until staff report otherwise.</span>
              </label>
              <button onClick={send} disabled={!chosen.length || !consent || fwd.isPending} className="mt-5 inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3.5 font-semibold text-paper transition-transform hover:-translate-y-px disabled:pointer-events-none disabled:opacity-50" data-testid="button-request-forwarding">
                {fwd.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Queue for staff to forward
              </button>
            </>
          )}
        </Panel>
      )}
    </div>
  );
}

function MatchContact({ m }: { m: FinancierMatch }) {
  const items = [
    m.website && <a key="w" href={m.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 underline decoration-sun decoration-[3px] underline-offset-2" onClick={(e) => e.stopPropagation()}><Globe className="h-3.5 w-3.5" />Website</a>,
    m.contactName && <span key="n" className="inline-flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5" />{m.contactName}</span>,
    m.contactEmail && <span key="e" className="inline-flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" />{m.contactEmail}</span>,
    m.phone && <span key="p" className="inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" />{m.phone}</span>,
    m.licenceReference && <span key="l" className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" />Licence {m.licenceReference}</span>,
  ].filter(Boolean);
  if (!items.length) return null;
  return <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-ink-2">{items}</div>;
}

function ReferralHistory({ referrals, loading, error, onRetry }: { referrals?: Referral[]; loading: boolean; error: unknown; onRetry: () => void }) {
  return (
    <div className="rounded-[20px] border-[1.5px] border-ink bg-card p-5" data-testid="panel-referrals">
      <h2 className="text-lg font-extrabold">Referral history</h2>
      <p className="mt-1 text-[12.5px] text-stone">Statuses are manual staff reports, not live financier-system updates.</p>
      {loading && <div className="mt-4 space-y-2"><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></div>}
      {!!error && <div className="mt-4 text-[13px]"><p className="text-destructive">{errorMessage(error)}</p><button onClick={onRetry} className="mt-2 font-semibold underline" data-testid="button-retry-referrals">Retry</button></div>}
      {referrals && referrals.length === 0 && <p className="mt-4 rounded-xl bg-sand p-3 text-[13px] text-stone">No referrals yet. Selected programmes appear here once queued.</p>}
      {referrals && referrals.length > 0 && (
        <ul className="mt-4 space-y-3">
          {referrals.map((r) => {
            const s = REFERRAL_STATUS[r.status];
            return (
              <li key={r.id} className="rounded-xl border border-input p-3.5" data-testid={`card-referral-${r.id}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0"><p className="truncate font-semibold">{r.financierName}</p><p className="truncate text-[12.5px] text-stone">{r.facilityName} · {r.product}</p></div>
                  <span className={cn('whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ring-[1.5px]', s.cls)} data-testid={`status-referral-${r.id}`}>{s.label}</span>
                </div>
                <p className="mt-1.5 text-[12px] text-stone">{s.hint}{r.sentAt ? ` Sent ${format(new Date(r.sentAt), 'd MMM yyyy')}.` : ''}</p>
                {r.events.length > 0 && (
                  <ol className="mt-2.5 space-y-1.5 border-l-[1.5px] border-ink/20 pl-3">
                    {[...r.events].reverse().map((ev) => (
                      <li key={ev.id} className="text-[12.5px]">
                        <span className="font-semibold">{REFERRAL_STATUS[ev.status as keyof typeof REFERRAL_STATUS]?.label ?? ev.status}</span>
                        <span className="text-stone"> · {format(new Date(ev.createdAt), 'd MMM, HH:mm')}</span>
                        {ev.message && <p className="text-ink-2">{ev.message}</p>}
                      </li>
                    ))}
                  </ol>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
