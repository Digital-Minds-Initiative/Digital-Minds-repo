import 'server-only';

/**
 * Ordering a points ranking. Pure, and deliberately not left to the database: the figure is an
 * aggregate two relations away and the list's `where` is a branded scope that must not be
 * rewritten as SQL by hand (docs/adr/0020-members-list-filtering.md).
 */

export interface RankedMember {
  id: string;
  /** The Arabic-folded name, so أ/إ/آ and ة/ه variants of one name tie with each other. */
  searchName: string;
  points: number;
}

/**
 * Sorts by points, then by the folded name, then by the id — a *total* order, so the result does
 * not depend on the order the rows arrived in, and a member can never repeat or vanish between
 * one page and the next.
 *
 * Returns a new array; the input is left alone.
 */
export function rankByPoints<T extends RankedMember>(
  members: readonly T[],
  order: 'asc' | 'desc',
): T[] {
  const direction = order === 'desc' ? -1 : 1;
  return [...members].sort(
    (a, b) =>
      direction * (a.points - b.points) ||
      compare(a.searchName, b.searchName) ||
      compare(a.id, b.id),
  );
}

/**
 * Code-unit order, which for the folded Arabic alphabet is alphabetical order and matches what
 * Postgres gives for the same strings (docs/adr/0020-members-list-filtering.md). Deliberately not
 * `localeCompare`: that depends on the runtime's locale data, and this order has to be stable
 * across machines.
 */
function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export interface RoleRankedMember {
  id: string;
  searchName: string;
  /** The club role: an officer outranks everyone. */
  isOfficer: boolean;
  /** Leads at least one committee, active. */
  isLead: boolean;
  /** The membership type's position on the club's own ladder: 0 is the top. */
  typeOrder: number;
}

/** 0 for an officer, 1 for a committee lead, 2 for everyone else. */
function roleTier(member: RoleRankedMember): number {
  return member.isOfficer ? 0 : member.isLead ? 1 : 2;
}

/**
 * Sorts by role: officers, then committee leads, then the rest; inside a tier by the membership
 * type's place on the club's ladder (so a type added tomorrow sorts into place on its own), then
 * by the folded name, then by the id — a total order, like the points ranking. `asc` puts the
 * highest roles first.
 */
export function rankByRole<T extends RoleRankedMember>(
  members: readonly T[],
  order: 'asc' | 'desc',
): T[] {
  const direction = order === 'asc' ? 1 : -1;
  return [...members].sort(
    (a, b) =>
      direction * (roleTier(a) - roleTier(b) || a.typeOrder - b.typeOrder) ||
      compare(a.searchName, b.searchName) ||
      compare(a.id, b.id),
  );
}
