'use client';

import { useEffect, useState } from 'react';
import { WifiOff, Download, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  if (!offline) return null;

  return (
    <div role="status" className="flex items-center justify-center gap-2 bg-warning px-4 py-1.5 text-sm font-medium text-warning-foreground">
      <WifiOff className="h-4 w-4" aria-hidden />
      You are offline. Some features may be unavailable.
    </div>
  );
}

export function InstallPrompt() {
  const [deferred, setDeferred] = useState(null);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    setDismissed(window.localStorage.getItem('complydesk_install_dismissed') === '1');
    const onPrompt = (e) => {
      e.preventDefault();
      setDeferred(e);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  if (!deferred || dismissed) return null;

  const install = async () => {
    if (deferred) {
      deferred.prompt();
      await deferred.userChoice;
      setDeferred(null);
    }
  };

  const dismiss = () => {
    window.localStorage.setItem('complydesk_install_dismissed', '1');
    setDismissed(true);
  };

  return (
    <div className="fixed bottom-20 left-1/2 z-40 flex w-[92%] max-w-md -translate-x-1/2 items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-lg md:bottom-6 md:left-auto md:right-6 md:translate-x-0">
      <Download className="h-5 w-5 shrink-0 text-primary" aria-hidden />
      <p className="flex-1 text-sm">Install ComplyDesk for quick access on this device.</p>
      <Button size="sm" onClick={install}>Install</Button>
      <button onClick={dismiss} aria-label="Dismiss install prompt" className="rounded-md p-1 hover:bg-muted">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
