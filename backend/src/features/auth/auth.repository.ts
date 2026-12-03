import { getPrisma } from '../../db/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';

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
    },
  },
} satisfies Prisma.UserSelect;

export type UserRecord = Prisma.UserGetPayload<{ select: typeof userSelect }>;

export interface NewMember {
  email: string;
  passwordHash: string;
  fullName: string;
  organization: Pick<
    Prisma.OrganizationCreateWithoutUsersInput,
    | 'type'
    | 'name'
    | 'phone'
    | 'governorate'
    | 'district'
    | 'neighborhood'
    | 'address'
    | 'buildingDetails'
  >;
}

export const authRepository = {
  findUserByEmail: (email: string) =>
    getPrisma().user.findUnique({
      where: { email },
      select: { ...userSelect, passwordHash: true },
    }),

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
