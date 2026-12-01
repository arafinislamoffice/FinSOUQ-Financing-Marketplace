import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { useListAdvantageRequests, getListAdvantageRequestsQueryKey, useCreateAdvantageRequest } from '@workspace/api-client-react';
import { Check, Loader2, RotateCw, Info } from 'lucide-react';
import { PageShell } from '@/components/site';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { useMe } from '@/lib/account';
import { errorMessage } from '@/lib/content';
import { ADVANTAGE_STATUS } from '@/lib/referrals';
import { cn } from '@/lib/utils';

export default function Advantage() {
  const me = useMe();
  const qc = useQueryClient();
  const { toast } = useToast();
  const list = useListAdvantageRequests({ query: { queryKey: getListAdvantageRequestsQueryKey(), refetchOnMount: 'always' } });
  const create = useCreateAdvantageRequest();
  const [msg, setMsg] = useState('');
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState('');

  const submit = () => {
    if (!consent) return setErr('Please confirm consent so Bluebay can contact you about this request.');
    setErr('');
    create.mutate({ data: { message: msg.trim(), consent: true } }, {
      onSuccess: () => {
        setMsg(''); setConsent(false);
        qc.invalidateQueries({ queryKey: getListAdvantageRequestsQueryKey() });
        qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === 'string' && q.queryKey[0].startsWith('/api/staff') });
        toast({ title: 'Advantage request saved', description: 'No payment has been taken. Bluebay will update the status here.' });
      },
      onError: (e) => setErr(errorMessage(e, 'Could not save your request.')),
    });
  };

  return (
    <PageShell>
      <div className="on-ink bg-ink text-paper">
        <div className="mx-auto max-w-[1100px] px-6 pb-12 pt-14">
          <span className="eyebrow text-sun">Separate service · Bluebay Financial Services LLC</span>
          <h1 className="mt-3 text-[clamp(40px,6vw,72px)] font-black">FinSOUQ <span className="text-sun">Advantage</span></h1>
          <p className="mt-3 max-w-2xl text-[15px] text-[#c9c2aa]">An independent Credit Review Service: a review of your credit standing, a score under Bluebay's Internal Credit Scoring Methodology, and personal introductions with follow-ups.</p>
          <div className="mt-6 inline-flex items-baseline gap-2 rounded-full border-[1.5px] border-sun px-5 py-2"><b className="font-display text-2xl text-sun">AED 499</b><span className="text-[13px] text-[#c9c2aa]">one-time · AED 475.24 + AED 23.76 VAT (5%)</span></div>
        </div>
      </div>
      <div className="mx-auto grid max-w-[1100px] gap-8 px-6 py-10 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <section className="rounded-[20px] border-[1.5px] border-ink bg-card p-6 sm:p-8">
            <h2 className="text-2xl font-extrabold">Request Advantage</h2>
            <p className="mt-2 text-stone">Signed in as {me.email}. Tell Bluebay anything useful about your situation (optional).</p>
            <label className="mt-5 block"><span className="mb-1.5 block text-[12px] font-bold uppercase tracking-[0.08em] text-stone">Message</span>
              <textarea rows={5} maxLength={2000} value={msg} onChange={(e) => setMsg(e.target.value)} className="w-full rounded-[10px] border-[1.5px] border-input bg-paper px-3.5 py-3 text-[15px] outline-none focus:border-ink" data-testid="input-advantage-message" />
              <span className="mt-1 block text-right font-mono text-[11px] text-stone">{msg.length}/2000</span>
            </label>
            <label className="mt-3 flex cursor-pointer gap-3 rounded-xl bg-sand p-4 text-[14px]">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-ink" checked={consent} onChange={(e) => setConsent(e.target.checked)} data-testid="checkbox-advantage-consent" />
              <span>I agree that Bluebay Financial Services LLC may contact me about this Advantage request using my account details.</span>
            </label>
            {err && <p role="alert" className="mt-4 text-sm font-medium text-destructive" data-testid="text-error">{err}</p>}
            <button onClick={submit} disabled={create.isPending} className="mt-5 inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3.5 font-semibold text-paper transition-transform hover:-translate-y-px disabled:opacity-60" data-testid="button-submit-advantage">{create.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Submit request</button>
          </section>
          <div className="flex gap-3 rounded-xl border border-dashed border-ink/30 bg-sand p-4 text-[13.5px] text-ink-2">
            <Info className="mt-0.5 h-4 w-4 flex-none" />
            <ul className="space-y-1">
              <li>The price is informational. There is no checkout here, no payment is taken and nothing is reserved.</li>
              <li>Advantage is completely separate from financier matching. It is not required to pre-qualify and does not change eligibility, match order or forwarding.</li>
              <li>The Bluebay score is an internal assessment. Each financier makes its own credit decision; approval is never guaranteed.</li>
            </ul>
          </div>
        </div>
        <aside>
          <h2 className="mb-3 text-lg font-extrabold">Your requests</h2>
          {list.isLoading && <div className="space-y-2"><Skeleton className="h-24 w-full rounded-[16px]" /><Skeleton className="h-24 w-full rounded-[16px]" /></div>}
          {list.isError && <div className="rounded-[16px] border-[1.5px] border-ink bg-card p-4 text-[14px]"><p>{errorMessage(list.error)}</p><button onClick={() => list.refetch()} className="mt-2 inline-flex items-center gap-1.5 font-semibold underline" data-testid="button-retry-advantage"><RotateCw className="h-3.5 w-3.5" />Retry</button></div>}
          {list.data && list.data.length === 0 && <div className="rounded-[16px] border-[1.5px] border-dashed border-ink/40 bg-card p-5 text-[14px] text-stone" data-testid="empty-advantage">No Advantage requests yet.</div>}
          <ul className="space-y-3">
            {list.data?.map((r) => (
              <li key={r.id} className="rounded-[16px] border-[1.5px] border-ink bg-card p-4 animate-in fade-in" data-testid={`card-advantage-${r.id}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className={cn('rounded-full px-2.5 py-0.5 text-[12px] font-bold ring-[1.5px]', ADVANTAGE_STATUS[r.status].cls)} data-testid={`status-advantage-${r.id}`}>{ADVANTAGE_STATUS[r.status].label}</span>
                  <span className="text-[12px] text-stone">{format(new Date(r.createdAt), 'd MMM yyyy')}</span>
                </div>
                {r.message && <p className="mt-2 line-clamp-3 text-[13.5px] text-ink-2">{r.message}</p>}
                {r.publicUpdate && <p className="mt-2 flex gap-2 rounded-lg bg-sun/30 p-2.5 text-[13px]"><Check className="mt-0.5 h-3.5 w-3.5 flex-none" />{r.publicUpdate}</p>}
                <p className="mt-2 text-[11.5px] text-stone">Updated {format(new Date(r.updatedAt), 'd MMM, HH:mm')}</p>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </PageShell>
  );
}
