'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useAsync } from '@/shared/hooks/useAsync';
import { getCurrentUser, login as loginRequest, logoutRequest, register as registerRequest } from './service';
import type { RegisterInput, User } from './types';

type AuthValue = { user: User | null; status: 'loading' | 'guest' | 'authenticated' | 'error'; login: (email: string, password: string) => Promise<User>; register: (input: RegisterInput) => Promise<User>; updateUser:(user:User)=>void; logout: () => Promise<void>; refresh: () => void };
const AuthContext = createContext<AuthValue | null>(null);
const restoreSession = (_signal: AbortSignal) => getCurrentUser(_signal);

export function AuthProvider({ children }: { children: ReactNode }) {
  const {state,retry}=useAsync(restoreSession);
  const [override,setOverride]=useState<{status:'guest'|'authenticated';user:User|null}|null>(null);
  const restoredStatus:AuthValue['status']=state.status==='loading'?'loading':state.status==='success'?'authenticated':state.error.status===401?'guest':'error';
  const status=override?.status??restoredStatus;
  const user=override?override.user:(state.status==='success'?state.data:null);
  const refresh=useCallback(()=>{setOverride(null);retry();},[retry]);
  const login=useCallback(async(email:string,password:string)=>{const next=await loginRequest({email,password});setOverride({status:'authenticated',user:next});return next;},[]);
  const register=useCallback(async(input:RegisterInput)=>{const next=await registerRequest(input);setOverride({status:'authenticated',user:next});return next;},[]);
  const updateUser=useCallback((next:User)=>setOverride({status:'authenticated',user:next}),[]);
  const logout=useCallback(async()=>{await logoutRequest();setOverride({status:'guest',user:null});},[]);
  const value=useMemo(()=>({user,status,login,register,updateUser,logout,refresh}),[user,status,login,register,updateUser,logout,refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(){const value=useContext(AuthContext);if(!value)throw new Error('useAuth must be used inside AuthProvider');return value;}
