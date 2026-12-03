import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetMockServicesForTests, mockLogin } from '@/features/mock/services';
import { AuthProvider } from './context';
import { AuthGuard } from './guard';

const { replace }=vi.hoisted(()=>({replace:vi.fn()}));
vi.mock('next/navigation',()=>({useRouter:()=>({replace}),usePathname:()=>'/charity/dashboard'}));

describe('AuthGuard',()=>{
 beforeEach(()=>{__resetMockServicesForTests();replace.mockClear();vi.stubEnv('NEXT_PUBLIC_API_MODE','mock');});
 afterEach(()=>vi.unstubAllEnvs());
 it('waits for session restore and redirects guests to login with a return path',async()=>{
  render(<AuthProvider><AuthGuard role="CHARITY"><p>محتوى محمي</p></AuthGuard></AuthProvider>);
  await waitFor(()=>expect(replace).toHaveBeenCalledWith('/login?returnTo=%2Fcharity%2Fdashboard'));
  expect(screen.queryByText('محتوى محمي')).toBeNull();
 });
 it('restores an existing session before rendering the protected page',async()=>{
  await mockLogin('charity@example.test');
  render(<AuthProvider><AuthGuard role="CHARITY"><p>محتوى محمي</p></AuthGuard></AuthProvider>);
  expect(await screen.findByText('محتوى محمي')).toBeTruthy();
  expect(replace).not.toHaveBeenCalled();
 });
 it('redirects an authenticated user to the dashboard for their role',async()=>{
  await mockLogin('charity@example.test');
  render(<AuthProvider><AuthGuard role="RESTAURANT"><p>محتوى مطعم</p></AuthGuard></AuthProvider>);
  await waitFor(()=>expect(replace).toHaveBeenCalledWith('/charity/dashboard'));
  expect(screen.queryByText('محتوى مطعم')).toBeNull();
 });
});
