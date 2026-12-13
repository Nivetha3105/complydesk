'use client';

import { useEffect, useState } from 'react';

// True when the browser reports no connection. Used to disable actions that
// need the network (submit, approve, upload, reminders) while offline.
export function useOffline() {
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
  return offline;
}
