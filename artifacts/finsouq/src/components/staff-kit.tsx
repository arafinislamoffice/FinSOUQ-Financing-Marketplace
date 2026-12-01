import { useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { useUpdateStaffApplication, getListApplicationsQueryKey, type StaffApplication, type ApplicationStatus } from '@workspace/api-client-react';
import { ChevronLeft, ChevronRight, Loader2, RotateCw, Search, Inbox } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { errorMessage, fmtAED } from '@/lib/content';
import { STATUS, STATUS_KEYS } from '@/lib/status';
import { cn } from '@/lib/utils';

export const liveQuery = { refetchOnMount: 'always' as const, staleTime: 15_000, refetchInterval: 45_000 };

export function useInvalidateStaff() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === 'string' && q.queryKey[0].startsWith('/api/staff') });
    qc.invalidateQueries({ queryKey: getListApplicationsQueryKey() });
  };
}

export function StatusPill({ status }: { status: ApplicationStatus }) {
  const s = STATUS[status];
  return <span className={cn('inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-bold ring-[1.5px]', s.cls)}>{s.label}</span>;
}

export function SearchBox({ value, onChange, placeholder, testid }: { value: string; onChange: (v: string) => void; placeholder: string; testid: string }) {
  return (
    <label className="relative flex min-w-[220px] flex-1 items-center">
      <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-stone" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} maxLength={200}
        className="w-full rounded-full border-[1.5px] border-input bg-card py-2.5 pl-10 pr-4 text-[14px] outline-none transition-colors focus:border-ink" data-testid={testid} />
    </label>
  );
}

export function Pager({ page, pageSize, total, onPage, fetching }: { page: number; pageSize: number; total: number; onPage: (p: number) => void; fetching?: boolean }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total ? (page - 1) * pageSize + 1 : 0;
  return (
    <div className="mt-5 flex items-center justify-between gap-3 text-[13px]">
      <span className="text-stone" data-testid="text-pager">{from}–{Math.min(page * pageSize, total)} of {total}{fetching && <Loader2 className="ml-2 inline h-3.5 w-3.5 animate-spin" />}</span>
      <div className="flex items-center gap-1.5">
        <button disabled={page <= 1} onClick={() => onPage(page - 1)} className="grid h-9 w-9 place-items-center rounded-full border-[1.5px] border-ink disabled:opacity-30" aria-label="Previous page" data-testid="button-prev-page"><ChevronLeft className="h-4 w-4" /></button>
        <span className="min-w-[64px] text-center font-mono font-semibold">{page} / {pages}</span>
        <button disabled={page >= pages} onClick={() => onPage(page + 1)} className="grid h-9 w-9 place-items-center rounded-full border-[1.5px] border-ink disabled:opacity-30" aria-label="Next page" data-testid="button-next-page"><ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return <div className="space-y-2" aria-busy="true">{Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-14 w-full rounded-xl" />)}</div>;
}

export function ErrorPanel({ error, onRetry, fetching }: { error: unknown; onRetry: () => void; fetching?: boolean }) {
  return (
    <div className="rounded-[20px] border-[1.5px] border-ink bg-card p-8 text-center" role="alert">
      <h3 className="text-xl font-bold">Could not load this list.</h3>
      <p className="mt-2 text-stone">{errorMessage(error)}</p>
      <button onClick={onRetry} className="mt-5 inline-flex items-center gap-2 rounded-full border-[1.5px] border-ink bg-ink px-5 py-2.5 font-semibold text-paper" data-testid="button-retry-list"><RotateCw className={cn('h-4 w-4', fetching && 'animate-spin')} />Try again</button>
    </div>
  );
}

export function EmptyPanel({ title, body }: { title: string; body: ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-[20px] border-[1.5px] border-dashed border-ink/40 bg-card p-12 text-center">
      <div className="grid-bg absolute inset-0 opacity-50" aria-hidden />
      <div className="relative">
        <div className="mx-auto mb-4 grid h-12 w-12 rotate-[-4deg] place-items-center rounded-xl bg-sun ring-[1.5px] ring-ink"><Inbox className="h-6 w-6" /></div>
        <h3 className="text-xl font-extrabold">{title}</h3>
        <p className="mx-auto mt-2 max-w-sm text-[14px] text-stone">{body}</p>
      </div>
    </div>
  );
}

export function StaffApplicationEditor({ app, onClose }: { app: StaffApplication | null; onClose: () => void }) {
  return (
    <Dialog open={!!app} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-[20px] border-[1.5px] border-ink bg-paper p-7 sm:max-w-[620px]">
        {app && <EditorBody key={app.id + app.updatedAt} app={app} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function EditorBody({ app, onClose }: { app: StaffApplication; onClose: () => void }) {
  const [status, setStatus] = useState<ApplicationStatus>(app.status);
  const [notes, setNotes] = useState(app.staffNotes);
  const { toast } = useToast();
  const invalidate = useInvalidateStaff();
  const update = useUpdateStaffApplication({
    mutation: {
      onSuccess: (a) => { invalidate(); toast({ title: 'Application updated', description: `${a.reference} · ${STATUS[a.status].label}` }); onClose(); },
      onError: (e) => toast({ title: 'Could not update', description: errorMessage(e), variant: 'destructive' }),
    },
  });
  return (
    <>
      <DialogTitle className="font-display text-2xl font-extrabold">{app.companyName}</DialogTitle>
      <DialogDescription className="text-stone"><span className="font-mono">{app.reference}</span> · {fmtAED(app.amount)} · {app.tenorMonths} months · {app.products.join(', ')}</DialogDescription>
      <dl className="mt-4 grid gap-3 rounded-xl bg-sand p-4 text-[13.5px] sm:grid-cols-2">
        <div><dt className="eyebrow text-stone">Contact</dt><dd>{app.email}<br />{app.mobile}</dd></div>
        <div><dt className="eyebrow text-stone">Indicative pre-check</dt><dd className="font-semibold">{app.screening.eligible ? app.screening.label : 'Pre-check flagged'}</dd></div>
        <div><dt className="eyebrow text-stone">Documents ready</dt><dd>{app.documentsReady.length}/5 {app.documentsReady.length ? `· ${app.documentsReady.join(', ')}` : ''}</dd></div>
        <div><dt className="eyebrow text-stone">Owner</dt><dd>{app.applicantId ? 'Linked account' : 'Unclaimed (legacy browser intake)'}</dd></div>
      </dl>
      <fieldset className="mt-5">
        <legend className="mb-2 text-[12px] font-bold uppercase tracking-[0.08em] text-stone">Workflow status</legend>
        <div className="flex flex-wrap gap-1.5">
          {STATUS_KEYS.map((k) => (
            <button key={k} type="button" aria-pressed={status === k} onClick={() => setStatus(k)} data-testid={`button-status-${k}`}
              className={cn('rounded-full border-[1.5px] px-3 py-1.5 text-[13px] font-semibold transition-colors', status === k ? 'border-ink bg-ink text-sun' : 'border-input bg-card hover:border-ink')}>{STATUS[k].label}</button>
          ))}
        </div>
      </fieldset>
      <label className="mt-5 block">
        <span className="mb-1.5 block text-[12px] font-bold uppercase tracking-[0.08em] text-stone">Internal notes <span className="normal-case tracking-normal opacity-70">(staff only)</span></span>
        <textarea rows={5} maxLength={5000} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-[10px] border-[1.5px] border-input bg-card px-3.5 py-3 text-[14px] outline-none focus:border-ink" data-testid="input-staff-notes" />
        <span className="mt-1 block text-right font-mono text-[11px] text-stone">{notes.length}/5000</span>
      </label>
      <p className="text-[12.5px] text-stone">Workflow status only. Credit approval is made solely by the participating licensed financial institution. Last updated {format(new Date(app.updatedAt), 'd MMM yyyy, HH:mm')}.</p>
      <div className="mt-5 flex justify-end gap-2">
        <button onClick={onClose} className="rounded-full border-[1.5px] border-ink px-5 py-2.5 font-semibold" data-testid="button-cancel-staff-edit">Cancel</button>
        <button onClick={() => update.mutate({ id: app.id, data: { status, staffNotes: notes } })} disabled={update.isPending || (status === app.status && notes === app.staffNotes)}
          className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-ink bg-ink px-5 py-2.5 font-semibold text-paper disabled:opacity-50" data-testid="button-save-staff-edit">
          {update.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Save changes
        </button>
      </div>
    </>
  );
}
