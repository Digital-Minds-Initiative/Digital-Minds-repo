/*
 * Apple Wallet setup, the part a machine can do: `pnpm wallet:apple csr` and `pnpm wallet:apple env`.
 *
 * Apple only signs a Pass Type ID certificate for a paid Developer account, so two steps stay with the
 * account holder in developer.apple.com (docs/adr/0036-phone-access-and-member-home.md has the whole walk-through):
 *
 *   1. `pnpm wallet:apple csr`            makes the private key and the certificate request (`.wallet/`).
 *      Upload `.wallet/pass.csr` when Apple asks for it, download the `pass.cer` it gives back.
 *   2. `pnpm wallet:apple env <pass.cer>` turns it into PEM, fetches Apple's WWDR G4 certificate, and
 *      writes the five WALLET_* values into `.env.local` (git-ignored, replaced in place).
 *
 * The key and the values never leave this machine and are never printed. Needs `openssl` on the PATH
 * (it comes with Git for Windows). Nothing here talks to a database.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const DIR = resolve(process.cwd(), '.wallet');
const KEY = join(DIR, 'pass-key.pem');
const CSR = join(DIR, 'pass.csr');
const WWDR_URL = 'https://www.apple.com/certificateauthority/AppleWWDRCAG4.cer';
const ENV_FILE = resolve(process.cwd(), '.env.local');
const NAMES = [
  'WALLET_PASS_TYPE_ID',
  'WALLET_TEAM_ID',
  'WALLET_SIGNER_CERT',
  'WALLET_SIGNER_KEY',
  'WALLET_WWDR_CERT',
] as const;

const USAGE = [
  'Usage:',
  '  pnpm wallet:apple csr',
  '  pnpm wallet:apple env <pass.cer> [--pass-type-id pass.example.app] [--team-id ABCDE12345]',
].join('\n');

function openssl(args: string[]): Buffer {
  try {
    return execFileSync('openssl', args, { stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (error) {
    const missing = (error as NodeJS.ErrnoException).code === 'ENOENT';
    throw new Error(
      missing
        ? 'openssl is not on the PATH (Git for Windows ships one in C:\\Program Files\\Git\\usr\\bin).'
        : `openssl failed: ${String((error as { stderr?: Buffer }).stderr ?? error)}`,
      { cause: error },
    );
  }
}

function csr(): void {
  mkdirSync(DIR, { recursive: true });
  if (existsSync(KEY)) {
    throw new Error(
      `${KEY} already exists. Keep it: the certificate Apple issues only fits this key. ` +
        'Delete the .wallet folder first if you really want to start over.',
    );
  }
  openssl(['genrsa', '-out', KEY, '2048']);
  openssl([
    'req',
    '-new',
    '-key',
    KEY,
    '-out',
    CSR,
    '-subj',
    '/CN=Digital Minds Wallet Pass/O=Digital Minds',
  ]);
  console.log(`Made ${CSR}.`);
  console.log('Next, in developer.apple.com → Certificates, Identifiers & Profiles:');
  console.log(
    '  1. Identifiers → + → Pass Type IDs → register an id such as pass.sa.edu.uqu.digitalminds',
  );
  console.log('  2. Open it → Create Certificate → upload .wallet/pass.csr → download pass.cer');
  console.log('Then run: pnpm wallet:apple env <path to pass.cer>');
}

/** Runs `openssl x509` on bytes. A temporary file, not a pipe: Git for Windows' openssl mangles stdin. */
function x509(bytes: Buffer, args: string[], inform: 'der' | 'pem'): string {
  mkdirSync(DIR, { recursive: true });
  const file = join(DIR, 'input.tmp');
  writeFileSync(file, bytes);
  try {
    return openssl(['x509', '-inform', inform, '-in', file, ...args]).toString('utf8');
  } finally {
    rmSync(file, { force: true });
  }
}

function flag(argv: string[], name: string): string | null {
  const at = argv.indexOf(name);
  return at >= 0 ? (argv[at + 1] ?? null) : null;
}

/** `UID=pass.x` and `OU=TEAMID` are in the subject Apple puts on a Pass Type ID certificate. */
function subjectField(subject: string, key: string): string | null {
  const match = new RegExp(`(?:^|[,/\\s])${key}\\s*=\\s*([^,/\\n]+)`).exec(subject);
  return match?.[1]?.trim() ?? null;
}

async function toEnv(argv: string[]): Promise<void> {
  const cerPath = argv.find((arg, i) => !arg.startsWith('--') && !argv[i - 1]?.startsWith('--'));
  if (!cerPath) throw new Error(USAGE);
  if (!existsSync(KEY))
    throw new Error('Run `pnpm wallet:apple csr` first: .wallet/pass-key.pem is missing.');
  const der = readFileSync(resolve(cerPath));

  const isPem = der.subarray(0, 11).toString('utf8') === '-----BEGIN ';
  const certPem = x509(der, ['-outform', 'pem'], isPem ? 'pem' : 'der');
  const subject = x509(Buffer.from(certPem), ['-noout', '-subject', '-nameopt', 'RFC2253'], 'pem');
  const passTypeId = flag(argv, '--pass-type-id') ?? subjectField(subject, 'UID');
  const teamId = flag(argv, '--team-id') ?? subjectField(subject, 'OU');
  if (!passTypeId || !teamId) {
    throw new Error(
      'Could not read the Pass Type ID or Team ID from the certificate; pass --pass-type-id and --team-id.',
    );
  }

  const response = await fetch(WWDR_URL);
  if (!response.ok)
    throw new Error(`Could not download Apple's WWDR certificate (${response.status}).`);
  const wwdrPem = x509(Buffer.from(await response.arrayBuffer()), ['-outform', 'pem'], 'der');

  const b64 = (text: string) => Buffer.from(text, 'utf8').toString('base64');
  const values: Record<(typeof NAMES)[number], string> = {
    WALLET_PASS_TYPE_ID: passTypeId,
    WALLET_TEAM_ID: teamId,
    WALLET_SIGNER_CERT: b64(certPem),
    WALLET_SIGNER_KEY: b64(readFileSync(KEY, 'utf8')),
    WALLET_WWDR_CERT: b64(wwdrPem),
  };

  const kept = (existsSync(ENV_FILE) ? readFileSync(ENV_FILE, 'utf8').split(/\r?\n/) : []).filter(
    (line) => !NAMES.some((name) => line.startsWith(`${name}=`)),
  );
  while (kept.length > 0 && kept[kept.length - 1] === '') kept.pop();
  const lines = [...kept, ...NAMES.map((name) => `${name}=${values[name]}`), ''];
  writeFileSync(ENV_FILE, lines.join('\n'), { mode: 0o600 });
  console.log(
    `Wrote ${NAMES.length} WALLET_* values to .env.local (Pass Type ID ${passTypeId}, Team ${teamId}).`,
  );
  console.log(
    'Restart `pnpm dev`: «Add to Apple Wallet» is switched on. For a hosted environment, set the same',
  );
  console.log(
    'five variables in Vercel yourself (README §12.4); this script never touches a hosted setting.',
  );
}

const [command, ...rest] = process.argv.slice(2);
try {
  if (command === 'csr') csr();
  else if (command === 'env') await toEnv(rest);
  else throw new Error(USAGE);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
