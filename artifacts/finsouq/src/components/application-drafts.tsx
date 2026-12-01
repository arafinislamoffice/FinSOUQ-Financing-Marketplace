import { useState } from 'react';
import { Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { useListApplicationDrafts, useDeleteApplicationDraft, getListApplicationDraftsQueryKey, type ApplicationDraft } from '@workspace/api-client-react';
import { useMe } from '@/lib/account';
import { errorMessage } from '@/lib/content';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

const STEPS = ['Business', 'Pre-screen', 'Result', 'Financing', 'Checklist', 'Confirm'];

export function ApplicationDrafts() {
  const me = useMe();
  const qc = useQueryClient();
  const q = useListApplicationDrafts({ query: {
    queryKey: [...getListApplicationDraftsQueryKey(), me.id], staleTime: 0, refetchOnMount: 'always',
  } });
  const [discard, setDiscard] = useState<ApplicationDraft | null>(null);
  const [error, setError] = useState('');
  const del = useDeleteApplicationDraft({ mutation: {
    onSuccess: () => { setDiscard(null); qc.invalidateQueries({ queryKey: getListApplicationDraftsQueryKey() }); },
    onError: e => setError(errorMessage(e, 'Could not discard this draft.')),
  } });
  return <section className="mb-8" aria-label="Unfinished drafts">
    <h2 className="mb-3 text-2xl font-extrabold">Unfinished drafts</h2>
    <p className="mb-4 text-sm text-stone">Saved to your account so you can resume on another device. Drafts are not submitted and do not mean a pre-check passed.</p>
    {q.isLoading && <p role="status">Loading drafts…</p>}
    {q.isError && <div role="alert"><p>{errorMessage(q.error)}</p><button onClick={() => q.refetch()} className="font-semibold underline">Retry loading drafts</button></div>}
    {q.data?.length === 0 && <p className="text-sm text-stone">No unfinished drafts.</p>}
    <ul className="space-y-3">
      {q.data?.map(d => <li key={d.id} className="rounded-[20px] border-[1.5px] border-ink bg-card p-5" data-testid={`card-draft-${d.id}`}>
        <span className="eyebrow text-stone">Draft · not submitted</span>
        <h3 className="mt-1 text-xl font-bold">{d.data.companyName.trim() || 'Untitled application'}</h3>
        <p className="mt-1 text-sm text-stone">{STEPS[d.data.step]} · saved {new Date(d.updatedAt).toLocaleString()}</p>
        <div className="mt-4 flex flex-wrap gap-4">
          <Link href={`/apply?draft=${encodeURIComponent(d.id)}`} className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-paper" data-testid={`button-resume-draft-${d.id}`}>Resume draft</Link>
          <button onClick={() => { setError(''); setDiscard(d); }} className="text-sm font-semibold text-destructive" data-testid={`button-discard-draft-${d.id}`}>Discard draft</button>
        </div>
      </li>)}
    </ul>
    <AlertDialog open={!!discard} onOpenChange={open => !open && !del.isPending && setDiscard(null)}>
      <AlertDialogContent className="rounded-[20px] border-[1.5px] border-ink bg-paper">
        <AlertDialogHeader>
          <AlertDialogTitle>Discard this unfinished draft?</AlertDialogTitle>
          <AlertDialogDescription>{discard?.data.companyName || 'This draft'} will be permanently removed from your account. Submitted applications are unaffected. This cannot be undone.</AlertDialogDescription>
        </AlertDialogHeader>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={del.isPending}>Keep draft</AlertDialogCancel>
          <AlertDialogAction disabled={del.isPending} onClick={e => { e.preventDefault(); if (discard) del.mutate({ id: discard.id }); }} data-testid="button-confirm-discard-draft">{del.isPending ? 'Discarding…' : 'Discard draft'}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}
