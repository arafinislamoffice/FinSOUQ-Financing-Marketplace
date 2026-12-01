import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  useListStaffAdvantageRequests, getListStaffAdvantageRequestsQueryKey, useUpdateAdvantageRequest, getListAdvantageRequestsQueryKey,
  type AdvantageRequest, type AdvantageRequestStatus,
} from '@workspace/api-client-react';
import { Loader2 } from 'lucide-react';
import { PageShell } from '@/components/site';
import { StaffHeader } from '@/components/staff-nav';
import { liveQuery, TableSkeleton, ErrorPanel, EmptyPanel } from '@/components/staff-kit';
import { useToast } from '@/hooks/use-toast';
import { errorMessage } from '@/lib/content';
import { ADVANTAGE_STATUS, ADVANTAGE_KEYS } from '@/lib/referrals';
import { cn } from '@/lib/utils';

export default function StaffAdvantage() {
  const q = useListStaffAdvantageRequests({ query: { queryKey: getListStaffAdvantageRequestsQueryKey(), ...liveQuery } });
  return (
    <PageShell>
      <StaffHeader eyebrow="Staff console" title="Advantage requests" sub="Independent Bluebay Credit Review Service requests. Unrelated to financier matching or referrals. No payment is collected on this site." />
      <div className="mx-auto max-w-[1240px] px-6 py-8">
        {q.isLoading ? <TableSkeleton /> : q.isError ? <ErrorPanel error={q.error} onRetry={() => q.refetch()} fetching={q.isFetching} /> : q.data && q.data.length === 0 ? (
          <EmptyPanel title="No Advantage requests." body="Requests submitted from the Advantage page appear here." />
        ) : (
          <ul className={cn('grid gap-4 md:grid-cols-2 transition-opacity', q.isFetching && 'opacity-80')}>
            {q.data?.map((r) => <Row key={r.id} r={r} />)}
          </ul>
        )}
      </div>
    </PageShell>
  );
}

function Row({ r }: { r: AdvantageRequest }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  // Local state initialised once per row; polling does not clobber edits.
  const [status, setStatus] = useState<AdvantageRequestStatus>(r.status);
  const [pub, setPub] = useState(r.publicUpdate);
  const upd = useUpdateAdvantageRequest();
  const dirty = status !== r.status || pub !== r.publicUpdate;
  const save = () => upd.mutate({ id: r.id, data: { status, publicUpdate: pub.trim() } }, {
    onSuccess: (n) => {
      qc.setQueryData<AdvantageRequest[]>(getListStaffAdvantageRequestsQueryKey(), (old) => old?.map((x) => x.id === n.id ? n : x));
      qc.invalidateQueries({ queryKey: getListStaffAdvantageRequestsQueryKey() });
      qc.invalidateQueries({ queryKey: getListAdvantageRequestsQueryKey() });
      setStatus(n.status); setPub(n.publicUpdate);
      toast({ title: 'Advantage request updated', description: r.email });
    },
    onError: (e) => toast({ title: 'Update failed', description: errorMessage(e), variant: 'destructive' }),
  });
  return (
    <li className="rounded-[18px] border-[1.5px] border-ink bg-card p-5" data-testid={`card-staff-advantage-${r.id}`}>
      <div className="flex items-center justify-between gap-2">
        <a href={`mailto:${r.email}`} className="truncate font-semibold underline decoration-sun decoration-[3px] underline-offset-2">{r.email}</a>
        <span className={cn('rounded-full px-2.5 py-0.5 text-[12px] font-bold ring-[1.5px]', ADVANTAGE_STATUS[r.status].cls)}>{ADVANTAGE_STATUS[r.status].label}</span>
      </div>
      <p className="mt-1 text-[12px] text-stone">Requested {format(new Date(r.createdAt), 'd MMM yyyy, HH:mm')} · updated {format(new Date(r.updatedAt), 'd MMM, HH:mm')}</p>
      {r.message && <p className="mt-3 whitespace-pre-wrap rounded-lg bg-sand p-3 text-[13.5px]">{r.message}</p>}
      <div className="mt-4 flex flex-wrap gap-1.5">
        {ADVANTAGE_KEYS.map((k) => <button key={k} type="button" aria-pressed={status === k} onClick={() => setStatus(k)} className={cn('rounded-full border-[1.5px] px-3 py-1 text-[12.5px] font-semibold', status === k ? 'border-ink bg-ink text-paper' : 'border-input')} data-testid={`button-adv-status-${r.id}-${k}`}>{ADVANTAGE_STATUS[k].label}</button>)}
      </div>
      <label className="mt-3 block"><span className="mb-1 block text-[11px] font-bold uppercase tracking-[0.08em] text-stone">Update shown to applicant</span>
        <textarea rows={2} maxLength={2000} value={pub} onChange={(e) => setPub(e.target.value)} className="w-full rounded-[10px] border-[1.5px] border-input bg-paper px-3 py-2 text-[14px] outline-none focus:border-ink" data-testid={`input-adv-update-${r.id}`} />
      </label>
      <button onClick={save} disabled={!dirty || upd.isPending} className="mt-3 inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-paper disabled:opacity-40" data-testid={`button-adv-save-${r.id}`}>{upd.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Save</button>
    </li>
  );
}
