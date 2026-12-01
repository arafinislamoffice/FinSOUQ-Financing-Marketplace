import { type ReactNode, useEffect, useRef } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ClerkProvider, SignIn, SignUp, useAuth, useClerk } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Logo } from '@/components/site';
import { RequireAccount } from '@/lib/account';
import NotFound from '@/pages/not-found';
import Home from '@/pages/home';
import Apply from '@/pages/apply';
import Applications from '@/pages/applications';
import Profile from '@/pages/profile';
import Staff from '@/pages/staff';
import StaffApplicant from '@/pages/staff-applicant';
import Legal from '@/pages/legal';
import Matching from '@/pages/matching';
import AdminFinanciers from '@/pages/admin-financiers';
import Advantage from '@/pages/advantage';
import StaffAdvantage from '@/pages/staff-advantage';
import { StaffReferrals, StaffReferralDetail } from '@/pages/staff-referrals';
import { Link, Redirect, Route, Switch, useLocation, Router as WouterRouter } from 'wouter';

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || '/'
    : path;
}

if (!clerkPubKey) {
  throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env file');
}

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: '#12100a',
    colorForeground: '#12100a',
    colorMutedForeground: '#5e584a',
    colorDanger: '#c2381a',
    colorBackground: '#fdfaf0',
    colorInput: '#fdfaf0',
    colorInputForeground: '#12100a',
    colorNeutral: '#12100a',
    fontFamily: "'DM Sans', system-ui, sans-serif",
    borderRadius: '0.75rem',
  },
  elements: {
    rootBox: 'w-full min-w-0 flex justify-center',
    cardBox: 'bg-[#fdfaf0] rounded-[20px] w-[440px] max-w-full overflow-hidden border-[1.5px] border-[#12100a] !shadow-[8px_8px_0_0_#12100a]',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: "!font-['Archivo'] !text-[28px] !font-extrabold !tracking-[-0.03em] !text-[#12100a]",
    headerSubtitle: '!text-[#5e584a]',
    socialButtonsBlockButtonText: '!text-[#12100a] !font-semibold',
    formFieldLabel: '!text-[#12100a] !font-semibold',
    footerActionLink: '!text-[#12100a] !font-bold underline decoration-[#ffcc00] decoration-[3px] underline-offset-2',
    footerActionText: '!text-[#5e584a]',
    dividerText: '!text-[#5e584a]',
    identityPreviewEditButton: '!text-[#12100a]',
    formFieldSuccessText: '!text-[#3b3000]',
    alertText: '!text-[#12100a]',
    logoBox: '!h-11 !justify-start',
    logoImage: '!h-11 !w-11',
    socialButtonsBlockButton: '!border-[1.5px] !border-[#d6cfb6] !rounded-full !bg-[#fdfaf0]',
    formButtonPrimary: '!bg-[#12100a] !text-[#fbf7ea] !rounded-full !py-3 !font-semibold !shadow-none transition-transform',
    formFieldInput: '!border-[1.5px] !border-[#d6cfb6] !rounded-[10px] !bg-[#fdfaf0] !text-[#12100a]',
    footerAction: '!bg-[#f1ead3] !w-full !justify-center !py-4',
    dividerLine: '!bg-[#d6cfb6]',
    alert: '!border-[1.5px] !border-[#12100a] !bg-[#fff6cc] !rounded-xl',
    otpCodeFieldInput: '!border-[1.5px] !border-[#12100a] !bg-[#fdfaf0] !text-[#12100a]',
    formFieldRow: 'gap-3',
    main: 'gap-5',
  },
};

function AuthShell({ kind, children }: { kind: 'in' | 'up'; children: ReactNode }) {
  return (
    <div className="grain grid grid-cols-1 min-h-[100dvh] bg-paper lg:grid-cols-[1fr_1.1fr]">
      <aside className="on-ink relative hidden overflow-hidden bg-ink p-12 text-paper lg:flex lg:flex-col lg:justify-between">
        <div className="grid-bg absolute inset-0 opacity-20 invert" aria-hidden />
        <Link href="/" className="relative text-sun" aria-label="FinSOUQ home" data-testid="link-auth-home"><Logo className="h-[30px]" /></Link>
        <div className="relative animate-in fade-in slide-in-from-bottom-4 duration-700">
          <span className="eyebrow text-sun">{kind === 'in' ? 'Welcome back' : 'Your FinSOUQ account'}</span>
          <h1 className="mt-4 text-[clamp(44px,5vw,72px)] font-black">
            {kind === 'in' ? <>Pick up where <span className="text-sun">you left off.</span></> : <>One profile. <span className="text-sun">Every pre-check.</span></>}
          </h1>
          <ul className="mt-8 max-w-md space-y-3 text-[15px] text-[#c9c2aa]">
            <li className="flex gap-3"><span className="mt-2 h-1.5 w-1.5 flex-none rounded-full bg-sun" />Save your company and contact details once, reuse them on every intake.</li>
            <li className="flex gap-3"><span className="mt-2 h-1.5 w-1.5 flex-none rounded-full bg-sun" />See every application you have saved, on any device.</li>
            <li className="flex gap-3"><span className="mt-2 h-1.5 w-1.5 flex-none rounded-full bg-sun" />FinSOUQ is not a lender. Signing in does not submit anything to a bank.</li>
          </ul>
        </div>
        <p className="relative text-[12.5px] text-[#77715f]">Operated by Bluebay Financial Services LLC, Dubai.</p>
      </aside>
      <main className="flex min-w-0 flex-col items-center justify-center bg-sun/0 px-4 py-12">
        <Link href="/" className="mb-8 text-ink lg:hidden" aria-label="FinSOUQ home"><Logo /></Link>
        <div className="w-full animate-in fade-in slide-in-from-bottom-3 duration-500">{children}</div>
        <Link href="/" className="mt-8 text-sm font-semibold text-stone hover:text-ink" data-testid="link-auth-back">Back to FinSOUQ</Link>
      </main>
    </div>
  );
}

function SignInPage() {
  return (
    <AuthShell kind="in">
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </AuthShell>
  );
}

function SignUpPage() {
  return (
    <AuthShell kind="up">
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </AuthShell>
  );
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const qc = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== userId) {
        qc.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, qc]);

  return null;
}

function HomeRedirect() {
  const { isLoaded, isSignedIn } = useAuth();
  if (isLoaded && isSignedIn) return <Redirect to="/applications" />;
  return <Home />;
}

const guarded = (C: () => ReactNode, staff = false) => () => <RequireAccount staff={staff}><C /></RequireAccount>;
const ApplyR = guarded(Apply);
const ApplicationsR = guarded(Applications);
const ProfileR = guarded(Profile);
const StaffR = guarded(Staff, true);
const StaffApplicantR = guarded(StaffApplicant, true);
const MatchingR = guarded(Matching);
const AdvantageR = guarded(Advantage);
const AdminFinanciersR = guarded(AdminFinanciers, true);
const StaffAdvantageR = guarded(StaffAdvantage, true);
const StaffReferralsR = guarded(StaffReferrals, true);
const StaffReferralDetailR = guarded(StaffReferralDetail, true);

function Router() {
  return (
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={HomeRedirect} />
        <Route path="/sign-in/*?" component={SignInPage} />
        <Route path="/sign-up/*?" component={SignUpPage} />
        <Route path="/apply" component={ApplyR} />
        <Route path="/applications" component={ApplicationsR} />
        <Route path="/applications/:id/matching" component={MatchingR} />
        <Route path="/advantage" component={AdvantageR} />
        <Route path="/admin/financiers" component={AdminFinanciersR} />
        <Route path="/staff/referrals" component={StaffReferralsR} />
        <Route path="/staff/referrals/:id" component={StaffReferralDetailR} />
        <Route path="/staff/advantage" component={StaffAdvantageR} />
        <Route path="/profile" component={ProfileR} />
        <Route path="/staff" component={StaffR} />
        <Route path="/staff/applicants/:id" component={StaffApplicantR} />
        <Route path="/terms">{() => <Legal kind="terms" />}</Route>
        <Route path="/privacy">{() => <Legal kind="privacy" />}</Route>
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  useEffect(() => { if (location !== '/') window.scrollTo(0, 0); }, [location]);
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: { start: { title: 'Sign in to FinSOUQ', subtitle: 'Your business profile and applications are waiting.' } },
        signUp: { start: { title: 'Create your FinSOUQ account', subtitle: 'Free. Takes a minute. No bank sees anything yet.' } },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <TooltipProvider>
          <Router />
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes />
    </WouterRouter>
  );
}

export default App;
