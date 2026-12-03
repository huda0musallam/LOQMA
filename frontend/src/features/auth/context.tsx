'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError } from '@/shared/api/client';
import { getCurrentUser, login as loginRequest, logoutRequest, register as registerRequest } from './service';
import type { RegisterInput, User } from './types';

type AuthValue = { user: User | null; status: 'loading' | 'guest' | 'authenticated' | 'error'; login: (email: string, password: string) => Promise<User>; register: (input: RegisterInput) => Promise<User>; logout: () => Promise<void>; refresh: () => Promise<void> };
const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthValue['status']>('loading');
  const refresh = useCallback(async () => {
    setStatus('loading');
    try { const current = await getCurrentUser(); setUser(current); setStatus('authenticated'); }
    catch (error) { setUser(null); setStatus(error instanceof ApiError && error.status === 401 ? 'guest' : 'error'); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const login = useCallback(async (email: string, password: string) => { const next = await loginRequest({ email, password }); setUser(next); setStatus('authenticated'); return next; }, []);
  const register = useCallback(async (input: RegisterInput) => { const next = await registerRequest(input); setUser(next); setStatus('authenticated'); return next; }, []);
  const logout = useCallback(async () => { await logoutRequest(); setUser(null); setStatus('guest'); }, []);
  const value = useMemo(() => ({ user, status, login, register, logout, refresh }), [user, status, login, register, logout, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() { const value = useContext(AuthContext); if (!value) throw new Error('useAuth must be used inside AuthProvider'); return value; }
