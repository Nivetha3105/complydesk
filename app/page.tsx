import Link from 'next/link';
import {
  FileUp, ShieldCheck, ClipboardCheck, LineChart, LogIn, ShieldAlert,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { APP_NAME, DEMO_DISCLAIMER } from '@/lib/constants';

const STEPS = [
  {
    icon: FileUp,
    title: 'Submit',
    text: 'College uploads institution details, course intake and six required documents in one guided wizard.',
  },
  {
    icon: ShieldCheck,
    title: 'AI Check',
    text: 'Each document is scanned instantly — found, missing or mismatch — with a confidence score and plain-language explanation.',
  },
  {
    icon: ClipboardCheck,
    title: 'Review',
    text: 'A human reviewer verifies AI findings on a split-screen workspace, raises queries or deficiencies, then decides.',
  },
  {
    icon: LineChart,
    title: 'Monitor',
    text: 'Admins track risk, deadlines and compliance health across every college with alerts and reports.',
  },
];

export default function Landing() {
  return (
    <div className="page-fade min-h-dvh bg-background">
      <header className="safe-top mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <div className="flex items-center gap-2 font-heading text-lg font-bold">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary font-mono text-xs font-bold text-primary-foreground">
            CD
          </span>
          {APP_NAME}
        </div>
        <nav className="flex items-center gap-2">
          <Button asChild variant="ghost" className="min-h-[44px]">
            <Link href="/register">Register college</Link>
          </Button>
          <Button asChild className="min-h-[44px]">
            <Link href="/login">
              <LogIn className="mr-1 h-4 w-4" aria-hidden /> Login
            </Link>
          </Button>
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4">
        <section className="flex flex-col items-center gap-6 py-14 text-center md:py-24">
          <span className="inline-flex items-center gap-2 rounded-full border border-warning/40 bg-warning/10 px-3 py-1 text-xs font-medium text-warning">
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden />
            Demo prototype — fictional data only
          </span>
          <h1 className="max-w-3xl text-4xl font-bold leading-tight md:text-6xl">
            AICTE approvals, minus the paper trail.
          </h1>
          <p className="max-w-xl text-lg text-muted-foreground">
            One control room for approval workflows, compliance monitoring and alert management —
            with AI that checks documents before a human ever opens them.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" className="min-h-[48px] px-8 text-base">
              <Link href="/login">Open the demo</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="min-h-[48px] px-8 text-base">
              <Link href="#flow">How it works</Link>
            </Button>
          </div>
        </section>

        <section id="flow" className="scroll-mt-20 pb-16">
          <h2 className="mb-8 text-center text-2xl font-bold md:text-3xl">The 4-step flow</h2>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li
                key={s.title}
                className="card-hover rounded-xl border border-border bg-card p-5"
              >
                <div className="mb-3 flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15">
                    <s.icon className="h-5 w-5 text-primary" aria-hidden />
                  </span>
                  <span className="font-mono text-sm text-muted-foreground">0{i + 1}</span>
                </div>
                <h3 className="mb-1 text-base font-semibold">{s.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="border-t border-border py-6">
        <p className="mx-auto max-w-6xl px-4 text-center text-xs text-muted-foreground">
          {DEMO_DISCLAIMER}
        </p>
      </footer>
    </div>
  );
}
