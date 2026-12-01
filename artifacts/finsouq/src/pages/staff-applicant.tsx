import { useState } from 'react';
import { Link, useParams } from 'wouter';
import { format } from 'date-fns';
import { useGetStaffApplicant, getGetStaffApplicantQueryKey, useUpdateAccountRole, type StaffApplication, type RoleInputRole } from '@workspace/api-client-react';
import { ArrowLeft, Loader2, PencilLine, ShieldCheck } from 'lucide-react';
import { PageShell } from '@/components/site';
import { Skeleton } from '@/components/ui/skeleton';
import { useMe } from '@/lib/account';
import { useToast } from '@/hooks/use-toast';
import { errorMessage, fmtAED } from '@/lib/content';
import { cn } from '@/lib/utils';
import { liveQuery, StatusPill, ErrorPanel, EmptyPanel, StaffApplicationEditor, useInvalidateStaff } from '@/components/staff-kit';

const ROLES: RoleInputRole[] = ['applicant', 'staff', 'admin'];

export default function StaffApplicant() {
  const { id = '' } = useParams<{ id: string }>();
  const me = useMe();
  const { toast } = useToast();
  const invalidate = useInvalidateStaff();
  const { data, isLoading, isError, error, refetch, isFetching } = useGetStaffApplicant(id, { query: { queryKey: getGetStaffApplicantQueryKey(id), enabled: !!id, ...liveQuery } });
  const [editing, setEditing] = useState<StaffApplication | null>(null);
  const role = useUpdateAccountRole({
    mutation: {
      onSuccess: (u) => { invalidate(); toast({ title: 'Role updated', description: `${u.email} is now ${u.role}.` }); },
      onError: (e) => toast({ title: 'Role change refused', description: errorMessage(e), variant: 'destructive' }),
    },
  });

  return (
    <PageShell>
      <div className="mx-auto max-w-[1240px] px-6 py-10">
        <Link href="/staff?tab=applicants" className="mb-6 inline-flex items-center gap-1.5 text-sm font-semibold opacity-70 hover:opacity-100" data-testid="link-back-staff"><ArrowLeft className="h-4 w-4" />All applicants</Link>
        {isLoading ? (
          <div className="space-y-4" aria-busy="true"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-40 w-full rounded-[20px]" /><Skeleton className="h-40 w-full rounded-[20px]" /></div>
        ) : isError ? <ErrorPanel error={error} onRetry={() => refetch()} fetching={isFetching} /> : data && (
          <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="min-w-0 max-w-full flex-1">
                <span className="eyebrow text-stone">Applicant · joined {format(new Date(data.applicant.createdAt), 'd MMM yyyy')}</span>
                <h1 className="mt-2 break-words text-[clamp(32px,5vw,56px)] font-black" data-testid="text-applicant-name">{data.profile?.companyName || data.applicant.companyName || data.applicant.email}</h1>
                <p className="break-words text-stone">{data.applicant.email}</p>
              </div>
              <span className="rounded-full bg-ink px-3 py-1 text-[12px] font-bold uppercase tracking-wider text-sun" data-testid="text-applicant-role">{data.applicant.role}</span>
            </div>

            <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_340px]">
              <div className="space-y-6">
                <section className="rounded-[20px] border-[1.5px] border-ink bg-card p-6">
                  <h2 className="text-xl font-extrabold">Business profile</h2>
                  {data.profile ? (
                    <dl className="mt-4 grid gap-x-6 gap-y-3 text-[14px] sm:grid-cols-2">
                      {([['Company', data.profile.companyName], ['Contact', data.profile.contactName], ['Authority / sector', `${data.profile.authority} · ${data.profile.sector}`], ['Emirate', data.profile.emirate], ['Contact email', data.profile.email], ['Mobile', data.profile.mobile], ['Licence number', data.profile.licenceNumber || 'Not given'], ['Address', data.profile.address || 'Not given']] as const).map(([k, v]) => (
                        <div className="min-w-0" key={k}><dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-stone">{k}</dt><dd className="break-words font-semibold">{v}</dd></div>
                      ))}
                    </dl>
                  ) : <p className="mt-3 text-[14px] text-stone">This applicant has not saved a profile yet.</p>}
                </section>

                <section>
                  <h2 className="mb-3 text-xl font-extrabold">Applications <span className="font-mono text-base text-stone">({data.applications.length})</span></h2>
                  {data.applications.length === 0 ? <EmptyPanel title="No applications yet." body="Nothing has been saved under this account." /> : (
                    <ul className="space-y-3">
                      {data.applications.map((a) => (
                        <li key={a.id} className="flex flex-wrap items-center gap-4 rounded-[16px] border-[1.5px] border-ink bg-card p-4" data-testid={`card-applicant-app-${a.id}`}>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-[13px] font-semibold">{a.reference}</span><StatusPill status={a.status} /></div>
                            <div className="mt-1 font-semibold">{a.companyName} · {fmtAED(a.amount)} · {a.tenorMonths}m</div>
                            <div className="text-[12.5px] text-stone">{a.screening.label} · docs {a.documentsReady.length}/5 · saved {format(new Date(a.createdAt), 'd MMM yyyy')}</div>
                            {a.staffNotes && <p className="mt-2 rounded-lg bg-sand p-2.5 text-[13px] text-ink-2">{a.staffNotes}</p>}
                          </div>
                          <button onClick={() => setEditing(a)} className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-ink px-3 py-1.5 text-[13px] font-semibold hover:bg-ink hover:text-paper" data-testid={`button-manage-${a.id}`}><PencilLine className="h-3.5 w-3.5" />Manage</button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              <aside className="space-y-6">
                {me.role === 'admin' && (
                  <section className="rounded-[20px] bg-ink p-6 text-paper on-ink">
                    <h2 className="flex items-center gap-2 text-lg font-extrabold"><ShieldCheck className="h-5 w-5 text-sun" />Access role</h2>
                    {data.applicant.id === me.id ? (
                      <p className="mt-3 text-[13.5px] text-[#c9c2aa]">This is your own account. Your role can only be changed by another administrator.</p>
                    ) : (
                      <>
                        <div className="mt-4 grid grid-cols-3 gap-1 rounded-full bg-[#2a261a] p-1" role="radiogroup" aria-label="Role">
                          {ROLES.map((r) => (
                            <button key={r} role="radio" aria-checked={data.applicant.role === r} disabled={role.isPending || data.applicant.role === r}
                              onClick={() => role.mutate({ id: data.applicant.id, data: { role: r } })}
                              className={cn('rounded-full py-2 text-[13px] font-semibold capitalize transition-colors', data.applicant.role === r ? 'bg-sun text-ink' : 'text-[#c9c2aa] hover:text-paper')} data-testid={`button-role-${r}`}>{r}</button>
                          ))}
                        </div>
                        <p className="mt-3 flex items-center gap-2 text-[12.5px] text-[#a39d8a]">{role.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Staff can manage workflow; admins can also grant roles.</p>
                      </>
                    )}
                  </section>
                )}
                <section className="rounded-[20px] border-[1.5px] border-ink bg-card p-6">
                  <h2 className="text-lg font-extrabold">Audit trail</h2>
                  {data.activity.length === 0 ? <p className="mt-3 text-[13.5px] text-stone">No recorded activity.</p> : (
                    <ol className="mt-4 space-y-3 border-l-[1.5px] border-ink/20 pl-4">
                      {data.activity.map((e) => (
                        <li key={e.id} className="relative text-[13.5px]" data-testid={`audit-${e.id}`}>
                          <span className="absolute -left-[21.5px] top-1.5 h-2.5 w-2.5 rounded-full bg-sun ring-[1.5px] ring-ink" />
                          <div className="font-semibold">{e.action}</div>
                          <div className="text-[12px] text-stone">{format(new Date(e.createdAt), 'd MMM yyyy, HH:mm')}</div>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              </aside>
            </div>
          </div>
        )}
      </div>
      <StaffApplicationEditor app={editing} onClose={() => setEditing(null)} />
    </PageShell>
  );
}
