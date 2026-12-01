import { useState } from 'react';
import { Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  useListApplications, useUpdateApplication, useDeleteApplication, getListApplicationsQueryKey,
  type Application, type ApplicationInputDocumentsReadyItem,
} from '@workspace/api-client-react';
import { Loader2, RotateCw, Lock, FileCheck2, Trash2, Undo2, Plus } from 'lucide-react';
import { PageShell } from '@/components/site';
import { DocChecklist } from '@/pages/apply';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { errorMessage, fmtAED } from '@/lib/content';
import { cn } from '@/lib/utils';

const STATUS: Record<Application['status'], { label: string; cls: string }> = {
  intake_saved: { label: 'Intake saved', cls: 'bg-sun text-ink ring-ink' },
  not_eligible: { label: 'Not yet eligible', cls: 'bg-paper text-ink ring-ink' },
  withdrawn: { label: 'Withdrawn', cls: 'bg-muted text-stone ring-input' },
};

export default function Applications() {
  const { data, isLoading, isError, error, refetch, isFetching } = useListApplications();
  const qc = useQueryClient();
  const { toast } = useToast();
  const invalidate = () => qc.invalidateQueries({ queryKey: getListApplicationsQueryKey() });
  const update = useUpdateApplication({ mutation: { onSuccess: invalidate } });
  const del = useDeleteApplication({ mutation: { onSuccess: invalidate } });

  const [editing, setEditing] = useState<Application | null>(null);
  const [docs, setDocs] = useState<ApplicationInputDocumentsReadyItem[]>([]);
  const [confirm, setConfirm] = useState<{ kind: 'withdraw' | 'delete'; app: Application } | null>(null);

  const saveDocs = () => {
    if (!editing) return;
    update.mutate({ id: editing.id, data: { documentsReady: docs } }, {
      onSuccess: () => { setEditing(null); toast({ title: 'Checklist updated', description: `${docs.length} of 5 documents marked ready.` }); },
      onError: (e) => toast({ title: 'Could not update', description: errorMessage(e), variant: 'destructive' }),
    });
  };
  const runConfirm = () => {
    if (!confirm) return;
    const { kind, app } = confirm;
    const done = { onSuccess: () => { setConfirm(null); toast({ title: kind === 'withdraw' ? 'Application withdrawn' : 'Application deleted', description: app.reference }); },
      onError: (e: unknown) => { setConfirm(null); toast({ title: 'Action failed', description: errorMessage(e), variant: 'destructive' }); } };
    if (kind === 'withdraw') update.mutate({ id: app.id, data: { status: 'withdrawn' } }, done);
    else del.mutate({ id: app.id }, done);
  };

  return (
    <PageShell>
      <div className="bg-sun">
        <div className="mx-auto flex max-w-[1100px] flex-wrap items-end justify-between gap-6 px-6 pb-10 pt-12">
          <div>
            <span className="eyebrow text-umber">This browser only</span>
            <h1 className="mt-2 text-[clamp(38px,6vw,72px)] font-black">My applications</h1>
          </div>
          <Link href="/apply" className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-ink bg-ink px-5 py-3 font-semibold text-paper" data-testid="link-new-application"><Plus className="h-4 w-4" />New pre-check</Link>
        </div>
      </div>

      <div className="mx-auto max-w-[1100px] px-6 py-10">
        <div className="mb-8 flex gap-3 rounded-xl border border-dashed border-ink/30 bg-sand p-4 text-[13.5px] text-ink-2">
          <Lock className="mt-0.5 h-4 w-4 flex-none" />
          <p>There are no accounts yet. Applications are tied to an anonymous, secure cookie in this browser. Clearing cookies or switching device means you will not see them here. Nothing listed has been sent to any bank, no credit report has been retrieved and no emails or payments are connected.</p>
        </div>

        {isLoading && (
          <div className="space-y-4" aria-busy="true" aria-label="Loading applications">
            {[0, 1].map((i) => <div key={i} className="rounded-[20px] border border-input bg-card p-6"><Skeleton className="mb-3 h-5 w-40" /><Skeleton className="mb-6 h-8 w-2/3" /><Skeleton className="h-16 w-full" /></div>)}
          </div>
        )}

        {isError && (
          <div className="rounded-[20px] border-[1.5px] border-ink bg-card p-8 text-center" role="alert">
            <h2 className="text-2xl font-bold">Could not load your applications.</h2>
            <p className="mt-2 text-stone">{errorMessage(error)}</p>
            <button onClick={() => refetch()} className="mt-5 inline-flex items-center gap-2 rounded-full border-[1.5px] border-ink bg-ink px-5 py-3 font-semibold text-paper" data-testid="button-retry">
              <RotateCw className={cn('h-4 w-4', isFetching && 'animate-spin')} />Try again
            </button>
          </div>
        )}

        {data && data.length === 0 && (
          <div className="relative overflow-hidden rounded-[20px] border-[1.5px] border-ink bg-card p-10 text-center sm:p-16" data-testid="empty-applications">
            <div className="grid-bg absolute inset-0 opacity-60" aria-hidden />
            <div className="relative">
              <div className="mx-auto mb-6 grid h-16 w-16 rotate-[-4deg] place-items-center rounded-2xl bg-sun ring-[1.5px] ring-ink"><FileCheck2 className="h-8 w-8" /></div>
              <h2 className="text-3xl font-extrabold">Nothing saved in this browser yet.</h2>
              <p className="mx-auto mt-3 max-w-md text-stone">Run the four-minute pre-check. When you save, the intake appears here with its reference and readiness checklist.</p>
              <Link href="/apply" className="mt-7 inline-flex items-center gap-2 rounded-full border-[1.5px] border-ink bg-ink px-6 py-3.5 font-semibold text-paper" data-testid="link-empty-start">Start your pre-check</Link>
            </div>
          </div>
        )}

        {data && data.length > 0 && (
          <ul className="space-y-5">
            {data.map((a, idx) => {
              const s = STATUS[a.status];
              const withdrawn = a.status === 'withdrawn';
              return (
                <li key={a.id} className={cn('rounded-[20px] border-[1.5px] border-ink bg-card p-6 animate-in fade-in slide-in-from-bottom-2 sm:p-8', withdrawn && 'opacity-75')} style={{ animationDelay: `${idx * 60}ms` }} data-testid={`card-application-${a.id}`}>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono text-sm font-semibold" data-testid={`text-reference-${a.id}`}>{a.reference}</span>
                        <span className={cn('rounded-full px-2.5 py-0.5 text-[12px] font-bold ring-[1.5px]', s.cls)} data-testid={`status-application-${a.id}`}>{s.label}</span>
                      </div>
                      <h2 className="mt-2 text-[28px] font-extrabold">{a.companyName}</h2>
                      <p className="text-[13.5px] text-stone">{a.authority} · {a.sector} · saved {format(new Date(a.createdAt), 'd MMM yyyy, HH:mm')}</p>
                    </div>
                    <div className="text-right">
                      <div className="font-display text-2xl font-bold">{fmtAED(a.amount)}</div>
                      <div className="text-[13px] text-stone">{a.tenorMonths} months · {a.products.join(', ')}</div>
                    </div>
                  </div>

                  <div className="mt-6 grid gap-4 md:grid-cols-2">
                    <div className="rounded-xl bg-sand p-4">
                      <div className="eyebrow mb-1.5 text-stone">Screening</div>
                      <p className="font-semibold">{a.screening.label}</p>
                      {a.screening.blockers.length > 0 && <ul className="mt-2 space-y-1 text-[13px]">{a.screening.blockers.map((b) => <li key={b}>Fix: {b}</li>)}</ul>}
                      {a.screening.conditions.length > 0 && <ul className="mt-2 space-y-1 text-[13px] text-stone">{a.screening.conditions.map((b) => <li key={b}>Flag: {b}</li>)}</ul>}
                    </div>
                    <div className="rounded-xl border border-input p-4">
                      <div className="mb-2 flex items-center justify-between"><span className="eyebrow text-stone">Document readiness</span><span className="font-mono text-sm font-semibold">{a.documentsReady.length}/5</span></div>
                      <div className="mb-3 flex gap-1">{[0, 1, 2, 3, 4].map((i) => <span key={i} className={cn('h-1.5 flex-1 rounded-full', i < a.documentsReady.length ? 'bg-ink' : 'bg-muted')} />)}</div>
                      <p className="text-[13px] text-stone">{a.documentsReady.length ? a.documentsReady.join(', ') : 'None marked ready yet.'}</p>
                      {a.advantageInterest && <p className="mt-2 text-[12.5px] font-semibold">Advantage interest noted (no payment taken)</p>}
                    </div>
                  </div>

                  <div className="mt-6 flex flex-wrap gap-2.5 border-t border-border pt-5">
                    {!withdrawn && (
                      <>
                        <button onClick={() => { setEditing(a); setDocs(a.documentsReady); }} className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-ink bg-ink px-4 py-2 text-sm font-semibold text-paper" data-testid={`button-edit-docs-${a.id}`}><FileCheck2 className="h-4 w-4" />Update readiness</button>
                        <button onClick={() => setConfirm({ kind: 'withdraw', app: a })} className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-ink px-4 py-2 text-sm font-semibold" data-testid={`button-withdraw-${a.id}`}><Undo2 className="h-4 w-4" />Withdraw</button>
                      </>
                    )}
                    <button onClick={() => setConfirm({ kind: 'delete', app: a })} className="ml-auto inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-destructive hover:bg-destructive/10" data-testid={`button-delete-${a.id}`}><Trash2 className="h-4 w-4" />Delete</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-[20px] border-[1.5px] border-ink bg-paper p-7 sm:max-w-[560px]">
          <DialogTitle className="font-display text-2xl font-extrabold">Document readiness</DialogTitle>
          <DialogDescription className="mb-4 text-stone">{editing?.reference} · tick what you have ready. No uploads.</DialogDescription>
          <DocChecklist value={docs} onChange={setDocs} />
          <button onClick={saveDocs} disabled={update.isPending} className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full border-[1.5px] border-ink bg-ink py-3.5 font-semibold text-paper disabled:opacity-60" data-testid="button-save-docs">
            {update.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Save checklist
          </button>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent className="rounded-[20px] border-[1.5px] border-ink bg-paper">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-2xl font-extrabold">{confirm?.kind === 'withdraw' ? 'Withdraw this application?' : 'Delete this application?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === 'withdraw'
                ? `${confirm.app.reference} will be marked withdrawn. It stays listed here, but you will not be able to edit it.`
                : `${confirm?.app.reference} will be permanently removed. This cannot be undone.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full" data-testid="button-cancel-confirm">Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); runConfirm(); }} disabled={update.isPending || del.isPending}
              className={cn('rounded-full', confirm?.kind === 'delete' ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90' : 'bg-ink text-paper')} data-testid="button-confirm-action">
              {(update.isPending || del.isPending) && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{confirm?.kind === 'withdraw' ? 'Withdraw' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  );
}
