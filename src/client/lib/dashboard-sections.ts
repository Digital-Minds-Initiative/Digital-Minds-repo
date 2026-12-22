import type { IconName } from '@/client/lib/dm-engine';
import type { Me } from '@/shared/contracts/auth';

/*
 * The dashboard's sections and who can open each one: the single source for the sidebar and the
 * home page's shortcuts. It lives here, outside the shell and the features, because both read it
 * and the sidebar already imports the auth feature.
 */

export interface DashboardSection {
  key:
    | 'dashboard'
    | 'profile'
    | 'members'
    | 'points'
    | 'stickers'
    | 'quests'
    | 'insights'
    | 'clubs'
    | 'permissions';
  icon: IconName;
  /** Omitted for sections that are not built yet. */
  href?: string;
  exact?: boolean;
}

/** Every section, in the order it is listed. */
export const DASHBOARD_SECTIONS: readonly DashboardSection[] = [
  { key: 'dashboard', icon: 'grid', href: '/dashboard', exact: true },
  { key: 'profile', icon: 'card', href: '/dashboard/profile' },
  { key: 'members', icon: 'people', href: '/dashboard/members' },
  { key: 'points', icon: 'trophy', href: '/dashboard/points' },
  { key: 'stickers', icon: 'plus', href: '/dashboard/stickers' },
  { key: 'quests', icon: 'flag', href: '/dashboard/quests' },
  { key: 'insights', icon: 'search', href: '/dashboard/insights' },
  { key: 'clubs', icon: 'building', href: '/dashboard/clubs' },
  { key: 'permissions', icon: 'shield', href: '/dashboard/permissions' },
];

/**
 * The sections this person can use. A page they cannot use only says so, so it is not offered:
 * the permissions page is for those who manage a club (officers, full admins), and someone with
 * no dashboard access at all gets only the home page, which explains why. The server refuses the
 * rest regardless — this only spares a dead end.
 */
export function visibleSections(me: Me): readonly DashboardSection[] {
  const { access } = me;
  // Everyone has a profile (their own card and QR page), so it stays even without dashboard access.
  if (!access.canAccessDashboard) return DASHBOARD_SECTIONS.filter(isPersonal);
  const managesAClub = access.clubs.some((club) => club.canManage);
  // The sticker studio is for leaders: whoever manages a club or leads one of its committees.
  const designsStickers =
    managesAClub ||
    me.user.isFullAdmin ||
    me.memberships.some((membership) =>
      membership.committees.some((committee) => committee.role === 'LEAD'),
    );
  return DASHBOARD_SECTIONS.filter((section) => {
    if (section.key === 'permissions' || section.key === 'quests' || section.key === 'insights') {
      return managesAClub;
    }
    if (section.key === 'stickers') return designsStickers;
    return true;
  });
}

type PersonalKey = 'dashboard' | 'profile';
type ManagementSection = DashboardSection & {
  key: Exclude<DashboardSection['key'], PersonalKey>;
  href: string;
};

/** The home page and the profile: everyone's own, not a management screen. */
function isPersonal(section: DashboardSection): boolean {
  return section.key === 'dashboard' || section.key === 'profile';
}

/** The management screens this person can open: what the home page offers as shortcuts. */
export function managementSections(me: Me): readonly ManagementSection[] {
  return visibleSections(me).filter(
    (section): section is ManagementSection => !isPersonal(section) && section.href !== undefined,
  );
}
