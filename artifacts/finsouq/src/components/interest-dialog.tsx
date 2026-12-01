import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { useRegisterInterest, type InterestInputKind, type InterestReceipt } from '@workspace/api-client-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Check, Loader2 } from 'lucide-react';
import { errorMessage } from '@/lib/content';

const COPY: Record<InterestInputKind, { title: string; sub: string; cta: string }> = {
  stock2capital: { title: 'Stock2Capital', sub: "Warehouse stock financing, in collaboration with TradeFlow and Siraj Finance PJSC. Leave your details and we'll keep them on the launch list.", cta: 'Join the waitlist' },
  advisory: { title: 'Advisory call interest', sub: 'Tell us what you would like help with. This records your interest only; no call is booked and no one is notified automatically yet.', cta: 'Register interest' },
  partner: { title: 'Become a financier partner', sub: 'Banks and finance companies can register interest in receiving pre-screened SME requests. This saves your details; no agreement is created.', cta: 'Register interest' },
};

const STOCK = ['Under 1 million', '1–5 million', '5–20 million', '20 million+'];

export function InterestDialog({ kind, open, onOpenChange, defaults }: { kind: InterestInputKind; open: boolean; onOpenChange: (o: boolean) => void; defaults?: { companyName?: string; email?: string } }) {
  const m = useRegisterInterest();
  const [co, setCo] = useState('');
  const [em, setEm] = useState('');
  const [stock, setStock] = useState(STOCK[0]);
  const [msg, setMsg] = useState('');
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState('');
  const [receipt, setReceipt] = useState<InterestReceipt | null>(null);

  useEffect(() => {
    if (open) {
      setCo(defaults?.companyName ?? ''); setEm(defaults?.email ?? ''); setMsg(''); setConsent(false); setErr(''); setReceipt(null); m.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const c = COPY[kind];
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (co.trim().length < 2) return setErr('Enter the company name.');
    if (!/^\S+@\S+\.\S+$/.test(em.trim())) return setErr('Enter a valid work email.');
    if (!consent) return setErr('Please consent so we can store your details.');
    setErr('');
    m.mutate(
      { data: { kind, companyName: co.trim(), email: em.trim(), consent: true, ...(kind === 'stock2capital' ? { stockValue: stock } : {}), ...(msg.trim() ? { message: msg.trim() } : {}) } },
      { onSuccess: (r) => setReceipt(r), onError: (e2) => setErr(errorMessage(e2)) },
    );
  };

  const field = 'w-full rounded-[10px] border-[1.5px] border-input bg-card px-3.5 py-3 text-[15px] outline-none transition-colors focus:border-ink';
  const label = 'mb-1.5 block text-[12px] font-bold uppercase tracking-[0.08em] text-stone';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-[20px] border-[1.5px] border-ink bg-paper p-7 sm:max-w-[520px]">
        {receipt ? (
          <div className="py-2" data-testid="interest-receipt">
            <div className="stamp mb-5 grid h-14 w-14 place-items-center rounded-full bg-sun ring-[1.5px] ring-ink"><Check className="h-7 w-7" /></div>
            <DialogTitle className="font-display text-3xl font-extrabold">Interest saved.</DialogTitle>
            <DialogDescription className="mt-2 text-[15px] text-stone">{receipt.message}</DialogDescription>
            <div className="mt-5 rounded-xl border border-dashed border-ink/30 bg-sand px-4 py-3 text-sm">
              Reference <span className="font-mono font-semibold" data-testid="text-interest-reference">{receipt.reference}</span>
            </div>
            <p className="mt-4 text-[13px] text-stone">Stored on our side only. No email has been sent.</p>
            <button onClick={() => onOpenChange(false)} className="mt-6 w-full rounded-full border-[1.5px] border-ink bg-ink py-3 font-semibold text-paper">Done</button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            {kind === 'stock2capital' && (
              <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-ink px-3 py-1 text-[13px] font-semibold"><i className="pulse-dot h-2 w-2 rounded-full bg-ink" />Launching soon</span>
            )}
            <DialogTitle className="font-display text-3xl font-extrabold">{c.title}</DialogTitle>
            <DialogDescription className="mb-5 mt-2 text-[14px] text-stone">{c.sub}</DialogDescription>
            <div className="space-y-3.5">
              <div><label className={label} htmlFor="i-co">Company name</label><input id="i-co" className={field} value={co} onChange={(e) => setCo(e.target.value)} data-testid="input-interest-company" /></div>
              <div><label className={label} htmlFor="i-em">Work email</label><input id="i-em" type="email" className={field} value={em} onChange={(e) => setEm(e.target.value)} data-testid="input-interest-email" /></div>
              {kind === 'stock2capital' && (
                <div><label className={label} htmlFor="i-st">Approximate stock value (AED)</label>
                  <select id="i-st" className={field} value={stock} onChange={(e) => setStock(e.target.value)} data-testid="select-interest-stock">{STOCK.map((s) => <option key={s}>{s}</option>)}</select></div>
              )}
              <div><label className={label} htmlFor="i-msg">Message <span className="normal-case tracking-normal opacity-70">(optional)</span></label>
                <textarea id="i-msg" rows={3} maxLength={2000} className={field} value={msg} onChange={(e) => setMsg(e.target.value)} data-testid="input-interest-message" /></div>
              <label className="flex cursor-pointer gap-3 text-[13px] leading-snug text-stone">
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-ink" checked={consent} onChange={(e) => setConsent(e.target.checked)} data-testid="checkbox-interest-consent" />
                <span>I consent to FinSOUQ storing these details to contact me about this request. See the <Link href="/privacy" className="underline" onClick={() => onOpenChange(false)}>Privacy Notice</Link>.</span>
              </label>
            </div>
            {err && <p role="alert" className="mt-4 text-sm font-medium text-destructive" data-testid="text-interest-error">{err}</p>}
            <button type="submit" disabled={m.isPending} className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full border-[1.5px] border-ink bg-ink py-3.5 font-semibold text-paper disabled:opacity-60" data-testid="button-interest-submit">
              {m.isPending && <Loader2 className="h-4 w-4 animate-spin" />}{m.isPending ? 'Saving' : c.cta}
            </button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
