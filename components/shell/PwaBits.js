'use client';

import { useEffect, useState } from 'react';
import { WifiOff, Download, X, RefreshCcw, Share, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';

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
      Offline — saved data is read-only. Network actions are unavailable until you reconnect.
    </div>
  );
}

// True on iPhone/iPad Safari (not standalone-capable Android Chrome).
function isIosSafari() {
  if (typeof navigator === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && 'ontouchend' in document);
  const standalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua) && !standalone;
}

export function InstallPrompt() {
  const [deferred, setDeferred] = useState(null);
  const [showIosTip, setShowIosTip] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    setDismissed(window.localStorage.getItem('complydesk_install_dismissed') === '1');
    if (isIosSafari() && window.localStorage.getItem('complydesk_ios_tip_dismissed') !== '1') {
      setShowIosTip(true);
    }
    const onPrompt = (e) => {
      e.preventDefault();
      setDeferred(e);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  const dismiss = (key) => {
    window.localStorage.setItem(key, '1');
    setDismissed(true);
    setShowIosTip(false);
  };

  if (!dismissed && deferred) {
    const install = async () => {
      deferred.prompt();
      await deferred.userChoice;
      setDeferred(null);
    };
    return (
      <div className="safe-bottom fixed bottom-20 left-1/2 z-40 flex w-[92%] max-w-md -translate-x-1/2 items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-lg md:bottom-6 md:left-auto md:right-6 md:translate-x-0">
        <Download className="h-5 w-5 shrink-0 text-primary" aria-hidden />
        <p className="flex-1 text-sm">Install ComplyDesk for quick access on this device.</p>
        <Button size="sm" onClick={install} className="min-h-[44px]">Install</Button>
        <button onClick={() => dismiss('complydesk_install_dismissed')} aria-label="Dismiss install prompt" className="min-h-[44px] min-w-[44px] rounded-md p-2 hover:bg-muted">
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  if (showIosTip) {
    return (
      <div className="safe-bottom fixed bottom-20 left-1/2 z-40 flex w-[92%] max-w-md -translate-x-1/2 items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-lg md:bottom-6 md:left-auto md:right-6 md:translate-x-0">
        <span className="flex items-center gap-1 text-primary" aria-hidden>
          <Share className="h-4 w-4" /> <Plus className="h-4 w-4" />
        </span>
        <p className="flex-1 text-sm">Tap <span className="font-medium">Share</span>, then <span className="font-medium">Add to Home Screen</span> to install ComplyDesk.</p>
        <button onClick={() => dismiss('complydesk_ios_tip_dismissed')} aria-label="Dismiss install tip" className="min-h-[44px] min-w-[44px] rounded-md p-2 hover:bg-muted">
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return null;
}

// Listens for the service-worker update message and offers a refresh.
export function UpdateToast() {
  const { toast } = useToast();

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event) => {
      if (event.data && event.data.type === 'SW_UPDATED') {
        toast({
          title: 'New version available',
          description: 'Tap Refresh to load the latest update.',
          action: (
            <Button size="sm" variant="outline" className="min-h-[44px]" onClick={() => window.location.reload()}>
              <RefreshCcw className="mr-1 h-3.5 w-3.5" aria-hidden /> Refresh
            </Button>
          ),
          duration: 15000,
        });
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [toast]);

  return null;
}

// Deprecated duplicate; use lib/useOffline.js instead.
