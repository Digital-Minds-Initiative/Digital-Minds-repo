import { clubsToAddTo, committeesToAddTo } from '@/client/features/members';
import { manageableClubs, roleAccess } from '@/client/features/permissions';
import { canWritePoints, seesWholeClub } from '@/client/features/points';
import { visibleSections, type DashboardSection } from '@/client/lib/dashboard-sections';
import type { IconName } from '@/client/lib/dm-engine';
import type { Me } from '@/shared/contracts/auth';

/*
 * What search offers besides people, clubs and committees: the pages, and the actions inside them.
 * Pages follow the sidebar's rule (`visibleSections`). An action is offered only when its button
 * is drawn on that page for this person: `canSee` is the page's own condition (for someone with
 * a different role in each club, once they pick the club or committee it applies to), and
 * __tests__/actions-match-pages.test.tsx renders the real pages to keep the two the same.
 */

/** A page search can open: the sidebar's, plus the one that is reached by scanning a code. */
type SearchPageKey = DashboardSection['key'] | 'claim';

export interface SearchPage {
  key: SearchPageKey;
  icon: IconName;
  href: string;
}

export function searchPages(me: Me): SearchPage[] {
  return [
    ...visibleSections(me).flatMap(({ key, icon, href }) => (href ? [{ key, icon, href }] : [])),
    // Open to everyone, like the profile. The sidebar leaves it out: people arrive by a QR code.
    { key: 'claim', icon: 'plus', href: '/dashboard/claim' },
  ];
}

interface ActionRule {
  key: string;
  section: DashboardSection['key'];
  canSee: (me: Me) => boolean;
}

const addsMembers = (me: Me) => clubsToAddTo(me).length > 0 || committeesToAddTo(me).length > 0;

/** The studio and its claim codes are drawn once there is a club the person manages or leads in. */
const opensStudio = (me: Me) =>
  me.access.clubs.some(
    (club) =>
      club.canManage ||
      me.user.isFullAdmin ||
      me.memberships.some(
        (membership) =>
          membership.club.id === club.id &&
          membership.committees.some((committee) => committee.role === 'LEAD'),
      ),
  );

const ACTIONS = [
  { key: 'addMember', section: 'members', canSee: addsMembers },
  { key: 'importMembers', section: 'members', canSee: addsMembers },
  // Whoever can list members can export them (ADR 0025).
  { key: 'exportMembers', section: 'members', canSee: () => true },
  {
    key: 'bulkPoints',
    section: 'points',
    canSee: (me) => me.access.committees.some(({ id, clubId }) => canWritePoints(me, clubId, id)),
  },
  {
    key: 'clubPoints',
    section: 'points',
    canSee: (me) => me.access.committees.some(({ clubId }) => seesWholeClub(me, clubId)),
  },
  { key: 'newSticker', section: 'stickers', canSee: opensStudio },
  { key: 'claimCodes', section: 'stickers', canSee: opensStudio },
  {
    key: 'newQuest',
    section: 'quests',
    canSee: (me) => me.access.clubs.some((club) => club.canManage || me.user.isFullAdmin),
  },
  { key: 'addClub', section: 'clubs', canSee: (me) => me.user.isFullAdmin },
  { key: 'membershipTypes', section: 'clubs', canSee: (me) => me.access.clubs.length > 0 },
  {
    key: 'appointOfficer',
    section: 'permissions',
    canSee: (me) => manageableClubs(me).length > 0 && roleAccess(me).canSetOfficers,
  },
  {
    // The button is on each committee's card, so a club without committees has none.
    key: 'appointLead',
    section: 'permissions',
    canSee: (me) =>
      roleAccess(me).canSetLeads &&
      manageableClubs(me).some((club) =>
        me.access.committees.some((committee) => committee.clubId === club.id),
      ),
  },
  {
    key: 'rolesHistory',
    section: 'permissions',
    canSee: (me) => manageableClubs(me).length > 0,
  },
] as const satisfies readonly ActionRule[];

export type SearchActionKey = (typeof ACTIONS)[number]['key'];

/** An action, on the page `key`. */
export interface SearchAction extends SearchPage {
  action: SearchActionKey;
}

/** The actions this person has a button for, each opening the page the button is on. */
export function searchActions(me: Me): SearchAction[] {
  const pages = visibleSections(me);
  return ACTIONS.flatMap(({ key: action, section, canSee }) => {
    const page = pages.find((candidate) => candidate.key === section);
    if (!page?.href || !canSee(me)) return [];
    return [{ action, key: page.key, icon: page.icon, href: page.href }];
  });
}
