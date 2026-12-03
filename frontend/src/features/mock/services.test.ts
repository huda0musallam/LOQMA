import { beforeEach, describe, expect, it } from 'vitest';
import {
  __resetMockServicesForTests,
  mockCharityDashboard,
  mockCreateReservation,
  mockLogin,
  mockLogout,
  mockMe,
  mockRegister,
} from './services';

const registration = {
  fullName: 'مسؤولة الجمعية',
  organizationName: 'جمعية النور',
  email: 'charity@example.test',
  password: 'Password123',
  phone: '+963944123456',
  role: 'CHARITY' as const,
  governorate: 'DAMASCUS' as const,
  district: 'الميدان',
  neighborhood: null,
  address: 'شارع النور',
  buildingDetails: null,
};

describe('isolated mock service flows', () => {
  beforeEach(() => __resetMockServicesForTests());

  it('registers a pending organization and restores the in-memory session', async () => {
    const user = await mockRegister(registration);
    expect(user.organization?.status).toBe('PENDING');
    expect(await mockMe()).toEqual(user);

    await mockLogout();
    await expect(mockMe()).rejects.toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
  });

  it('never grants approval in mock login or permits a pending charity to reserve', async () => {
    const user = await mockLogin('charity@example.test');
    expect(user.organization?.status).toBe('PENDING');

    await expect(
      mockCreateReservation({ donationId: '00000000-0000-4000-8000-000000000101', quantity: 1 }),
    ).rejects.toMatchObject({ status: 403, code: 'ORGANIZATION_NOT_APPROVED' });

    await expect(mockCharityDashboard()).resolves.toMatchObject({
      totalReservations: 0,
      totalMealsCollected: 0,
    });
  });
});
