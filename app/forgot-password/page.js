'use client';

import { useState } from 'react';
import Link from 'next/link';
import { KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';

export default function ForgotPassword() {
  const { toast } = useToast();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);

  const submit = (e) => {
    e.preventDefault();
    setSent(true);
    toast({ title: 'Reset link sent', description: 'Check your inbox (demo only — nothing was actually sent).' });
  };

  return (
    <main className="page-fade flex min-h-dvh items-center justify-center bg-background p-4">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-6">
        <h1 className="mb-1 text-2xl font-bold">Forgot password</h1>
        <p className="mb-6 text-sm text-muted-foreground">
          Enter your email and we will send a reset link. This screen is UI-only in the demo.
        </p>
        {sent ? (
          <div className="space-y-4 text-center">
            <KeyRound className="mx-auto h-10 w-10 text-success" aria-hidden />
            <p className="text-sm">If an account exists for <span className="font-medium">{email}</span>, a reset link is on its way.</p>
            <Button asChild variant="outline" className="w-full min-h-[44px]">
              <Link href="/login">Back to login</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </div>
            <Button type="submit" className="w-full min-h-[44px]">Send reset link</Button>
            <p className="text-center text-sm text-muted-foreground">
              <Link href="/login" className="text-primary hover:underline">Back to login</Link>
            </p>
          </form>
        )}
      </div>
    </main>
  );
}
