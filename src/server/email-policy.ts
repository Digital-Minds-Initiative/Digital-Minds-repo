import 'server-only';

import { checkEmailAddress } from '@/shared/lib/email-domains';

import { env } from './env';
import { ValidationError } from './errors';

/**
 * Public mail providers where a `+tag` address is refused (docs/adr/0030-personal-email-domains.md).
 * They come from the environment, so this check runs on the server rather than in the shared Zod
 * contract.
 */
export const aliasFreeEmailDomains: readonly string[] = env.ALLOWED_PERSONAL_EMAIL_DOMAINS;

export function assertAllowedEmail(
  email: string,
  path: Array<string | number> = ['body', 'uniEmail'],
): void {
  const problem = checkEmailAddress(email, aliasFreeEmailDomains);
  if (problem) {
    throw new ValidationError([
      { path, code: problem, message: 'Use the address without a "+" alias.' },
    ]);
  }
}
