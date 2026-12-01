import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  useListStaffReferrals, getListStaffReferralsQueryKey, useGetStaffReferral, getGetStaffReferralQueryKey, useUpdateStaffReferral,
  getListApplicationReferralsQueryKey, type ReferralStatus, type StaffReferral,
} from '@workspace/api-client-react';
import { ArrowLeft, ArrowUpRight, Loader2, Lock, Eye } from 'lucide-react';
import { PageShell } from '@/components/site';
import { StaffHeader } from '@/components/staff-nav';
import { liveQuery, SearchBox, Pager, TableSkeleton, ErrorPanel, EmptyPanel } from '@/components/staff-kit';
import { useToast } from '@/hooks/use-toast';
import { errorMessage, fmtAED } from '@/lib/content';
import { STATUS } from '@/lib/status';
import { REFERRAL_STATUS, REFERRAL_KEYS } from '@/lib/referrals';
import { cn } from '@/lib/utils';

function useDebounced(v: string, ms = 300) {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v.trim()), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}
function Pill({ s }: { s: ReferralStatus }) {
  return <span className={cn('inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-bold ring-[1.5px]', REFERRAL_STATUS[s].cls)}>{REFERRAL_STATUS[s].label}</span>;
}

export function StaffReferrals() {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const search = useDebounced(q);
  useEffect(() => setPage(1), [search, status]);
  const params = { search: search || undefined, status: status || undefined, page };
  const { data, isLoading, isError, error, refetch, isFetching } = useListStaffReferrals(params, { query: { queryKey: getListStaffReferralsQueryKey(params), placeholderData: (p) => p, ...liveQuery } });
  return (
    <PageShell>
      <StaffHeader eyebrow="Staff console" title="Referral queue" sub="Applicant-consented requests to specific financiers. FinSOUQ staff forward them manually outside this site, then record what happened. Nothing here sends email or connects to a financier system." />
      <div className="mx-auto max-w-[1240px] px-6 py-8">
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <SearchBox value={q} onChange={setQ} placeholder="Search reference, company or financier" testid="input-search-referrals" />
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-full border-[1.5px] border-input bg-card px-4 py-2.5 text-[14px] font-semibold outline-none focus:border-ink" data-testid="select-referral-status">
            <option value="">All statuses</option>
            {REFERRAL_KEYS.map((k) => <option key={k} value={k}>{REFERRAL_STATUS[k].label}</option>)}
          </select>
        </div>
        {isLoading ? <TableSkeleton /> : isError ? <ErrorPanel error={error} onRetry={() => refetch()} fetching={isFetching} /> : data && data.items.length === 0 ? (
          <EmptyPanel title="No referrals match." body={search || status ? 'Try another search or clear the filter.' : 'When applicants consent to forwarding, their requests are queued here.'} />
        ) : data && (
          <>
            <div className="overflow-x-auto rounded-[20px] border-[1.5px] border-ink bg-card">
              <table className="w-full min-w-[860px] text-left text-[14px]">
                <thead className="border-b-[1.5px] border-ink bg-sand text-[11px] uppercase tracking-[0.1em] text-stone">
                  <tr><th className="px-4 py-3">Reference</th><th className="px-4 py-3">Company</th><th className="px-4 py-3">Financier / programme</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Follow-up</th><th className="px-4 py-3">Updated</th><th className="px-4 py-3" /></tr>
                </thead>
                <tbody className={cn('transition-opacity', isFetching && 'opacity-70')}>
                  {data.items.map((r) => (
                    <tr key={r.id} className="border-b border-border last:border-0 hover:bg-sun/15" data-testid={`row-referral-${r.id}`}>
                      <td className="px-4 py-3 font-mono text-[13px] font-semibold">{r.reference}</td>
                      <td className="px-4 py-3 font-semibold">{r.companyName}</td>
                      <td className="px-4 py-3"><div className="font-semibold">{r.financierName}</div><div className="text-[12.5px] text-stone">{r.facilityName} · {r.product}</div></td>
                      <td className="px-4 py-3"><Pill s={r.status} /></td>
                      <td className="px-4 py-3 text-[13px]">{r.nextFollowUpAt ? <span className={cn(new Date(r.nextFollowUpAt) < new Date() && 'font-bold text-destructive')}>{format(new Date(r.nextFollowUpAt), 'd MMM, HH:mm')}</span> : <span className="text-stone">None</span>}</td>
                      <td className="px-4 py-3 text-[13px] text-stone">{format(new Date(r.updatedAt), 'd MMM, HH:mm')}</td>
                      <td className="px-4 py-3 text-right"><Link href={`/staff/referrals/${r.id}`} className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-ink px-3 py-1.5 text-[13px] font-semibold hover:bg-ink hover:text-paper" data-testid={`link-referral-${r.id}`}>Open<ArrowUpRight className="h-3.5 w-3.5" /></Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} fetching={isFetching} />
          </>
        )}
      </div>
    </PageShell>
  );
}

const toLocal = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export function StaffReferralDetail() {
  const { id = '' } = useParams<{ id: string }>();
  const q = useGetStaffReferral(id, { query: { queryKey: getGetStaffReferralQueryKey(id), ...liveQuery } });
  return (
    <PageShell>
      <div className="on-ink bg-ink text-paper">
        <div className="mx-auto max-w-[1240px] px-6 pb-8 pt-12">
          <Link href="/staff/referrals" className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#c9c2aa] hover:text-sun" data-testid="link-back-referrals"><ArrowLeft className="h-4 w-4" />Referral queue</Link>
          {q.data ? (
            <>
              <span className="eyebrow text-sun">{q.data.reference} · referral</span>
              <h1 className="mt-2 text-[clamp(32px,5vw,56px)] font-black">{q.data.companyName} <span className="text-sun">to</span> {q.data.financierName}</h1>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-[#c9c2aa]"><Pill s={q.data.status} /><span>{q.data.facilityName} · {q.data.product}</span>{q.data.sentAt && <span>· sent {format(new Date(q.data.sentAt), 'd MMM yyyy, HH:mm')}</span>}</div>
            </>
          ) : <h1 className="text-[clamp(32px,5vw,56px)] font-black">Referral</h1>}
        </div>
      </div>
      <div className="mx-auto max-w-[1240px] px-6 py-8">
        {q.isLoading ? <TableSkeleton /> : q.isError ? <ErrorPanel error={q.error} onRetry={() => q.refetch()} fetching={q.isFetching} /> : q.data && <Detail r={q.data} />}
      </div>
    </PageShell>
  );
}

function Detail({ r }: { r: StaffReferral }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const app = r.snapshot.application;
  const f = r.snapshot.financier;
  const appLocked = r.applicationStatus === 'withdrawn' || r.applicationStatus === 'closed';
  const [status, setStatus] = useState<ReferralStatus>(r.status);
  const [message, setMessage] = useState('');
  const [note, setNote] = useState('');
  const [follow, setFollow] = useState(toLocal(r.nextFollowUpAt));
  const [confirmed, setConfirmed] = useState(false);
  const [err, setErr] = useState('');
  const initFor = useRef(r.id);
  useEffect(() => {
    if (initFor.current !== r.id) { initFor.current = r.id; setStatus(r.status); setFollow(toLocal(r.nextFollowUpAt)); setMessage(''); setNote(''); setConfirmed(false); }
  }, [r.id, r.status, r.nextFollowUpAt]);

  const needsConfirm = !['queued', 'cancelled', 'closed'].includes(status) && !r.sentAt;
  const qLabel = new Map((r.snapshot.questions ?? []).map((x) => [x.key, x]));
  const allowed = (k: ReferralStatus) => (k === 'queued' && !!r.sentAt) ? false : (!appLocked || k === 'cancelled' || k === 'closed');
  const upd = useUpdateStaffReferral();
  const save = () => {
    setErr('');
    if (needsConfirm && !confirmed) return setErr('Confirm that you have actually forwarded this request to the financier outside FinSOUQ.');
    if (!allowed(status)) return setErr('The application is withdrawn or closed: this referral can only be cancelled or closed.');
    upd.mutate({ id: r.id, data: { status, message: message.trim(), internalNote: note.trim(), nextFollowUpAt: follow ? new Date(follow).toISOString() : null, forwardingConfirmed: needsConfirm ? confirmed : !!r.sentAt } }, {
      onSuccess: (n) => {
        qc.setQueryData(getGetStaffReferralQueryKey(r.id), n);
        qc.invalidateQueries({ predicate: (x) => typeof x.queryKey[0] === 'string' && x.queryKey[0].startsWith('/api/staff/referrals') });
        qc.invalidateQueries({ queryKey: getListApplicationReferralsQueryKey(n.applicationId) });
        setStatus(n.status); setFollow(toLocal(n.nextFollowUpAt)); setMessage(''); setNote(''); setConfirmed(false);
        toast({ title: 'Referral updated', description: REFERRAL_STATUS[n.status].label });
      },
      onError: (e) => setErr(errorMessage(e, 'Could not update referral.')),
    });
  };

  const timeline = [...r.staffEvents].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_400px]">
      <div className="min-w-0 space-y-5">
        <Card title="Consented application snapshot" aside={<span className="text-[12px] text-stone">Consented {format(new Date(r.snapshot.consentedAt), 'd MMM yyyy, HH:mm')}</span>}>
          <dl className="grid gap-3 text-[14px] sm:grid-cols-2">
            <D k="Company" v={app.companyName} /><D k="Reference" v={app.reference} />
            <D k="Authority / sector" v={`${app.authority} · ${app.sector}`} /><D k="Current application status" v={STATUS[r.applicationStatus].label} />
            <D k="Contact" v={`${app.email} · ${app.mobile}`} /><D k="Request" v={`${fmtAED(app.amount)} · ${app.tenorMonths} months`} />
            <D k="Products" v={app.products.join(', ')} /><D k="Documents ready" v={`${app.documentsReady.length}/5${app.documentsReady.length ? ` · ${app.documentsReady.join(', ')}` : ''}`} />
          </dl>
          {appLocked && <p className="mt-4 rounded-xl bg-muted p-3 text-[13px] font-semibold" data-testid="text-app-withdrawn">The applicant withdrew this application. Do not send it; only cancel or close.</p>}
        </Card>
        <Card title="Checklist answers">
          {r.snapshot.answers.length === 0 ? <p className="text-stone">No answers recorded.</p> : (
            <ul className="divide-y divide-border text-[14px]">
              {r.snapshot.answers.map((a) => <li key={a.key} className="flex justify-between gap-4 py-2"><span className="text-[13.5px]">{qLabel.get(a.key)?.label ?? 'Question no longer configured'}{qLabel.get(a.key)?.product && <span className="ml-2 text-[11.5px] text-stone">{qLabel.get(a.key)?.product}</span>}</span><b className="text-right">{a.value === 'true' ? 'Yes' : a.value === 'false' ? 'No' : a.value}</b></li>)}
            </ul>
          )}
        </Card>
        <Card title="Matched financier snapshot" aside={<span className="font-mono text-[12px] text-stone">rev {f.revision}</span>}>
          <dl className="grid gap-3 text-[14px] sm:grid-cols-2">
            <D k="Financier" v={`${f.financierName} (${f.type === 'bank' ? 'Bank' : 'Finance company'})`} /><D k="Programme" v={`${f.facilityName} · ${f.product}`} />
            <D k="Contact" v={[f.contactName, f.contactEmail, f.phone].filter(Boolean).join(' · ') || 'Not provided'} /><D k="Website" v={f.website || 'Not provided'} />
            <D k="Licence" v={f.licenceReference || 'Not provided'} />
          </dl>
          {f.description && <p className="mt-3 text-[13.5px] text-stone">{f.description}</p>}
        </Card>
        <Card title="History">
          <ol className="space-y-3">
            {timeline.map((ev) => (
              <li key={ev.id} className="rounded-xl border border-input p-3.5 text-[13.5px]">
                <div className="flex flex-wrap items-center gap-2"><Pill s={ev.status as ReferralStatus} /><span className="text-[12px] text-stone">{format(new Date(ev.createdAt), 'd MMM yyyy, HH:mm')}</span></div>
                {ev.message && <p className="mt-2 flex gap-2"><Eye className="mt-0.5 h-3.5 w-3.5 flex-none text-stone" /><span>{ev.message}</span></p>}
                {ev.internalNote && <p className="mt-2 flex gap-2 rounded-lg bg-sand p-2"><Lock className="mt-0.5 h-3.5 w-3.5 flex-none" /><span>{ev.internalNote}</span></p>}
              </li>
            ))}
          </ol>
          <p className="mt-3 text-[12px] text-stone"><Eye className="inline h-3 w-3" /> visible to applicant · <Lock className="inline h-3 w-3" /> staff only</p>
        </Card>
      </div>

      <aside className="lg:sticky lg:top-[96px] lg:self-start">
        <div className="rounded-[20px] border-[1.5px] border-ink bg-card p-5 shadow-[6px_6px_0_0_#12100a]">
          <h2 className="text-lg font-extrabold">Record an update</h2>
          <p className="mt-1 text-[12.5px] text-stone">You forward externally. This only records what happened; no email is sent.</p>
          <fieldset className="mt-4">
            <legend className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-stone">Status</legend>
            <div className="flex flex-wrap gap-1.5">
              {REFERRAL_KEYS.map((k) => (
                <button key={k} type="button" disabled={!allowed(k)} aria-pressed={status === k} onClick={() => setStatus(k)} data-testid={`button-ref-status-${k}`}
                  className={cn('rounded-full border-[1.5px] px-2.5 py-1 text-[12.5px] font-semibold transition-colors disabled:opacity-30', status === k ? 'border-ink bg-ink text-paper' : 'border-input hover:border-ink')}>{REFERRAL_STATUS[k].label}</button>
              ))}
            </div>
          </fieldset>
          {needsConfirm && (
            <label className="mt-4 flex cursor-pointer gap-3 rounded-xl bg-sun/40 p-3 text-[13px] animate-in fade-in">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-ink" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} data-testid="checkbox-forwarding-confirmed" />
              <span>I confirm I have forwarded this application to {r.financierName} outside FinSOUQ.</span>
            </label>
          )}
          <label className="mt-4 block"><span className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-stone"><Eye className="h-3 w-3" />Message to applicant</span>
            <textarea rows={3} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} className="w-full rounded-[10px] border-[1.5px] border-input bg-paper px-3 py-2 text-[14px] outline-none focus:border-ink" data-testid="input-ref-message" />
          </label>
          <label className="mt-3 block"><span className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-stone"><Lock className="h-3 w-3" />Internal note (staff only)</span>
            <textarea rows={3} maxLength={5000} value={note} onChange={(e) => setNote(e.target.value)} className="w-full rounded-[10px] border-[1.5px] border-dashed border-ink/40 bg-sand px-3 py-2 text-[14px] outline-none focus:border-ink" data-testid="input-ref-note" />
          </label>
          <label className="mt-3 block"><span className="mb-1 block text-[11px] font-bold uppercase tracking-[0.08em] text-stone">Next follow-up</span>
            <div className="flex gap-2">
              <input type="datetime-local" value={follow} onChange={(e) => setFollow(e.target.value)} className="min-w-0 flex-1 rounded-[10px] border-[1.5px] border-input bg-paper px-3 py-2 text-[14px] outline-none focus:border-ink" data-testid="input-ref-followup" />
              {follow && <button type="button" onClick={() => setFollow('')} className="rounded-[10px] border-[1.5px] border-input px-3 text-[13px] font-semibold" data-testid="button-clear-followup">Clear</button>}
            </div>
          </label>
          {err && <p role="alert" className="mt-3 text-sm font-medium text-destructive" data-testid="text-error">{err}</p>}
          <button onClick={save} disabled={upd.isPending} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink py-3 font-semibold text-paper disabled:opacity-60" data-testid="button-save-referral">{upd.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Save update</button>
        </div>
      </aside>
    </div>
  );
}

function Card({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return <section className="rounded-[20px] border-[1.5px] border-ink bg-card p-5 sm:p-6"><div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-extrabold">{title}</h2>{aside}</div>{children}</section>;
}
function D({ k, v }: { k: string; v: string }) {
  return <div><dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-stone">{k}</dt><dd className="break-words font-semibold">{v}</dd></div>;
}
