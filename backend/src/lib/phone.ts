const COUNTRY_CODE = '963';
const ARABIC_INDIC_ZERO = 0x0660;

// National number without the leading 0: a mobile number (9 + 8 digits) or a landline
// (area code starting 1 to 5, 8 or 9 digits in total).
const NATIONAL_NUMBER = /^(?:9\d{8}|[1-5]\d{7,8})$/;

/**
 * Returns a Syrian phone number as `+963` followed by the national number, or null when the
 * input is not a Syrian number. Accepts `+963…`, `00963…`, `963…` and the local `0…` form,
 * written with spaces, dashes, dots, parentheses or Arabic-Indic digits.
 */
export function normalizeSyrianPhone(input: string): string | null {
  const compact = input
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - ARABIC_INDIC_ZERO))
    .replace(/[\s\-().]/g, '');

  let national: string;
  if (compact.startsWith(`+${COUNTRY_CODE}`)) {
    national = compact.slice(COUNTRY_CODE.length + 1);
  } else if (compact.startsWith(`00${COUNTRY_CODE}`)) {
    national = compact.slice(COUNTRY_CODE.length + 2);
  } else if (compact.startsWith('0')) {
    national = compact.slice(1);
  } else if (compact.startsWith(COUNTRY_CODE)) {
    national = compact.slice(COUNTRY_CODE.length);
  } else {
    return null;
  }

  return NATIONAL_NUMBER.test(national) ? `+${COUNTRY_CODE}${national}` : null;
}
