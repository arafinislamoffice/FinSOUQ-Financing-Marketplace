import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { Menu, X, ArrowRight, LogOut } from 'lucide-react';
import { useAuth, useClerk } from '@clerk/react';
import { useQueryClient } from '@tanstack/react-query';
import { useAccount, isStaff } from '@/lib/account';
import { cn } from '@/lib/utils';
import { requestSignOut } from '@/lib/sign-out-guard';

export function Logo({ className }: { className?: string }) {
  return <span className={cn('logo-mask h-[26px]', className)} role="img" aria-label="FinSOUQ" />;
}

export function useReveal() {
  const [location] = useLocation();
  useEffect(() => {
    const els = document.querySelectorAll('.reveal:not(.in)');
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }),
      { threshold: 0.12 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [location]);
}

const anchors = [
  ['products', 'Products'], ['how', 'How it works'], ['pricing', 'Pricing'], ['financiers', 'For financiers'], ['faq', 'FAQ'],
] as const;

export function goToAnchor(id: string) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export function SiteNav({ solidAlways = false }: { solidAlways?: boolean }) {
  const [location, setLocation] = useLocation();
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 40);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  const jump = (id: string) => {
    setOpen(false);
    if (location !== '/') {
      setLocation('/');
      setTimeout(() => goToAnchor(id), 80);
    } else goToAnchor(id);
  };

  const isSolid = solid || solidAlways || open;
  return (
    <nav
      className={cn(
        'fixed inset-x-0 top-0 z-50 border-b transition-colors duration-300',
        isSolid ? 'bg-sun/95 backdrop-blur-md border-ink/15' : 'border-transparent',
      )}
      aria-label="Main"
    >
      <div className="mx-auto flex h-[72px] max-w-[1240px] items-center justify-between px-6 text-ink">
        <Link href="/" aria-label="FinSOUQ home" data-testid="link-home"><Logo /></Link>
        <div className="hidden items-center gap-8 text-[14px] font-medium lg:flex">
          {anchors.map(([id, label]) => (
            <button key={id} onClick={() => jump(id)} className="opacity-75 transition-opacity hover:opacity-100" data-testid={`link-nav-${id}`}>{label}</button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <AuthLinks />
          <Link href="/apply" className="hidden items-center gap-2 rounded-full border-[1.5px] border-ink bg-ink px-4 py-2 text-[14px] font-semibold text-paper transition-transform hover:-translate-y-px sm:inline-flex" data-testid="link-nav-apply">Check eligibility</Link>
          <button className="p-2 lg:hidden" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)} data-testid="button-menu">
            {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>
      {open && (
        <div className="border-t border-ink/15 bg-sun px-6 pb-6 pt-2 lg:hidden animate-in fade-in slide-in-from-top-2">
          {anchors.map(([id, label]) => (
            <button key={id} onClick={() => jump(id)} className="block w-full border-b border-ink/10 py-3 text-left font-display text-xl font-bold">{label}</button>
          ))}
          <MobileAuthLinks close={() => setOpen(false)} />
        </div>
      )}
    </nav>
  );
}

export function SiteFooter() {
  return (
    <footer className="on-ink border-t border-[#222] bg-ink pb-10 pt-16 text-[14px] text-[#a39d8a]">
      <div className="mx-auto max-w-[1240px] px-6">
        <div className="mb-12 grid gap-10 md:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div>
            <Link href="/" className="mb-4 inline-block text-sun" aria-label="FinSOUQ home"><Logo className="h-[30px]" /></Link>
            <p className="max-w-[320px]">The SME financing marketplace. A product of Bluebay Financial Services LLC – Dubai, UAE.</p>
          </div>
          <FootCol title="Products">
            <FootLink to="/#products">SME Financing</FootLink><FootLink to="/#products">Guarantees</FootLink><FootLink to="/#products">Leasing</FootLink>
            <FootLink to="/#products">Stock2Capital <small className="opacity-60">(soon)</small></FootLink>
          </FootCol>
          <FootCol title="Company">
            <FootLink to="/#how">How it works</FootLink><FootLink to="/#pricing">Pricing</FootLink><FootLink to="/#financiers">For financiers</FootLink><FootLink to="/#faq">FAQ</FootLink><FootLink to="/applications">My applications</FootLink>
          </FootCol>
          <FootCol title="Contact">
            <a href="mailto:hello@finsouq.co" className="mb-2 block hover:text-sun">hello@finsouq.co</a>
            <a href="mailto:partners@finsouq.co" className="mb-2 block hover:text-sun">partners@finsouq.co</a>
            <FootLink to="/terms">Terms of Service</FootLink><FootLink to="/privacy">Privacy Notice</FootLink>
          </FootCol>
        </div>
        <div className="flex flex-col gap-2.5 border-t border-[#222] pt-7 text-[12.5px] leading-relaxed text-[#77715f]">
          <p>FinSOUQ is a technology platform operated by Bluebay Financial Services LLC, licensed by the Department of Economy and Tourism, Dubai, for Credit Review, Credit Restructuring and Financing Broker activities. FinSOUQ is not a bank or lender and does not provide credit. All financing is subject to the independent onboarding, credit assessment, approval and disbursement of the participating licensed financial institution.</p>
          <p>© {new Date().getFullYear()} Bluebay Financial Services LLC. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}

function FootCol({ title, children }: { title: string; children: ReactNode }) {
  return <div><h5 className="mb-3.5 text-[13px] font-semibold text-paper">{title}</h5>{children}</div>;
}

function FootLink({ to, children }: { to: string; children: ReactNode }) {
  const [, setLocation] = useLocation();
  const [path, hash] = to.split('#');
  if (hash) {
    return (
      <button className="mb-2 block text-left hover:text-sun" onClick={() => { setLocation(path || '/'); setTimeout(() => goToAnchor(hash), 80); }}>{children}</button>
    );
  }
  return <Link href={to} className="mb-2 block hover:text-sun">{children}</Link>;
}

export function ArrowBtn({ children, className, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest} className={cn('group inline-flex items-center justify-center gap-2.5 rounded-full border-[1.5px] px-6 py-3.5 text-[15px] font-semibold transition-all hover:-translate-y-px disabled:pointer-events-none disabled:opacity-50', className)}>
      {children}
      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
    </button>
  );
}

export function PageShell({ children }: { children: ReactNode }) {
  return (
    <div className="grain flex min-h-[100dvh] flex-col">
      <SiteNav solidAlways />
      <main className="flex-1 pt-[72px]">{children}</main>
      <SiteFooter />
    </div>
  );
}

function useSignOut() {
  const { signOut } = useClerk();
  const qc = useQueryClient();
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return () => {
    if (!requestSignOut()) return false;
    qc.clear();
    void signOut({ redirectUrl: base || '/' });
    return true;
  };
}

const pill = 'hidden rounded-full border-[1.5px] border-ink px-4 py-2 text-[14px] font-semibold transition-transform hover:-translate-y-px sm:inline-flex';

function AuthLinks() {
  const { isLoaded, isSignedIn } = useAuth();
  const { data } = useAccount();
  const [location] = useLocation();
  const out = useSignOut();
  if (!isLoaded) return <span className="hidden h-9 w-40 animate-pulse rounded-full bg-ink/10 sm:block" aria-hidden />;
  if (!isSignedIn) {
    return (
      <>
        <Link href="/sign-in" className="hidden px-3 py-2 text-[14px] font-semibold opacity-80 hover:opacity-100 sm:inline-flex" data-testid="link-sign-in">Sign in</Link>
        <Link href="/sign-up" className={pill} data-testid="link-sign-up">Create account</Link>
      </>
    );
  }
  const active = (p: string) => location.startsWith(p) ? 'bg-ink/10' : '';
  return (
    <div className="hidden items-center gap-1 text-[14px] font-semibold sm:flex animate-in fade-in duration-300">
      {isStaff(data) && <Link href="/staff" className={cn('rounded-full px-3 py-2 hover:bg-ink/10', active('/staff'))} data-testid="link-staff">Staff</Link>}
      <Link href="/applications" className={cn('rounded-full px-3 py-2 hover:bg-ink/10', active('/applications'))} data-testid="link-my-applications">Applications</Link>
      <Link href="/advantage" className={cn('rounded-full px-3 py-2 hover:bg-ink/10', active('/advantage'))} data-testid="link-advantage">Advantage</Link>
      <Link href="/profile" className={cn('rounded-full px-3 py-2 hover:bg-ink/10', active('/profile'))} data-testid="link-profile">Profile</Link>
      <button onClick={out} className="grid h-9 w-9 place-items-center rounded-full hover:bg-ink/10" aria-label="Log out" title="Log out" data-testid="button-logout"><LogOut className="h-4 w-4" /></button>
    </div>
  );
}

function MobileAuthLinks({ close }: { close: () => void }) {
  const { isLoaded, isSignedIn } = useAuth();
  const { data } = useAccount();
  const out = useSignOut();
  const cls = 'block py-3 font-display text-xl font-bold';
  if (!isLoaded) return null;
  if (!isSignedIn) return (<><Link href="/sign-in" onClick={close} className={cls}>Sign in</Link><Link href="/sign-up" onClick={close} className={cls}>Create account</Link><Link href="/apply" onClick={close} className={cls}>Check eligibility</Link></>);
  return (
    <>
      <Link href="/applications" onClick={close} className={cls}>My applications</Link>
      <Link href="/profile" onClick={close} className={cls}>Business profile</Link>
      <Link href="/apply" onClick={close} className={cls}>New pre-check</Link>
      <Link href="/advantage" onClick={close} className={cls}>FinSOUQ Advantage</Link>
      {isStaff(data) && <Link href="/staff" onClick={close} className={cls}>Staff console</Link>}
      <button onClick={() => { if (out()) close(); }} className={cn(cls, 'w-full text-left')} data-testid="button-logout-mobile">Log out</button>
    </>
  );
}
