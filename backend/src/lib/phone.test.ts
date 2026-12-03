import { describe, expect, it } from 'vitest';
import { normalizeSyrianPhone } from './phone.js';

describe('normalizeSyrianPhone', () => {
  it.each([
    ['+963944123456', '+963944123456'],
    ['00963944123456', '+963944123456'],
    ['963944123456', '+963944123456'],
    ['0944123456', '+963944123456'],
    ['0944 123 456', '+963944123456'],
    ['+963 (944) 123-456', '+963944123456'],
    ['٠٩٤٤١٢٣٤٥٦', '+963944123456'],
  ])('normalizes the mobile number %s', (input, expected) => {
    expect(normalizeSyrianPhone(input)).toBe(expected);
  });

  it('keeps a local mobile number whose operator prefix looks like the country code', () => {
    expect(normalizeSyrianPhone('0963123456')).toBe('+963963123456');
  });

  it.each([
    ['0112345678', '+963112345678'],
    ['+963 21 2345678', '+963212345678'],
    ['031234567', '+96331234567'],
  ])('normalizes the landline number %s', (input, expected) => {
    expect(normalizeSyrianPhone(input)).toBe(expected);
  });

  it.each([
    ['empty text', ''],
    ['letters', '0944abc456'],
    ['a mobile number that is too short', '094412345'],
    ['a mobile number that is too long', '09441234567'],
    ['another country code', '+971501234567'],
    ['no leading zero or country code', '944123456'],
    ['a national number starting with an unused digit', '0712345678'],
  ])('rejects %s', (_label, input) => {
    expect(normalizeSyrianPhone(input)).toBeNull();
  });
});
