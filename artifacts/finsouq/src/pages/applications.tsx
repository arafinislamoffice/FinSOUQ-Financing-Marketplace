import { useState } from 'react';
import { Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  useListApplications, useUpdateApplication, useDeleteApplication, getListApplicationsQueryKey,
  useClaimBrowserApplications, getGetCurrentAccountQueryKey,
  type Application, type ApplicationInputDocumentsReadyItem,
} from '@workspace/api-client-react';
import { Loader2, RotateCw, Lock, FileCheck2, Trash2, Undo2, Plus, Building2, History, Route as RouteIcon } from 'lucide-react';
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
import { STATUS } from '@/lib/status';
import { useMe } from '@/lib/account';

import { ApplicationDrafts } from '@/components/application-drafts';

export default function Applications() {
  const me = useMe();
  const { data, isLoading, isError, error, refetch, isFetching } = useListApplications({ query: { queryKey: getListApplicationsQueryKey(), refetchOnMount: 'always', staleTime: 15_000 } });
  const qc = useQueryClient();
  const { toast } = useToast();
  const invalidate = () => qc.invalidateQueries({ queryKey: getListApplicationsQueryKey() });
  const [claimOpen, setClaimOpen] = useState(false);
  const claim = useClaimBrowserApplications({
    mutation: {
      onSuccess: (r) => {
        setClaimOpen(false);
        invalidate();
        qc.invalidateQueries({ queryKey: getGetCurrentAccountQueryKey() });
        toast({ title: r.claimed ? `${r.claimed} application${r.claimed === 1 ? '' : 's'} imported` : 'Nothing to import', description: r.claimed ? 'They now belong to your account.' : 'No unclaimed applications were found for this browser.' });
      },
      onError: (e) => { setClaimOpen(false); toast({ title: 'Import failed', description: errorMessage(e), variant: 'destructive' }); },
    },
  });
  const update = useUpdateApplication({ mutation: { onSuccess: () => { invalidate(); qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === 'string' && q.queryKey[0].includes('/referrals') }); } } });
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
      onError: (e: unknown) => { setConfirm(null); toast({ title: 'Action failed', description: (e as { status?: number })?.status === 409 ? errorMessage(e, 'This application has referral history and cannot be deleted. Withdraw it instead.') : errorMessage(e), variant: 'destructive' }); } };
    if (kind === 'withdraw') update.mutate({ id: app.id, data: { status: 'withdrawn' } }, done);
    else del.mutate({ id: app.id }, done);
  };

  return (
    <PageShell>
      <div className="bg-sun">
        <div className="mx-auto flex max-w-[1100px] flex-wrap items-end justify-between gap-6 px-6 pb-10 pt-12">
          <div>
            <span className="eyebrow text-umber" data-testid="text-account-email">{me.email}</span>
            <h1 className="mt-2 text-[clamp(38px,6vw,72px)] font-black">My applications</h1>
          </div>
          <Link href="/apply" className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-ink bg-ink px-5 py-3 font-semibold text-paper" data-testid="link-new-application"><Plus className="h-4 w-4" />New pre-check</Link>
        </div>
      </div>

      <div className="mx-auto max-w-[1100px] px-6 py-10">
        <div className="mb-8 grid gap-4 md:grid-cols-[1fr_auto]">
          <Link href="/profile" className="group flex items-center gap-4 rounded-[20px] border-[1.5px] border-ink bg-card p-5 transition-transform hover:-translate-y-px" data-testid="link-profile-card">
            <span className="grid h-12 w-12 flex-none place-items-center rounded-xl bg-sun ring-[1.5px] ring-ink"><Building2 className="h-6 w-6" /></span>
            <span className="min-w-0">
              <span className="eyebrow block text-stone">Business profile</span>
              <span className="block truncate font-display text-lg font-bold">{me.profile ? me.profile.companyName : 'Add your company details once'}</span>
              <span className="block text-[13px] text-stone">{me.profile ? `${me.profile.contactName} · ${me.profile.emirate}` : 'New pre-checks will start prefilled.'}</span>
            </span>
          </Link>
          {me.recoverableApplications > 0 && (
            <div className="flex flex-col justify-between gap-3 rounded-[20px] bg-ink p-5 text-paper animate-in fade-in slide-in-from-right-2 md:max-w-[340px]" data-testid="card-recover">
              <p className="flex gap-2 text-[14px]"><History className="mt-0.5 h-4 w-4 flex-none text-sun" /><span><b className="text-sun">{me.recoverableApplications}</b> earlier application{me.recoverableApplications === 1 ? '' : 's'} saved in this browser before you signed in.</span></p>
              <button onClick={() => setClaimOpen(true)} className="self-start rounded-full bg-sun px-4 py-2 text-sm font-semibold text-ink" data-testid="button-import-applications">Import previous applications</button>
            </div>
          )}
        </div>
        <div className="mb-8 flex gap-3 rounded-xl border border-dashed border-ink/30 bg-sand p-4 text-[13.5px] text-ink-2">
          <Lock className="mt-0.5 h-4 w-4 flex-none" />
          <p>Applications are tied to your FinSOUQ account. FinSOUQ staff may move an application through review stages; that is workflow, not a credit decision. Financier matching is criteria-based: open an application's matching checklist to see programmes whose rules you meet. Only financiers you select, with your consent, are queued for FinSOUQ staff to forward manually. No approval is guaranteed, no credit report is retrieved and no payments are connected.</p>
        </div>

        <ApplicationDrafts key={me.id} />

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
              <h2 className="text-3xl font-extrabold">No applications on your account yet.</h2>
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
              const locked = withdrawn || a.status === 'closed';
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
                      <p className="font-semibold">{a.screening.eligible ? a.screening.label : 'Indicative pre-check flagged'}</p>
                      {a.screening.blockers.length > 0 && <ul className="mt-2 space-y-1 text-[13px]">{a.screening.blockers.map((b) => <li key={b}>Fix: {b}</li>)}</ul>}
                      {a.screening.conditions.length > 0 && <ul className="mt-2 space-y-1 text-[13px] text-stone">{a.screening.conditions.map((b) => <li key={b}>Flag: {b}</li>)}</ul>}
                    </div>
                    <div className="rounded-xl border border-input p-4">
                      <div className="mb-2 flex items-center justify-between"><span className="eyebrow text-stone">Document readiness</span><span className="font-mono text-sm font-semibold">{a.documentsReady.length}/5</span></div>
                      <div className="mb-3 flex gap-1">{[0, 1, 2, 3, 4].map((i) => <span key={i} className={cn('h-1.5 flex-1 rounded-full', i < a.documentsReady.length ? 'bg-ink' : 'bg-muted')} />)}</div>
                      <p className="text-[13px] text-stone">{a.documentsReady.length ? a.documentsReady.join(', ') : 'None marked ready yet.'}</p>

                    </div>
                  </div>

                  <div className="mt-6 flex flex-wrap gap-2.5 border-t border-border pt-5">
                    <Link href={`/applications/${a.id}/matching`} className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-ink bg-sun px-4 py-2 text-sm font-semibold" data-testid={`link-matching-${a.id}`}><RouteIcon className="h-4 w-4" />{locked ? 'Matching and referrals' : 'Financier matching'}</Link>
                    {!locked && (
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

      <AlertDialog open={claimOpen} onOpenChange={(o) => !claim.isPending && setClaimOpen(o)}>
        <AlertDialogContent className="rounded-[20px] border-[1.5px] border-ink bg-paper">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-2xl font-extrabold">Import previous applications?</AlertDialogTitle>
            <AlertDialogDescription>
              This moves the {me.recoverableApplications} application{me.recoverableApplications === 1 ? '' : 's'} saved anonymously in this browser into your account ({me.email}). Only intakes created in this browser can be imported, and only when your sign-in email is verified. Once imported they leave this browser and follow your account.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full" data-testid="button-cancel-import">Not now</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); claim.mutate(); }} disabled={claim.isPending} className="rounded-full bg-ink text-paper" data-testid="button-confirm-import">
              {claim.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Import to my account
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
