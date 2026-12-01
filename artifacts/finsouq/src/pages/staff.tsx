import { useEffect, useState } from 'react';
import { Link, useSearch, useLocation } from 'wouter';
import { format } from 'date-fns';
import {
  useListStaffApplications, getListStaffApplicationsQueryKey, useListStaffApplicants, getListStaffApplicantsQueryKey,
  useListStaffInterests, getListStaffInterestsQueryKey, type StaffApplication, type ApplicationStatus,
} from '@workspace/api-client-react';
import { ArrowUpRight, PencilLine } from 'lucide-react';
import { PageShell } from '@/components/site';
import { useMe } from '@/lib/account';
import { fmtAED } from '@/lib/content';
import { STATUS, STATUS_KEYS } from '@/lib/status';
import { cn } from '@/lib/utils';
import { StaffConsoleLinks } from '@/components/staff-nav';
import { StaffExport } from '@/components/staff-export';
import { liveQuery, StatusPill, SearchBox, Pager, TableSkeleton, ErrorPanel, EmptyPanel, StaffApplicationEditor } from '@/components/staff-kit';

const TABS = [['applications', 'Applications'], ['applicants', 'Applicants'], ['interests', 'Saved interests']] as const;
type Tab = typeof TABS[number][0];

function useDebounced(v: string, ms = 300) {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v.trim()), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}

export default function Staff() {
  const me = useMe();
  const search = useSearch();
  const [, setLocation] = useLocation();
  const t = new URLSearchParams(search).get('tab');
  const tab: Tab = t === 'applicants' || t === 'interests' ? t : 'applications';
  return (
    <PageShell>
      <div className="bg-ink text-paper on-ink">
        <div className="mx-auto max-w-[1240px] px-6 pb-0 pt-12">
          <span className="eyebrow text-sun">Staff console · {me.role}</span>
          <h1 className="mt-2 text-[clamp(38px,6vw,68px)] font-black">Pipeline</h1>
          <p className="mt-2 max-w-xl text-[14px] text-[#a39d8a]">Move applications through workflow stages and keep internal notes. Credit decisions belong to the participating financial institution, never to this console.</p>
          <StaffConsoleLinks />
          <nav className="mt-8 flex gap-1 overflow-x-auto" aria-label="Staff sections">
            {TABS.map(([id, l]) => (
              <button key={id} onClick={() => setLocation(`/staff?tab=${id}`)} aria-current={tab === id ? 'page' : undefined} data-testid={`tab-${id}`}
                className={cn('whitespace-nowrap rounded-t-xl px-5 py-3 text-[14px] font-semibold transition-colors', tab === id ? 'bg-paper text-ink' : 'text-[#c9c2aa] hover:text-sun')}>{l}</button>
            ))}
          </nav>
        </div>
      </div>
      <div className="mx-auto max-w-[1240px] px-6 py-8">
        <div key={tab} className="animate-in fade-in slide-in-from-bottom-2 duration-300">
          {tab === 'applications' && <ApplicationsTab />}
          {tab === 'applicants' && <ApplicantsTab />}
          {tab === 'interests' && <InterestsTab />}
        </div>
      </div>
    </PageShell>
  );
}

function ApplicationsTab() {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<ApplicationStatus | ''>('');
  const [page, setPage] = useState(1);
  const search = useDebounced(q);
  useEffect(() => setPage(1), [search, status]);
  const params = { search: search || undefined, status: status || undefined, page };
  const { data, isLoading, isError, error, refetch, isFetching } = useListStaffApplications(params, { query: { queryKey: getListStaffApplicationsQueryKey(params), placeholderData: (p) => p, ...liveQuery } });
  const [editing, setEditing] = useState<StaffApplication | null>(null);
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <SearchBox value={q} onChange={setQ} placeholder="Search reference, company, email" testid="input-search-applications" />
        <select value={status} onChange={(e) => setStatus(e.target.value as ApplicationStatus | '')} className="rounded-full border-[1.5px] border-input bg-card px-4 py-2.5 text-[14px] font-semibold outline-none focus:border-ink" data-testid="select-status-filter">
          <option value="">All statuses</option>
          {STATUS_KEYS.map((k) => <option key={k} value={k}>{STATUS[k].label}</option>)}
        </select>
        <StaffExport filters={{ kind: 'applications', search: search || undefined, status: status || undefined }}
          disabled={!data || isError || isFetching || q.trim() !== search} />
      </div>
      {isLoading ? <TableSkeleton /> : isError ? <ErrorPanel error={error} onRetry={() => refetch()} fetching={isFetching} /> : data && data.items.length === 0 ? (
        <EmptyPanel title="No applications match." body={search || status ? 'Try a different search or clear the status filter.' : 'Saved intakes will appear here, including unclaimed legacy ones.'} />
      ) : data && (
        <>
          <div className="overflow-x-auto rounded-[20px] border-[1.5px] border-ink bg-card">
            <table className="w-full min-w-[820px] text-left text-[14px]">
              <thead className="border-b-[1.5px] border-ink bg-sand text-[11px] uppercase tracking-[0.1em] text-stone">
                <tr><th className="px-4 py-3">Reference</th><th className="px-4 py-3">Company</th><th className="px-4 py-3">Request</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Owner</th><th className="px-4 py-3">Updated</th><th className="px-4 py-3" /></tr>
              </thead>
              <tbody className={cn('transition-opacity', isFetching && 'opacity-70')}>
                {data.items.map((a) => (
                  <tr key={a.id} className="border-b border-border last:border-0 hover:bg-sun/15" data-testid={`row-application-${a.id}`}>
                    <td className="px-4 py-3 font-mono text-[13px] font-semibold">{a.reference}</td>
                    <td className="px-4 py-3"><div className="font-semibold">{a.companyName}</div><div className="text-[12.5px] text-stone">{a.email}</div></td>
                    <td className="px-4 py-3"><div className="font-display font-bold">{fmtAED(a.amount)}</div><div className="text-[12.5px] text-stone">{a.tenorMonths}m · {a.products.join(', ')}</div></td>
                    <td className="px-4 py-3"><StatusPill status={a.status} />{a.staffNotes && <div className="mt-1 max-w-[180px] truncate text-[12px] text-stone" title={a.staffNotes}>{a.staffNotes}</div>}</td>
                    <td className="px-4 py-3 text-[13px]">{a.applicantId ? <Link href={`/staff/applicants/${a.applicantId}`} className="inline-flex items-center gap-1 font-semibold underline decoration-sun decoration-[3px] underline-offset-2" data-testid={`link-owner-${a.id}`}>Applicant<ArrowUpRight className="h-3.5 w-3.5" /></Link> : <span className="rounded-full bg-muted px-2 py-0.5 text-[12px] font-semibold text-stone">Unclaimed</span>}</td>
                    <td className="px-4 py-3 text-[13px] text-stone">{format(new Date(a.updatedAt), 'd MMM, HH:mm')}</td>
                    <td className="px-4 py-3 text-right"><button onClick={() => setEditing(a)} className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-ink px-3 py-1.5 text-[13px] font-semibold hover:bg-ink hover:text-paper" data-testid={`button-manage-${a.id}`}><PencilLine className="h-3.5 w-3.5" />Manage</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} fetching={isFetching} />
        </>
      )}
      <StaffApplicationEditor app={editing} onClose={() => setEditing(null)} />
    </>
  );
}

function ApplicantsTab() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const search = useDebounced(q);
  useEffect(() => setPage(1), [search]);
  const params = { search: search || undefined, page };
  const { data, isLoading, isError, error, refetch, isFetching } = useListStaffApplicants(params, { query: { queryKey: getListStaffApplicantsQueryKey(params), placeholderData: (p) => p, ...liveQuery } });
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <SearchBox value={q} onChange={setQ} placeholder="Search email, company or contact" testid="input-search-applicants" />
        <StaffExport filters={{ kind: 'applicants', search: search || undefined }}
          disabled={!data || isError || isFetching || q.trim() !== search} />
      </div>
      {isLoading ? <TableSkeleton /> : isError ? <ErrorPanel error={error} onRetry={() => refetch()} fetching={isFetching} /> : data && data.items.length === 0 ? (
        <EmptyPanel title="No applicants found." body={search ? 'Nobody matches that search.' : 'Accounts appear here after someone signs up.'} />
      ) : data && (
        <>
          <ul className={cn('grid gap-3 transition-opacity md:grid-cols-2', isFetching && 'opacity-70')}>
            {data.items.map((u) => (
              <li key={u.id}>
                <Link href={`/staff/applicants/${u.id}`} className="group flex items-center gap-4 rounded-[16px] border-[1.5px] border-ink bg-card p-4 transition-transform hover:-translate-y-px" data-testid={`link-applicant-${u.id}`}>
                  <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-sun font-display font-bold ring-[1.5px] ring-ink">{(u.companyName || u.email).slice(0, 2).toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{u.companyName || 'No profile yet'}</span>
                    <span className="block truncate text-[13px] text-stone">{u.contactName ? `${u.contactName} · ` : ''}{u.email}</span>
                  </span>
                  {u.role !== 'applicant' && <span className="rounded-full bg-ink px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-sun">{u.role}</span>}
                  <span className="hidden text-[12px] text-stone sm:block">{format(new Date(u.createdAt), 'd MMM yyyy')}</span>
                  <ArrowUpRight className="h-4 w-4 opacity-40 transition-opacity group-hover:opacity-100" />
                </Link>
              </li>
            ))}
          </ul>
          <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} fetching={isFetching} />
        </>
      )}
    </>
  );
}

const KIND: Record<string, string> = { stock2capital: 'Stock2Capital', advisory: 'Advisory call', partner: 'Financier partner' };

function InterestsTab() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const search = useDebounced(q);
  useEffect(() => setPage(1), [search]);
  const params = { search: search || undefined, page };
  const { data, isLoading, isError, error, refetch, isFetching } = useListStaffInterests(params, { query: { queryKey: getListStaffInterestsQueryKey(params), placeholderData: (p) => p, ...liveQuery } });
  return (
    <>
      <div className="mb-5 flex"><SearchBox value={q} onChange={setQ} placeholder="Search company or email" testid="input-search-interests" /></div>
      <p className="mb-4 text-[13px] text-stone">Read-only. Interest forms are public submissions and record interest only; no payment or booking is attached.</p>
      {isLoading ? <TableSkeleton /> : isError ? <ErrorPanel error={error} onRetry={() => refetch()} fetching={isFetching} /> : data && data.items.length === 0 ? (
        <EmptyPanel title="No saved interests." body={search ? 'Nothing matches that search.' : 'Stock2Capital, advisory and partner forms will appear here.'} />
      ) : data && (
        <>
          <ul className={cn('space-y-3 transition-opacity', isFetching && 'opacity-70')}>
            {data.items.map((i) => (
              <li key={i.id} className="rounded-[16px] border-[1.5px] border-ink bg-card p-5" data-testid={`card-interest-${i.id}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5"><span className="rounded-full bg-sun px-2.5 py-0.5 text-[12px] font-bold ring-[1.5px] ring-ink">{KIND[i.kind] ?? i.kind}</span><b>{i.companyName}</b></div>
                  <span className="text-[12.5px] text-stone">{format(new Date(i.createdAt), 'd MMM yyyy, HH:mm')}</span>
                </div>
                <p className="mt-2 text-[13.5px]"><a href={`mailto:${i.email}`} className="underline decoration-sun decoration-[3px] underline-offset-2">{i.email}</a>{i.stockValue && <span className="text-stone"> · stock value {i.stockValue}</span>}</p>
                {i.message && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-sand p-3 text-[13.5px] text-ink-2">{i.message}</p>}
              </li>
            ))}
          </ul>
          <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} fetching={isFetching} />
        </>
      )}
    </>
  );
}
