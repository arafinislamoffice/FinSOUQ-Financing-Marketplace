import { Link, useLocation } from 'wouter';
import { useMe } from '@/lib/account';
import { cn } from '@/lib/utils';

export function StaffConsoleLinks() {
  const me = useMe();
  const [loc] = useLocation();
  const items: [string, string][] = [['/staff', 'Pipeline'], ['/staff/referrals', 'Referrals'], ['/staff/advantage', 'Advantage']];
  if (me.role === 'admin') items.push(['/admin/financiers', 'Financiers']);
  return (
    <nav className="mt-5 flex flex-wrap gap-2" aria-label="Staff console">
      {items.map(([href, l]) => {
        const on = href === '/staff' ? loc === '/staff' : loc.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={on ? 'page' : undefined} data-testid={`link-console-${l.toLowerCase()}`}
            className={cn('rounded-full border-[1.5px] px-3.5 py-1.5 text-[13px] font-semibold transition-colors', on ? 'border-sun bg-sun text-ink' : 'border-[#4a4535] text-[#c9c2aa] hover:border-sun hover:text-sun')}>{l}</Link>
        );
      })}
    </nav>
  );
}

export function StaffHeader({ eyebrow, title, sub }: { eyebrow: string; title: string; sub: string }) {
  return (
    <div className="on-ink bg-ink text-paper">
      <div className="mx-auto max-w-[1240px] px-6 pb-8 pt-12">
        <span className="eyebrow text-sun">{eyebrow}</span>
        <h1 className="mt-2 text-[clamp(36px,5.5vw,62px)] font-black">{title}</h1>
        <p className="mt-2 max-w-2xl text-[14px] text-[#a39d8a]">{sub}</p>
        <StaffConsoleLinks />
      </div>
    </div>
  );
}
