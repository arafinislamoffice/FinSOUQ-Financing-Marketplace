import { createContext, useContext, type ReactNode } from 'react';
import { Link, Redirect } from 'wouter';
import { useAuth } from '@clerk/react';
import { useGetCurrentAccount, getGetCurrentAccountQueryKey, type Account } from '@workspace/api-client-react';
import { RotateCw, ShieldAlert } from 'lucide-react';
import { PageShell } from '@/components/site';
import { Skeleton } from '@/components/ui/skeleton';
import { errorMessage } from '@/lib/content';
import { cn } from '@/lib/utils';

export function useAccount() {
  const { isLoaded, isSignedIn } = useAuth();
  const q = useGetCurrentAccount({ query: { enabled: !!isLoaded && !!isSignedIn, queryKey: getGetCurrentAccountQueryKey(), staleTime: 30_000 } });
  return { isLoaded, isSignedIn: !!isSignedIn, ...q };
}

const AccountCtx = createContext<Account | null>(null);
export function useMe(): Account {
  const a = useContext(AccountCtx);
  if (!a) throw new Error('useMe must be used inside RequireAccount');
  return a;
}

export const isStaff = (a?: Account | null) => !!a && (a.role === 'staff' || a.role === 'admin');

function GateSkeleton() {
  return (
    <PageShell>
      <div className="bg-sun"><div className="mx-auto max-w-[1100px] px-6 pb-10 pt-12"><Skeleton className="h-4 w-32 bg-ink/10" /><Skeleton className="mt-4 h-14 w-2/3 bg-ink/10" /></div></div>
      <div className="mx-auto max-w-[1100px] space-y-4 px-6 py-10" aria-busy="true" aria-label="Loading your account">
        <Skeleton className="h-28 w-full rounded-[20px]" /><Skeleton className="h-28 w-full rounded-[20px]" />
      </div>
    </PageShell>
  );
}

export function GateMessage({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <PageShell>
      <div className="mx-auto max-w-[640px] px-6 py-20 animate-in fade-in slide-in-from-bottom-2 duration-500">
        <div className="relative overflow-hidden rounded-[20px] border-[1.5px] border-ink bg-card p-10 text-center" role="alert">
          <div className="grid-bg absolute inset-0 opacity-60" aria-hidden />
          <div className="relative">
            <div className="mx-auto mb-5 grid h-14 w-14 rotate-[-4deg] place-items-center rounded-2xl bg-sun ring-[1.5px] ring-ink"><ShieldAlert className="h-7 w-7" /></div>
            <h1 className="text-3xl font-extrabold">{title}</h1>
            <p className="mx-auto mt-3 max-w-md text-stone">{body}</p>
            {action && <div className="mt-6 flex justify-center gap-3">{action}</div>}
          </div>
        </div>
      </div>
    </PageShell>
  );
}

export function RequireAccount({ children, staff = false }: { children: ReactNode; staff?: boolean }) {
  const { isLoaded, isSignedIn, data, isError, error, refetch, isFetching } = useAccount();
  if (!isLoaded) return <GateSkeleton />;
  if (!isSignedIn) return <Redirect to="/sign-in" />;
  if (isError) {
    return <GateMessage title="We could not load your account." body={errorMessage(error, 'Your session could not be confirmed. Nothing has been shown.')}
      action={<button onClick={() => refetch()} className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-ink bg-ink px-5 py-3 font-semibold text-paper" data-testid="button-retry-account"><RotateCw className={cn('h-4 w-4', isFetching && 'animate-spin')} />Try again</button>} />;
  }
  if (!data) return <GateSkeleton />;
  if (staff && !isStaff(data)) {
    return <GateMessage title="Staff only." body="This area is limited to FinSOUQ staff. If you believe you should have access, ask an administrator."
      action={<Link href="/applications" className="rounded-full border-[1.5px] border-ink bg-ink px-5 py-3 font-semibold text-paper" data-testid="link-back-applications">My applications</Link>} />;
  }
  return <AccountCtx.Provider value={data}>{children}</AccountCtx.Provider>;
}
