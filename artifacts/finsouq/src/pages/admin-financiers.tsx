import { useState } from 'react';
import { Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  useListFinanciers, getListFinanciersQueryKey, useCreateFinancier, useSaveFinancier,
  type Financier, type FinancierInput, type ChecklistRule, type FacilityConfiguration,
} from '@workspace/api-client-react';
import { Plus, Trash2, Loader2, RotateCw, AlertTriangle, Landmark, X, Power } from 'lucide-react';
import { PageShell } from '@/components/site';
import { StaffHeader } from '@/components/staff-nav';
import { GateMessage, useMe } from '@/lib/account';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { errorMessage, fmtAED } from '@/lib/content';
import { isConflict, PRODUCT_LIST } from '@/lib/referrals';
import { cn } from '@/lib/utils';

const field = 'w-full rounded-[10px] border-[1.5px] border-input bg-card px-3 py-2.5 text-[14px] outline-none transition-colors focus:border-ink';
const lbl = 'mb-1 block text-[11px] font-bold uppercase tracking-[0.08em] text-stone';
const NUM = /^-?\d+(\.\d+)?$/;

const newRule = (): ChecklistRule => ({ id: crypto.randomUUID(), label: '', answerType: 'boolean', options: [], operator: 'equals', expectedValue: 'true', expectedValues: [] });
const newFacility = (): FacilityConfiguration => ({ id: crypto.randomUUID(), name: '', product: 'SME Financing', active: true, minAmount: 100000, maxAmount: 5000000, minTenorMonths: 6, maxTenorMonths: 48, rules: [] });
const blank = (): FinancierInput => ({ name: '', type: 'bank', description: '', website: '', contactName: '', contactEmail: '', phone: '', licenceReference: '', active: false, revision: 0, prequalificationRules: [], facilities: [] });
const toInput = (f: Financier): FinancierInput => {
  const { id: _i, updatedAt: _u, ...rest } = f;
  void _i; void _u;
  return structuredClone(rest);
};

function ruleErrors(r: ChecklistRule, where: string): string[] {
  const e: string[] = [];
  const name = `${where} "${r.label || 'untitled'}"`;
  if (r.label.trim().length < 3) e.push(`${where}: question label needs at least 3 characters.`);
  if (r.answerType === 'boolean') {
    if (r.operator !== 'equals' || !['true', 'false'].includes(r.expectedValue)) e.push(`${name}: choose Yes or No as the required answer.`);
  } else if (r.answerType === 'number') {
    if (!['equals', 'at_least', 'at_most'].includes(r.operator)) e.push(`${name}: choose a numeric comparison.`);
    if (!NUM.test(r.expectedValue.trim())) e.push(`${name}: threshold must be a number.`);
  } else {
    const opts = r.options.map((o) => o.trim()).filter(Boolean);
    if (opts.length < 2) e.push(`${name}: add at least 2 options.`);
    if (new Set(opts).size !== opts.length) e.push(`${name}: options must be unique.`);
    if (r.operator === 'equals' && !opts.includes(r.expectedValue)) e.push(`${name}: pick the required option.`);
    if (r.operator === 'one_of' && (!r.expectedValues.length || r.expectedValues.some((v) => !opts.includes(v)))) e.push(`${name}: tick at least one accepted option.`);
    if (!['equals', 'one_of'].includes(r.operator)) e.push(`${name}: choose "is" or "is one of".`);
  }
  return e;
}

function validate(d: FinancierInput): string[] {
  const e: string[] = [];
  if (d.name.trim().length < 2) e.push('Financier name needs at least 2 characters.');
  if (d.website.trim() && !/^https?:\/\/\S+\.\S+/.test(d.website.trim())) e.push('Website must be empty or start with http:// or https://.');
  if (!/^\S+@\S+\.\S+$/.test(d.contactEmail.trim())) e.push('Enter a valid contact email for staff-managed forwarding.');
  d.prequalificationRules.forEach((r, i) => e.push(...ruleErrors(r, `Pre-qualification rule ${i + 1}`)));
  d.facilities.forEach((f, i) => {
    const w = `Facility ${i + 1}${f.name ? ` (${f.name})` : ''}`;
    if (f.name.trim().length < 2) e.push(`${w}: name needs at least 2 characters.`);
    if (!(f.minAmount >= 0) || !(f.maxAmount >= 1) || f.maxAmount > 1e9) e.push(`${w}: amounts must be between 0 and 1,000,000,000.`);
    if (f.minAmount > f.maxAmount) e.push(`${w}: minimum amount is above maximum amount.`);
    if (f.minTenorMonths < 1 || f.maxTenorMonths > 120 || !Number.isInteger(f.minTenorMonths) || !Number.isInteger(f.maxTenorMonths)) e.push(`${w}: tenor must be whole months between 1 and 120.`);
    if (f.minTenorMonths > f.maxTenorMonths) e.push(`${w}: minimum tenor is above maximum tenor.`);
    f.rules.forEach((r, j) => e.push(...ruleErrors(r, `${w} rule ${j + 1}`)));
  });
  if (d.active) {
    if (!d.prequalificationRules.length) e.push('To activate, add at least one pre-qualification rule.');
    if (!d.facilities.some((f) => f.active)) e.push('To activate, add at least one active facility.');
    d.facilities.forEach((f, i) => { if (f.active && !f.rules.length) e.push(`Facility ${i + 1}: an active facility needs at least one rule (or mark it inactive).`); });
  }
  return e;
}

function normalise(d: FinancierInput): FinancierInput {
  const nr = (r: ChecklistRule): ChecklistRule => {
    const label = r.label.trim();
    if (r.answerType === 'boolean') return { ...r, label, operator: 'equals', options: [], expectedValues: [] };
    if (r.answerType === 'number') return { ...r, label, options: [], expectedValue: r.expectedValue.trim(), expectedValues: [] };
    const options = r.options.map((o) => o.trim()).filter(Boolean);
    return r.operator === 'one_of' ? { ...r, label, options, expectedValue: '' } : { ...r, label, options, expectedValues: [] };
  };
  return {
    ...d, name: d.name.trim(), website: d.website.trim(), contactEmail: d.contactEmail.trim(), contactName: d.contactName.trim(), phone: d.phone.trim(), licenceReference: d.licenceReference.trim(),
    prequalificationRules: d.prequalificationRules.map(nr),
    facilities: d.facilities.map((f) => ({ ...f, name: f.name.trim(), rules: f.rules.map(nr) })),
  };
}

export default function AdminFinanciers() {
  const me = useMe();
  if (me.role !== 'admin') {
    return <GateMessage title="Admins only." body="Financier criteria can only be configured by FinSOUQ administrators. Staff can manage referrals from the staff console."
      action={<Link href="/staff/referrals" className="rounded-full border-[1.5px] border-ink bg-ink px-5 py-3 font-semibold text-paper" data-testid="link-staff-referrals">Referral queue</Link>} />;
  }
  return <AdminInner />;
}

function AdminInner() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const list = useListFinanciers({ query: { queryKey: getListFinanciersQueryKey(), refetchOnMount: 'always' } });
  const [editing, setEditing] = useState<{ id: string | null; draft: FinancierInput } | null>(null);
  const [errs, setErrs] = useState<string[]>([]);
  const [conflict, setConflict] = useState(false);
  const create = useCreateFinancier();
  const save = useSaveFinancier();
  const pending = create.isPending || save.isPending;

  const open = (f: Financier | null) => { setErrs([]); setConflict(false); setEditing({ id: f?.id ?? null, draft: f ? toInput(f) : blank() }); };
  const set = (patch: Partial<FinancierInput>) => setEditing((e) => e && { ...e, draft: { ...e.draft, ...patch } });

  const onSaved = (f: Financier, msg: string) => {
    qc.setQueryData<Financier[]>(getListFinanciersQueryKey(), (old) => old ? (old.some((x) => x.id === f.id) ? old.map((x) => x.id === f.id ? f : x) : [f, ...old]) : old);
    qc.invalidateQueries({ queryKey: getListFinanciersQueryKey() });
    qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === 'string' && /\/api\/applications\/.+\/(matching|matches)$/.test(q.queryKey[0]) });
    setEditing({ id: f.id, draft: toInput(f) });
    setErrs([]); setConflict(false);
    toast({ title: msg, description: `${f.name} · revision ${f.revision}` });
  };
  const submit = () => {
    if (!editing) return;
    const d = normalise(editing.draft);
    const v = validate(d);
    setErrs(v);
    if (v.length) return;
    const onError = (e: unknown) => { if (isConflict(e)) setConflict(true); else setErrs([errorMessage(e, 'Could not save financier.')]); };
    if (editing.id) save.mutate({ id: editing.id, data: d }, { onSuccess: (f) => onSaved(f, 'Financier saved'), onError });
    else create.mutate({ data: d }, { onSuccess: (f) => onSaved(f, 'Financier created'), onError });
  };
  const reload = async () => {
    if (!editing?.id) return;
    const r = await list.refetch();
    const f = r.data?.find((x) => x.id === editing.id);
    if (f) open(f);
  };

  return (
    <PageShell>
      <StaffHeader eyebrow="Admin · financier configuration" title="Financiers" sub="Configure each financier's pre-qualification and facility criteria. Applicants only see a financier, with these contact details, after their answers meet its rules. You decide the actual lender criteria; nothing is seeded." />
      <div className="mx-auto grid max-w-[1240px] gap-6 px-6 py-8 lg:grid-cols-[320px_1fr]">
        <aside className="space-y-3 lg:sticky lg:top-[96px] lg:self-start">
          <button onClick={() => open(null)} className="flex w-full items-center justify-center gap-2 rounded-full bg-ink px-5 py-3 font-semibold text-paper transition-transform hover:-translate-y-px" data-testid="button-new-financier"><Plus className="h-4 w-4" />New financier</button>
          {list.isLoading && [0, 1, 2].map((i) => <Skeleton key={i} className="h-20 w-full rounded-[16px]" />)}
          {list.isError && <div className="rounded-[16px] border-[1.5px] border-ink bg-card p-4 text-[14px]"><p>{errorMessage(list.error)}</p><button onClick={() => list.refetch()} className="mt-2 inline-flex items-center gap-1.5 font-semibold underline" data-testid="button-retry-financiers"><RotateCw className="h-3.5 w-3.5" />Retry</button></div>}
          {list.data && list.data.length === 0 && (
            <div className="rounded-[16px] border-[1.5px] border-dashed border-ink/40 bg-sand p-5 text-[14px] text-stone" data-testid="empty-financiers">No financiers configured. Applicants see no matches until you add and activate one.</div>
          )}
          {list.data?.map((f) => (
            <button key={f.id} onClick={() => open(f)} data-testid={`button-financier-${f.id}`}
              className={cn('w-full rounded-[16px] border-[1.5px] p-4 text-left transition-all', editing?.id === f.id ? 'border-ink bg-sun shadow-[4px_4px_0_0_#12100a]' : 'border-ink bg-card hover:-translate-y-px')}>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-semibold">{f.name}</span>
                <span className={cn('rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider', f.active ? 'bg-ink text-sun' : 'bg-muted text-stone')}>{f.active ? 'Active' : 'Inactive'}</span>
              </div>
              <p className="mt-1 text-[12.5px] text-stone">{f.type === 'bank' ? 'Bank' : 'Finance company'} · {f.facilities.length} facilit{f.facilities.length === 1 ? 'y' : 'ies'} · rev {f.revision}</p>
              <p className="text-[11.5px] text-stone">Updated {format(new Date(f.updatedAt), 'd MMM yyyy, HH:mm')}</p>
            </button>
          ))}
        </aside>

        <section className="min-w-0">
          {!editing ? (
            <div className="relative overflow-hidden rounded-[20px] border-[1.5px] border-ink bg-card p-10 text-center">
              <div className="grid-bg absolute inset-0 opacity-60" aria-hidden />
              <div className="relative">
                <div className="mx-auto mb-5 grid h-14 w-14 rotate-[-4deg] place-items-center rounded-2xl bg-sun ring-[1.5px] ring-ink"><Landmark className="h-7 w-7" /></div>
                <h2 className="text-2xl font-extrabold">Select a financier or create one.</h2>
                <p className="mx-auto mt-2 max-w-md text-stone">Drafts can be saved inactive with incomplete checklists. Activation needs a pre-qualification rule and an active facility with a rule.</p>
              </div>
            </div>
          ) : (
            <div key={editing.id ?? 'new'} className="space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-300">
              {conflict && (
                <div className="flex flex-wrap items-center gap-3 rounded-xl border-[1.5px] border-ink bg-sun/40 p-4 text-[14px]" role="alert" data-testid="text-revision-conflict">
                  <AlertTriangle className="h-4 w-4 flex-none" />
                  <p className="flex-1">Someone else saved this financier since you opened it (revision mismatch). Reload the latest version, then re-apply your changes. Your unsaved edits will be discarded on reload.</p>
                  <button onClick={reload} className="rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-paper" data-testid="button-reload-financier">Reload latest</button>
                </div>
              )}
              <Box title={editing.id ? 'Financier details' : 'New financier'} aside={<span className="font-mono text-[12px] text-stone">revision {editing.draft.revision}</span>}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <F label="Name"><input className={field} value={editing.draft.name} onChange={(e) => set({ name: e.target.value })} maxLength={180} data-testid="input-fin-name" /></F>
                  <F label="Type">
                    <div className="flex gap-2">{(['bank', 'finance_company'] as const).map((t) => (
                      <button key={t} type="button" aria-pressed={editing.draft.type === t} onClick={() => set({ type: t })} className={cn('flex-1 rounded-[10px] border-[1.5px] px-3 py-2.5 text-[14px] font-semibold', editing.draft.type === t ? 'border-ink bg-ink text-paper' : 'border-input bg-card')} data-testid={`button-type-${t}`}>{t === 'bank' ? 'Bank' : 'Finance company'}</button>
                    ))}</div>
                  </F>
                  <F label="Description (shown to matched applicants)" wide><textarea rows={3} className={field} value={editing.draft.description} onChange={(e) => set({ description: e.target.value })} maxLength={2000} data-testid="input-fin-description" /></F>
                  <F label="Website"><input className={field} placeholder="https://" value={editing.draft.website} onChange={(e) => set({ website: e.target.value })} maxLength={500} data-testid="input-fin-website" /></F>
                  <F label="Licence reference"><input className={field} value={editing.draft.licenceReference} onChange={(e) => set({ licenceReference: e.target.value })} maxLength={200} data-testid="input-fin-licence" /></F>
                  <F label="Contact name"><input className={field} value={editing.draft.contactName} onChange={(e) => set({ contactName: e.target.value })} maxLength={150} data-testid="input-fin-contact" /></F>
                  <F label="Contact email"><input type="email" className={field} value={editing.draft.contactEmail} onChange={(e) => set({ contactEmail: e.target.value })} maxLength={254} data-testid="input-fin-email" /></F>
                  <F label="Phone"><input className={field} value={editing.draft.phone} onChange={(e) => set({ phone: e.target.value })} maxLength={50} data-testid="input-fin-phone" /></F>
                  <F label="Visibility">
                    <button type="button" aria-pressed={editing.draft.active} onClick={() => set({ active: !editing.draft.active })} className={cn('flex w-full items-center gap-2 rounded-[10px] border-[1.5px] px-3 py-2.5 text-[14px] font-semibold', editing.draft.active ? 'border-ink bg-sun' : 'border-input bg-card')} data-testid="toggle-fin-active">
                      <Power className="h-4 w-4" />{editing.draft.active ? 'Active: used in matching' : 'Inactive draft: not matched'}
                    </button>
                  </F>
                </div>
                <p className="mt-3 text-[12.5px] text-stone">Contact details are only revealed to applicants whose answers match this financier after both checklist stages.</p>
              </Box>

              <Box title="Pre-qualification checklist" aside={<span className="text-[12.5px] text-stone">All rules must pass</span>}>
                <RuleList rules={editing.draft.prequalificationRules} onChange={(r) => set({ prequalificationRules: r })} testid="prequal" />
              </Box>

              <Box title="Facilities" aside={<button onClick={() => set({ facilities: [...editing.draft.facilities, newFacility()] })} disabled={editing.draft.facilities.length >= 20} className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-ink px-3 py-1.5 text-[13px] font-semibold" data-testid="button-add-facility"><Plus className="h-3.5 w-3.5" />Add facility</button>}>
                {editing.draft.facilities.length === 0 && <p className="rounded-xl bg-sand p-4 text-[14px] text-stone">No facilities yet. Each facility is a programme with its own product, ranges and rules.</p>}
                <div className="space-y-4">
                  {editing.draft.facilities.map((f, i) => {
                    const up = (p: Partial<FacilityConfiguration>) => set({ facilities: editing.draft.facilities.map((x, j) => j === i ? { ...x, ...p } : x) });
                    return (
                      <div key={f.id} className={cn('rounded-[16px] border-[1.5px] p-4 sm:p-5', f.active ? 'border-ink bg-paper' : 'border-dashed border-input bg-paper/50')} data-testid={`card-facility-${i}`}>
                        <div className="mb-4 flex items-center justify-between gap-2">
                          <span className="eyebrow text-stone">Facility {i + 1}</span>
                          <div className="flex gap-2">
                            <button type="button" onClick={() => up({ active: !f.active })} className={cn('rounded-full px-3 py-1 text-[12px] font-bold', f.active ? 'bg-ink text-sun' : 'bg-muted text-stone')} data-testid={`toggle-facility-active-${i}`}>{f.active ? 'Active' : 'Inactive'}</button>
                            <button type="button" onClick={() => set({ facilities: editing.draft.facilities.filter((_, j) => j !== i) })} className="grid h-7 w-7 place-items-center rounded-full text-destructive hover:bg-destructive/10" aria-label="Remove facility" data-testid={`button-remove-facility-${i}`}><Trash2 className="h-4 w-4" /></button>
                          </div>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <F label="Programme name"><input className={field} value={f.name} onChange={(e) => up({ name: e.target.value })} maxLength={150} data-testid={`input-facility-name-${i}`} /></F>
                          <F label="Product"><select className={field} value={f.product} onChange={(e) => up({ product: e.target.value as FacilityConfiguration['product'] })} data-testid={`select-facility-product-${i}`}>{PRODUCT_LIST.map((p) => <option key={p}>{p}</option>)}</select></F>
                          <F label={`Amount range (AED) · ${fmtAED(f.minAmount || 0)} to ${fmtAED(f.maxAmount || 0)}`}>
                            <div className="flex items-center gap-2"><NumIn v={f.minAmount} on={(n) => up({ minAmount: n })} testid={`input-facility-min-amount-${i}`} /><span className="text-stone">to</span><NumIn v={f.maxAmount} on={(n) => up({ maxAmount: n })} testid={`input-facility-max-amount-${i}`} /></div>
                          </F>
                          <F label="Tenor range (months)">
                            <div className="flex items-center gap-2"><NumIn v={f.minTenorMonths} on={(n) => up({ minTenorMonths: n })} testid={`input-facility-min-tenor-${i}`} /><span className="text-stone">to</span><NumIn v={f.maxTenorMonths} on={(n) => up({ maxTenorMonths: n })} testid={`input-facility-max-tenor-${i}`} /></div>
                          </F>
                        </div>
                        <div className="mt-4"><span className={lbl}>Facility rules</span><RuleList rules={f.rules} onChange={(r) => up({ rules: r })} testid={`facility-${i}`} /></div>
                      </div>
                    );
                  })}
                </div>
              </Box>

              {errs.length > 0 && (
                <ul role="alert" className="space-y-1 rounded-xl border-[1.5px] border-destructive bg-destructive/5 p-4 text-[13.5px] text-destructive" data-testid="list-validation-errors">
                  {errs.map((x) => <li key={x}>{x}</li>)}
                </ul>
              )}
              <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-end gap-3 rounded-full border-[1.5px] border-ink bg-paper/95 p-2 backdrop-blur">
                <button onClick={() => setEditing(null)} className="rounded-full px-4 py-2.5 font-semibold" data-testid="button-close-editor">Close</button>
                <button onClick={submit} disabled={pending} className="inline-flex items-center gap-2 rounded-full bg-ink px-6 py-2.5 font-semibold text-paper disabled:opacity-60" data-testid="button-save-financier">{pending && <Loader2 className="h-4 w-4 animate-spin" />}{editing.id ? 'Save changes' : 'Create financier'}</button>
              </div>
            </div>
          )}
        </section>
      </div>
    </PageShell>
  );
}

function Box({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-[20px] border-[1.5px] border-ink bg-card p-5 sm:p-7">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-extrabold">{title}</h2>{aside}</div>
      {children}
    </section>
  );
}
function F({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return <label className={cn('block', wide && 'sm:col-span-2')}><span className={lbl}>{label}</span>{children}</label>;
}
function NumIn({ v, on, testid }: { v: number; on: (n: number) => void; testid: string }) {
  return <input inputMode="numeric" className={field} value={Number.isFinite(v) ? String(v) : ''} onChange={(e) => { const s = e.target.value.replace(/[^\d]/g, ''); on(s ? Number(s) : 0); }} data-testid={testid} />;
}

function RuleList({ rules, onChange, testid }: { rules: ChecklistRule[]; onChange: (r: ChecklistRule[]) => void; testid: string }) {
  const up = (i: number, p: Partial<ChecklistRule>) => onChange(rules.map((r, j) => j === i ? { ...r, ...p } : r));
  return (
    <div className="space-y-3">
      {rules.length === 0 && <p className="rounded-xl bg-sand p-3.5 text-[13.5px] text-stone">No rules yet.</p>}
      {rules.map((r, i) => <RuleRow key={r.id} r={r} i={i} up={(p) => up(i, p)} remove={() => onChange(rules.filter((_, j) => j !== i))} testid={`${testid}-${i}`} />)}
      <button type="button" onClick={() => onChange([...rules, newRule()])} disabled={rules.length >= 30} className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-dashed border-ink px-3.5 py-1.5 text-[13px] font-semibold hover:bg-sun/30" data-testid={`button-add-rule-${testid}`}><Plus className="h-3.5 w-3.5" />Add rule</button>
    </div>
  );
}

function RuleRow({ r, i, up, remove, testid }: { r: ChecklistRule; i: number; up: (p: Partial<ChecklistRule>) => void; remove: () => void; testid: string }) {
  const [opt, setOpt] = useState('');
  const setType = (t: ChecklistRule['answerType']) => up(t === 'boolean' ? { answerType: t, operator: 'equals', expectedValue: 'true', expectedValues: [], options: [] }
    : t === 'number' ? { answerType: t, operator: 'at_least', expectedValue: '', expectedValues: [], options: [] }
    : { answerType: t, operator: 'equals', expectedValue: '', expectedValues: [], options: r.options });
  const addOpt = () => { const o = opt.trim(); if (!o || r.options.includes(o) || r.options.length >= 30) return; up({ options: [...r.options, o] }); setOpt(''); };
  const delOpt = (o: string) => up({ options: r.options.filter((x) => x !== o), expectedValue: r.expectedValue === o ? '' : r.expectedValue, expectedValues: r.expectedValues.filter((x) => x !== o) });
  return (
    <div className="rounded-[14px] border border-input bg-card p-4" data-testid={`rule-${testid}`}>
      <div className="flex gap-3">
        <span className="mt-2 font-mono text-[12px] font-semibold text-stone">{String(i + 1).padStart(2, '0')}</span>
        <div className="min-w-0 flex-1 space-y-3">
          <input className={field} placeholder="Question shown to applicants, e.g. Years in business" value={r.label} onChange={(e) => up({ label: e.target.value })} maxLength={300} data-testid={`input-rule-label-${testid}`} />
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <span className="font-semibold text-stone">Answer is</span>
            {(['boolean', 'number', 'select'] as const).map((t) => (
              <button key={t} type="button" aria-pressed={r.answerType === t} onClick={() => setType(t)} className={cn('rounded-full border-[1.5px] px-3 py-1 font-semibold', r.answerType === t ? 'border-ink bg-ink text-paper' : 'border-input')} data-testid={`button-rule-type-${testid}-${t}`}>{t === 'boolean' ? 'Yes / No' : t === 'number' ? 'Number' : 'Choice'}</button>
            ))}
          </div>
          {r.answerType === 'select' && (
            <div>
              <div className="flex flex-wrap gap-1.5">
                {r.options.map((o) => <span key={o} className="inline-flex items-center gap-1 rounded-full bg-sand px-2.5 py-1 text-[12.5px] font-semibold">{o}<button type="button" onClick={() => delOpt(o)} aria-label={`Remove ${o}`}><X className="h-3 w-3" /></button></span>)}
              </div>
              <div className="mt-2 flex gap-2">
                <input className={field} placeholder="Add option" value={opt} onChange={(e) => setOpt(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addOpt(); } }} maxLength={100} data-testid={`input-rule-option-${testid}`} />
                <button type="button" onClick={addOpt} className="rounded-[10px] border-[1.5px] border-ink px-3 text-[13px] font-semibold" data-testid={`button-add-option-${testid}`}>Add</button>
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-sand/70 p-3 text-[13px]">
            <span className="font-semibold">Passes when answer</span>
            {r.answerType === 'boolean' && (['true', 'false'] as const).map((b) => (
              <button key={b} type="button" aria-pressed={r.expectedValue === b} onClick={() => up({ expectedValue: b, operator: 'equals' })} className={cn('rounded-full border-[1.5px] px-3 py-1 font-semibold', r.expectedValue === b ? 'border-ink bg-sun' : 'border-input bg-card')} data-testid={`button-rule-bool-${testid}-${b}`}>is {b === 'true' ? 'Yes' : 'No'}</button>
            ))}
            {r.answerType === 'number' && (
              <>
                <select className="rounded-[10px] border-[1.5px] border-input bg-card px-2 py-1.5 font-semibold" value={r.operator} onChange={(e) => up({ operator: e.target.value as ChecklistRule['operator'] })} data-testid={`select-rule-op-${testid}`}>
                  <option value="at_least">is at least</option><option value="at_most">is at most</option><option value="equals">equals</option>
                </select>
                <input inputMode="decimal" className="w-32 rounded-[10px] border-[1.5px] border-input bg-card px-2 py-1.5 font-mono" value={r.expectedValue} onChange={(e) => up({ expectedValue: e.target.value.replace(/[^\d.-]/g, '') })} data-testid={`input-rule-threshold-${testid}`} />
              </>
            )}
            {r.answerType === 'select' && (
              <>
                <select className="rounded-[10px] border-[1.5px] border-input bg-card px-2 py-1.5 font-semibold" value={r.operator} onChange={(e) => up({ operator: e.target.value as ChecklistRule['operator'], expectedValue: '', expectedValues: [] })} data-testid={`select-rule-op-${testid}`}>
                  <option value="equals">is</option><option value="one_of">is one of</option>
                </select>
                {r.options.length === 0 && <span className="text-stone">add options first</span>}
                {r.options.map((o) => {
                  const on = r.operator === 'one_of' ? r.expectedValues.includes(o) : r.expectedValue === o;
                  return <button key={o} type="button" aria-pressed={on} onClick={() => r.operator === 'one_of' ? up({ expectedValues: on ? r.expectedValues.filter((x) => x !== o) : [...r.expectedValues, o] }) : up({ expectedValue: o })}
                    className={cn('rounded-full border-[1.5px] px-3 py-1 font-semibold', on ? 'border-ink bg-sun' : 'border-input bg-card')} data-testid={`button-rule-expected-${testid}-${o}`}>{o}</button>;
                })}
              </>
            )}
          </div>
        </div>
        <button type="button" onClick={remove} className="grid h-8 w-8 flex-none place-items-center rounded-full text-destructive hover:bg-destructive/10" aria-label="Remove rule" data-testid={`button-remove-rule-${testid}`}><Trash2 className="h-4 w-4" /></button>
      </div>
    </div>
  );
}
