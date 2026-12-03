import { z } from 'zod';
import { apiRequest } from '@/shared/api/client';
import { isMockMode } from '@/config/api-mode';
import { mockLogin, mockLogout, mockMe, mockRegister } from '@/features/mock/services';
import { userSchema, type RegisterInput, type User } from './types';

export async function login(input: {email:string;password:string}): Promise<User> {
  if(isMockMode())return mockLogin(input.email);
  return apiRequest('/api/auth/login', userSchema, { method: 'POST', body: input });
}
export async function register(input: RegisterInput): Promise<User> {
  if(isMockMode())return mockRegister(input);
  return apiRequest('/api/auth/register', userSchema, { method: 'POST', body: input });
}
export async function getCurrentUser(signal?:AbortSignal): Promise<User> {
  if(isMockMode())return mockMe();
  return apiRequest('/api/auth/me', userSchema, { signal });
}
export async function logoutRequest(): Promise<void> {
  if(isMockMode()){await mockLogout();return;}
  return apiRequest('/api/auth/logout', z.undefined(), { method: 'POST' });
}
