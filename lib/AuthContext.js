'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, USE_MOCK } from './api/client';
import { ROLES } from './constants';

// FRONTEND-ONLY role guard: the UI hides actions by role, but the real
// backend (Flask) MUST also enforce permissions on every request.

const AuthContext = createContext(null);

const STORAGE_KEY = 'complydesk_user';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [hydrated, setHydrated] = useState(false);

  const login = useCallback((userData, token) => {
    setUser(userData);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(userData));
    if (token) window.localStorage.setItem('complydesk_token', token);
    else window.localStorage.removeItem('complydesk_token');
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem('complydesk_token');
    // Clear PWA caches so nothing is served to or kept for another user
    // (tokens and cached API data must not survive logout).
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then((reg) => {
        reg.active && reg.active.postMessage({ type: 'CLEAR_CACHES' });
      });
      navigator.serviceWorker.controller?.postMessage({ type: 'CLEAR_CACHES' });
    }
    if ('caches' in window) {
      window.caches.keys().then((keys) => {
        keys.forEach((k) => window.caches.delete(k));
      });
    }
  }, []);

  const switchRole = useCallback(
    (role) => {
      if (!USE_MOCK) return;
      const labels = {
        [ROLES.COLLEGE]: 'Demo College User',
        [ROLES.REVIEWER]: 'Demo Reviewer',
        [ROLES.ADMIN]: 'Demo Admin',
      };
      const next = { name: labels[role] || 'Demo User', role, email: `demo@complydesk.test` };
      setUser(next);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    },
    []
  );

  useEffect(() => {
    let active = true;
    const storedToken = window.localStorage.getItem('complydesk_token');

    if (USE_MOCK) {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw && active) setUser(JSON.parse(raw));
      } catch {
        window.localStorage.removeItem(STORAGE_KEY);
      }
      setHydrated(true);
    } else if (storedToken) {
      api.getCurrentUser().then((result) => {
        if (!active) return;
        if (result.ok) {
          setUser(result.data);
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(result.data));
        } else {
          setUser(null);
          window.localStorage.removeItem(STORAGE_KEY);
          window.localStorage.removeItem('complydesk_token');
        }
        setHydrated(true);
      });
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
      setUser(null);
      setHydrated(true);
    }

    const handleUnauthorized = () => {
      setUser(null);
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem('complydesk_token');
    };
    window.addEventListener('complydesk:unauthorized', handleUnauthorized);
    return () => {
      active = false;
      window.removeEventListener('complydesk:unauthorized', handleUnauthorized);
    };
  }, []);

  const value = useMemo(
    () => ({ user, hydrated, login, logout, switchRole, hasRole: (...roles) => user && roles.includes(user.role) }),
    [user, hydrated, login, logout, switchRole]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
