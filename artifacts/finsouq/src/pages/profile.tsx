import { useState } from 'react';
import { Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { useSaveProfile, getGetCurrentAccountQueryKey, type ProfileInput, type ProfileInputEmirate, type Account } from '@workspace/api-client-react';
import { Loader2, Check, Building2 } from 'lucide-react';
import { PageShell, ArrowBtn } from '@/components/site';
import { useMe } from '@/lib/account';
import { useToast } from '@/hooks/use-toast';
import { AUTHORITIES, SECTORS, errorMessage } from '@/lib/content';
import { EMIRATES, normaliseMobile } from '@/lib/status';

const field = 'w-full rounded-[10px] border-[1.5px] border-input bg-card px-3.5 py-3 text-[15px] outline-none transition-colors focus:border-ink';
const label = 'mb-1.5 block text-[12px] font-bold uppercase tracking-[0.08em] text-stone';

export default function Profile() {
  const me = useMe();
  const qc = useQueryClient();
  const { toast } = useToast();
  const p = me.profile;
  const [f, setF] = useState<ProfileInput>(() => ({
    contactName: p?.contactName ?? '', companyName: p?.companyName ?? '', authority: p?.authority ?? AUTHORITIES[0], sector: p?.sector ?? SECTORS[0],
    email: p?.email ?? me.email ?? '', mobile: p?.mobile ?? '', emirate: p?.emirate ?? 'Dubai', licenceNumber: p?.licenceNumber ?? '', address: p?.address ?? '',
  }));
  const [err, setErr] = useState('');
  const [dirty, setDirty] = useState(false);
  const save = useSaveProfile({
    mutation: {
      onSuccess: (profile) => {
        qc.setQueryData<Account>(getGetCurrentAccountQueryKey(), (old) => (old ? { ...old, profile } : old));
        qc.invalidateQueries({ queryKey: getGetCurrentAccountQueryKey() });
        setDirty(false);
        toast({ title: 'Profile saved', description: 'New pre-checks will start with these details.' });
      },
      onError: (e) => setErr(errorMessage(e, 'Could not save your profile.')),
    },
  });
  const set = <K extends keyof ProfileInput>(k: K, v: ProfileInput[K]) => { setDirty(true); setF((o) => ({ ...o, [k]: v })); };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (f.contactName.trim().length < 2) return setErr('Enter the contact name.');
    if (f.companyName.trim().length < 2) return setErr('Enter the company name.');
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) return setErr('Enter a valid contact email.');
    const mobile = normaliseMobile(f.mobile);
    if (!/^\+9715\d{8}$/.test(mobile)) return setErr('Enter a UAE mobile number, e.g. 050 123 4567.');
    save.mutate({ data: { ...f, contactName: f.contactName.trim(), companyName: f.companyName.trim(), email: f.email.trim(), mobile, licenceNumber: f.licenceNumber.trim(), address: f.address.trim() } });
  };
  const authOpts = AUTHORITIES.includes(f.authority) ? AUTHORITIES : [f.authority, ...AUTHORITIES];
  const secOpts = SECTORS.includes(f.sector) ? SECTORS : [f.sector, ...SECTORS];

  return (
    <PageShell>
      <div className="bg-sun">
        <div className="mx-auto flex max-w-[1100px] flex-wrap items-end justify-between gap-6 px-6 pb-10 pt-12">
          <div>
            <span className="eyebrow text-umber">Signed in as {me.email}</span>
            <h1 className="mt-2 text-[clamp(38px,6vw,72px)] font-black">Business profile</h1>
          </div>
          <Link href="/applications" className="rounded-full border-[1.5px] border-ink px-5 py-3 font-semibold" data-testid="link-profile-applications">My applications</Link>
        </div>
      </div>
      <div className="mx-auto grid max-w-[1100px] gap-8 px-6 py-10 lg:grid-cols-[1fr_300px]">
        <form onSubmit={submit} className="rounded-[20px] border-[1.5px] border-ink bg-card p-6 animate-in fade-in slide-in-from-bottom-2 duration-500 sm:p-9" noValidate>
          <h2 className="text-2xl font-extrabold">Company</h2>
          <div className="mt-5 space-y-4">
            <div><label className={label} htmlFor="p-co">Company name (as on trade licence)</label><input id="p-co" className={field} value={f.companyName} onChange={(e) => set('companyName', e.target.value)} data-testid="input-profile-company" /></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className={label} htmlFor="p-auth">Issuing authority</label><select id="p-auth" className={field} value={f.authority} onChange={(e) => set('authority', e.target.value)} data-testid="select-profile-authority">{authOpts.map((a) => <option key={a}>{a}</option>)}</select></div>
              <div><label className={label} htmlFor="p-sec">Sector</label><select id="p-sec" className={field} value={f.sector} onChange={(e) => set('sector', e.target.value)} data-testid="select-profile-sector">{secOpts.map((a) => <option key={a}>{a}</option>)}</select></div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className={label} htmlFor="p-em">Emirate</label><select id="p-em" className={field} value={f.emirate} onChange={(e) => set('emirate', e.target.value as ProfileInputEmirate)} data-testid="select-profile-emirate">{EMIRATES.map((a) => <option key={a}>{a}</option>)}</select></div>
              <div><label className={label} htmlFor="p-lic">Licence number <span className="normal-case tracking-normal opacity-70">(optional)</span></label><input id="p-lic" className={field} value={f.licenceNumber} onChange={(e) => set('licenceNumber', e.target.value)} data-testid="input-profile-licence" /></div>
            </div>
            <div><label className={label} htmlFor="p-addr">Business address <span className="normal-case tracking-normal opacity-70">(optional)</span></label><textarea id="p-addr" rows={2} className={field} value={f.address} onChange={(e) => set('address', e.target.value)} data-testid="input-profile-address" /></div>
          </div>
          <h2 className="mt-9 text-2xl font-extrabold">Contact</h2>
          <div className="mt-5 space-y-4">
            <div><label className={label} htmlFor="p-name">Contact name</label><input id="p-name" className={field} value={f.contactName} onChange={(e) => set('contactName', e.target.value)} data-testid="input-profile-contact" /></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className={label} htmlFor="p-email">Contact email</label><input id="p-email" type="email" className={field} value={f.email} onChange={(e) => set('email', e.target.value)} data-testid="input-profile-email" /></div>
              <div><label className={label} htmlFor="p-mob">UAE mobile</label><input id="p-mob" inputMode="tel" placeholder="+971 50 123 4567" className={field} value={f.mobile} onChange={(e) => set('mobile', e.target.value)} data-testid="input-profile-mobile" /></div>
            </div>
          </div>
          {err && <p role="alert" className="mt-5 text-sm font-medium text-destructive" data-testid="text-profile-error">{err}</p>}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6">
            <span className="text-[13px] text-stone" data-testid="text-profile-state">{dirty ? 'Unsaved changes' : p ? `Last saved ${format(new Date(p.updatedAt), 'd MMM yyyy, HH:mm')}` : 'Not saved yet'}</span>
            <ArrowBtn type="submit" disabled={save.isPending} className="border-ink bg-ink text-paper" data-testid="button-save-profile">{save.isPending ? <><Loader2 className="h-4 w-4 animate-spin" />Saving</> : 'Save profile'}</ArrowBtn>
          </div>
        </form>
        <aside className="space-y-4 text-[14px]">
          <div className="rounded-[20px] bg-ink p-6 text-paper">
            <Building2 className="h-6 w-6 text-sun" />
            <p className="mt-3 font-display text-lg font-bold">Fill once, reuse.</p>
            <p className="mt-2 text-[#c9c2aa]">Each new pre-check starts with these details. You can still change them per application.</p>
          </div>
          <div className="rounded-[20px] border border-dashed border-ink/30 bg-sand p-5 text-ink-2">
            <p className="flex items-center gap-2 font-semibold"><Check className="h-4 w-4" />What the contact email is for</p>
            <p className="mt-2 text-stone">It is where a financier would reach you. Your sign-in stays tied to your account, not to this email. Nothing is sent to any bank by saving it.</p>
          </div>
        </aside>
      </div>
    </PageShell>
  );
}
