/**
 * Any email address may hold an account (docs/adr/0030-personal-email-domains.md). The one refusal
 * left is a `+tag` address at a public mail provider listed in ALLOWED_PERSONAL_EMAIL_DOMAINS (see
 * src/server/env.ts): `name+x@gmail.com` reaches the same inbox as `name@gmail.com`, so allowing it
 * would let one person hold several accounts and spread their sign-in limits across them. Whether
 * the text is an email address at all is the contract's job. This file only holds the pure logic so
 * it can be unit-tested and reused.
 */

/**
 * How an address is written, wherever it is stored or compared. Addresses are kept lower-case
 * (a CHECK constraint on `User.uniEmail` enforces it), and they identify a person: sign-in,
 * adding a member and the uniqueness constraint must all agree on the same spelling. Applied by
 * the contract fields and again by the services that store one.
 */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

/** "gmail.com, @Outlook.com" → ["gmail.com", "outlook.com"] */
export function parseEmailDomains(raw: string): string[] {
  return raw
    .split(',')
    .map((domain) => domain.trim().toLowerCase().replace(/^@/, ''))
    .filter((domain) => domain.length > 0);
}

export type EmailAddressProblem = 'email_alias_not_allowed';

/**
 * Null when the (normalised) address may hold an account, else why not. `aliasFreeDomains` are
 * matched exactly, subdomains not included.
 */
export function checkEmailAddress(
  email: string,
  aliasFreeDomains: readonly string[],
): EmailAddressProblem | null {
  const at = email.lastIndexOf('@');
  const aliased = email.slice(0, at).includes('+');
  return aliased && aliasFreeDomains.includes(email.slice(at + 1).toLowerCase())
    ? 'email_alias_not_allowed'
    : null;
}
