import { Link } from 'wouter';
import { PageShell } from '@/components/site';

export default function NotFound() {
  return (
    <PageShell>
      <div className="mx-auto max-w-[760px] px-6 py-24 text-center">
        <div className="font-display text-[clamp(90px,18vw,180px)] font-black leading-none"><span className="outline-text">4</span>0<span className="outline-text">4</span></div>
        <h1 className="mt-4 text-3xl font-extrabold">This page isn't on the souq.</h1>
        <p className="mt-3 text-stone">The link may be old or mistyped.</p>
        <Link href="/" className="mt-8 inline-flex rounded-full border-[1.5px] border-ink bg-ink px-6 py-3.5 font-semibold text-paper" data-testid="link-404-home">Back to FinSOUQ</Link>
      </div>
    </PageShell>
  );
}
