import { beforeEach, describe, expect, it } from 'vitest';
import { __resetMockServicesForTests, mockCancelReservation, mockCharityDashboard, mockConfirmReceipt, mockCreateReservation, mockMe, mockGetDonation, mockGetReservation, mockListDonations, mockLogin, mockLogout, mockRegister } from './services';

describe('isolated mock service flows',()=>{
 beforeEach(()=>__resetMockServicesForTests());
 it('registers, restores the in-memory session, and logs out without browser storage',async()=>{
  const user=await mockRegister({fullName:'مسؤول الجمعية',organizationName:'جمعية النور',email:'charity@example.test',password:'Password123',phone:'+963944123456',role:'CHARITY',governorate:'DAMASCUS',district:'الميدان',neighborhood:null,address:'شارع النور',buildingDetails:null});
  expect(user.organization?.status).toBe('PENDING');expect(await mockMe()).toEqual(user);
  await mockLogout();await expect(mockMe()).rejects.toMatchObject({status:401,code:'UNAUTHENTICATED'});
 });
 it('limits reservations by approval and availability, restores cancelled stock, and counts received quantity only',async()=>{
  await mockRegister({fullName:'مسؤول الجمعية',organizationName:'جمعية النور',email:'charity@example.test',password:'Password123',phone:'+963944123456',role:'CHARITY',governorate:'DAMASCUS',district:'الميدان',neighborhood:null,address:'شارع النور',buildingDetails:null});
  await expect(mockCreateReservation({donationId:'demo-donation-meals',quantity:1})).rejects.toMatchObject({code:'ORGANIZATION_NOT_APPROVED'});
  await mockLogin('charity@example.test');
  await expect(mockCreateReservation({donationId:'demo-donation-meals',quantity:19})).rejects.toMatchObject({code:'INSUFFICIENT_QUANTITY'});
  const created=await mockCreateReservation({donationId:'demo-donation-meals',quantity:8});
  expect((await mockGetDonation('demo-donation-meals')).availableQuantity).toBe(10);
  await mockCancelReservation(created.id);expect((await mockGetDonation('demo-donation-meals')).availableQuantity).toBe(18);
  await mockConfirmReceipt('demo-reservation-picked-up',7);
  expect((await mockGetReservation('demo-reservation-picked-up')).status).toBe('COMPLETED');
  expect((await mockCharityDashboard()).totalMealsCollected).toBe(7);
  expect((await mockListDonations({page:1,pageSize:20,status:'AVAILABLE'})).total).toBe(2);
 });
});
