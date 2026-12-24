import { describe, expect, it } from 'vitest';

import { checkEmailAddress, normalizeEmail, parseEmailDomains } from '../email-domains';

describe('normalizeEmail', () => {
  it('trims and lower-cases, so one address has one spelling', () => {
    expect(normalizeEmail('  Some.One@Gmail.COM ')).toBe('some.one@gmail.com');
  });
});

describe('parseEmailDomains', () => {
  it('reads a comma-separated list, tolerating spaces, case and a leading @', () => {
    expect(parseEmailDomains(' Gmail.com, @outlook.com ,')).toEqual(['gmail.com', 'outlook.com']);
    expect(parseEmailDomains('')).toEqual([]);
  });
});

describe('checkEmailAddress', () => {
  const providers = ['gmail.com', 'outlook.com'];

  it('takes an address at any domain', () => {
    for (const email of [
      's000000001@st.uqu.edu.sa',
      'someone@gmail.com',
      'someone@yahoo.com',
      'someone@company.co',
    ]) {
      expect(checkEmailAddress(email, providers)).toBeNull();
    }
  });

  it('refuses a +tag at a listed provider', () => {
    expect(checkEmailAddress('someone+club@gmail.com', providers)).toBe('email_alias_not_allowed');
    expect(checkEmailAddress('someone+@outlook.com', providers)).toBe('email_alias_not_allowed');
  });

  it('leaves a +tag alone everywhere else, subdomains of a provider included', () => {
    expect(checkEmailAddress('staff+club@uqu.edu.sa', providers)).toBeNull();
    expect(checkEmailAddress('someone+x@mail.gmail.com', providers)).toBeNull();
    expect(checkEmailAddress('someone+x@gmail.com', [])).toBeNull();
  });
});
