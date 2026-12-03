import { getPrisma } from '../../db/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { Governorate, OrganizationType } from '../../generated/prisma/enums.js';

// What the API may know about a user. The password hash is selected only for sign-in.
const userSelect = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  organization: {
    select: {
      id: true,
      type: true,
      name: true,
      status: true,
      phone: true,
      governorate: true,
      district: true,
      neighborhood: true,
      address: true,
      buildingDetails: true,
      profileCompletedAt: true,
    },
  },
} satisfies Prisma.UserSelect;

export type UserRecord = Prisma.UserGetPayload<{ select: typeof userSelect }>;

export interface NewMember {
  email: string;
  passwordHash: string;
  fullName: string;
  /** Registration only knows the name and the kind of account; the profile comes later. */
  organization: { type: OrganizationType; name: string };
}

/** The details that complete an organization's profile. */
export interface OrganizationProfile {
  type: OrganizationType;
  phone: string;
  governorate: Governorate;
  district: string;
  neighborhood: string | null;
  address: string;
  buildingDetails: string | null;
}

export const authRepository = {
  findUserByEmail: (email: string) =>
    getPrisma().user.findUnique({
      where: { email },
      select: { ...userSelect, passwordHash: true },
    }),

  findUserById: (id: string) => getPrisma().user.findUnique({ where: { id }, select: userSelect }),

  /**
   * Conditional update: stores the profile only while the organization is still PENDING, so a
   * profile is never changed under a review decision. Returns the number of rows changed.
   */
  saveProfile: async (
    organizationId: string,
    profile: OrganizationProfile,
    completedAt: Date,
  ): Promise<number> => {
    const { count } = await getPrisma().organization.updateMany({
      where: { id: organizationId, status: 'PENDING' },
      data: { ...profile, profileCompletedAt: completedAt },
    });
    return count;
  },

  /** One nested write, so the user and its organization are created atomically. */
  createMemberWithOrganization: ({ organization, ...user }: NewMember): Promise<UserRecord> =>
    getPrisma().user.create({
      data: { ...user, role: 'MEMBER', organization: { create: organization } },
      select: userSelect,
    }),

  createAdmin: (admin: {
    email: string;
    passwordHash: string;
    fullName: string;
  }): Promise<UserRecord> =>
    getPrisma().user.create({ data: { ...admin, role: 'ADMIN' }, select: userSelect }),

  createSession: (session: { tokenHash: string; userId: string; expiresAt: Date }) =>
    getPrisma().session.create({ data: session, select: { id: true } }),

  findSessionByTokenHash: (tokenHash: string) =>
    getPrisma().session.findUnique({
      where: { tokenHash },
      select: { id: true, expiresAt: true, user: { select: userSelect } },
    }),

  deleteSessionByTokenHash: (tokenHash: string) =>
    getPrisma().session.deleteMany({ where: { tokenHash } }),

  deleteExpiredSessions: (userId: string, now: Date) =>
    getPrisma().session.deleteMany({ where: { userId, expiresAt: { lte: now } } }),
};
