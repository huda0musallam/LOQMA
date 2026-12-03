import type { OrganizationType, UserRole, VerificationStatus } from '../generated/prisma/enums.js';

export interface AuthOrganization {
  id: string;
  type: OrganizationType;
  name: string;
  verificationStatus: VerificationStatus;
}

/** The signed-in user, resolved from the session cookie on every request. */
export interface AuthContext {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  /** null for admins. */
  organization: AuthOrganization | null;
}

/** An organization member: the organization is always present. */
export type MemberContext = AuthContext & { organization: AuthOrganization };

export const DONOR_TYPES = ['RESTAURANT', 'BAKERY'] as const satisfies readonly OrganizationType[];

export function isDonorType(type: OrganizationType): boolean {
  return (DONOR_TYPES as readonly OrganizationType[]).includes(type);
}
