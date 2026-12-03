import { z } from 'zod';
import { apiRequest } from '@/shared/api/client';
import { userSchema, type RegisterInput, type User } from './types';

export async function login(input: {email:string;password:string}): Promise<User> {
  return apiRequest('/api/auth/login', userSchema, { method: 'POST', body: input });
}
export async function register(input: RegisterInput): Promise<User> {
  return apiRequest('/api/auth/register', userSchema, { method: 'POST', body: input });
}
export async function getCurrentUser(signal?:AbortSignal): Promise<User> {
  return apiRequest('/api/auth/me', userSchema, { signal });
}
export async function logoutRequest(): Promise<void> {
  return apiRequest('/api/auth/logout', z.undefined(), { method: 'POST' });
}
