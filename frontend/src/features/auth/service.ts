import { z } from 'zod';
import { apiRequest } from '@/shared/api/client';
import { userSchema, type RegisterInput, type User } from './types';

const loginInputSchema = z.object({ email: z.string().email(), password: z.string() });
export async function login(input: z.infer<typeof loginInputSchema>): Promise<User> {
  return apiRequest('/api/auth/login', userSchema, { method: 'POST', body: input });
}
export async function register(input: RegisterInput): Promise<User> {
  return apiRequest('/api/auth/register', userSchema, { method: 'POST', body: input });
}
export async function getCurrentUser(): Promise<User> {
  return apiRequest('/api/auth/me', userSchema);
}
export async function logoutRequest(): Promise<void> {
  return apiRequest('/api/auth/logout', z.undefined(), { method: 'POST' });
}
