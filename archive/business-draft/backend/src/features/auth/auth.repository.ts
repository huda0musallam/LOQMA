import { getPrisma } from '../../db/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { OrganizationType } from '../../generated/prisma/enums.js';
import { auditRepository } from '../audit/audit.repository.js';
import { organizationProfileSelect } from '../organizations/organizations.repository.js';
import type { OrganizationProfileInput } from '../organizations/organizations.schemas.js';

const authUserSelect = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  organization: { select: { id: true, type: true, name: true, verificationStatus: true } },
} as const satisfies Prisma.UserSelect;

export const authRepository = {
  findCredentials: (email: string) =>
    getPrisma().user.findUnique({ where: { email }, select: { id: true, passwordHash: true } }),

  emailExists: async (email: string) => (await getPrisma().user.count({ where: { email } })) > 0,

  /** Creates the organization (PENDING) and its first member in one transaction. */
  createMember: (input: {
    email: string;
    passwordHash: string;
    fullName: string;
    organization: OrganizationProfileInput & { type: OrganizationType };
  }) =>
    getPrisma().$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: input.organization,
        select: { id: true },
      });
      const user = await tx.user.create({
        data: {
          email: input.email,
          passwordHash: input.passwordHash,
          fullName: input.fullName,
          role: 'ORG_MEMBER',
          organizationId: organization.id,
        },
        select: { id: true },
      });
      await auditRepository.record(tx, {
        actorId: user.id,
        action: 'ORGANIZATION_SUBMITTED',
        entityType: 'ORGANIZATION',
        entityId: organization.id,
      });
      return user.id;
    }),

  /** Used only by the create-admin script. */
  createAdmin: (input: { email: string; passwordHash: string; fullName: string }) =>
    getPrisma().user.create({
      data: { ...input, role: 'ADMIN', organizationId: null },
      select: { id: true },
    }),

  findMe: (userId: string) =>
    getPrisma().user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        organization: { select: organizationProfileSelect },
      },
    }),

  createSession: (data: { userId: string; tokenHash: string; expiresAt: Date }) =>
    getPrisma().session.create({ data, select: { id: true } }),

  /** The session's user, or null when the session is unknown or expired. */
  findSessionUser: async (tokenHash: string, now: Date) => {
    const session = await getPrisma().session.findUnique({
      where: { tokenHash },
      select: { expiresAt: true, user: { select: authUserSelect } },
    });
    return session && session.expiresAt > now ? session.user : null;
  },

  deleteSession: (tokenHash: string) =>
    getPrisma().session.deleteMany({ where: { tokenHash } }),

  deleteExpiredSessions: (userId: string, now: Date) =>
    getPrisma().session.deleteMany({ where: { userId, expiresAt: { lte: now } } }),
};
