'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ROLES } from './constants';

// FRONTEND-ONLY role guard: the UI hides actions by role, but the real
// backend (Flask) MUST also enforce permissions on every request.

const AuthContext = createContext(null);

const STORAGE_KEY = 'complydesk_user';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) setUser(JSON.parse(raw));
    } catch {
      // ignore corrupt storage
    }
    setHydrated(true);
  }, []);

  const login = useCallback((userData, token) => {
    setUser(userData);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(userData));
    if (token) window.localStorage.setItem('complydesk_token', token);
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
