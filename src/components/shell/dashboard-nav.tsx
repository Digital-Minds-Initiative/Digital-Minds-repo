'use client';

import { useTranslations } from 'next-intl';
import type { ReactElement } from 'react';

import { useMe } from '@/client/features/auth';
import { cn } from '@/client/lib/utils';
import { Badge } from '@/components/ui/badge';
import { PixelIcon, type PixelIconName } from '@/components/ui/pixel-icon';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Link, usePathname } from '@/i18n/navigation';
import type { Me } from '@/shared/contracts/auth';

interface NavItem {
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
  icon: PixelIconName;
  /** Omitted for sections that are not built yet. */
  href?: string;
  exact?: boolean;
}

const NAV_ITEMS: readonly NavItem[] = [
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
 * no dashboard access at all gets only the home page, which explains why. Until /me has loaded,
 * every section is listed. The server refuses the rest regardless — this only spares a dead end.
 */
function visibleItems(me: Me | undefined): readonly NavItem[] {
  if (!me) return NAV_ITEMS;
  const { access } = me;
  // Everyone has a profile (their own card and QR page), so it stays even without dashboard access.
  if (!access.canAccessDashboard) {
    return NAV_ITEMS.filter((item) => item.key === 'dashboard' || item.key === 'profile');
  }
  const managesAClub = access.clubs.some((club) => club.canManage);
  // The sticker studio is for leaders: whoever manages a club or leads one of its committees.
  const designsStickers =
    managesAClub ||
    me.user.isFullAdmin ||
    me.memberships.some((membership) =>
      membership.committees.some((committee) => committee.role === 'LEAD'),
    );
  return NAV_ITEMS.filter((item) => {
    if (item.key === 'permissions' || item.key === 'quests' || item.key === 'insights') {
      return managesAClub;
    }
    if (item.key === 'stickers') return designsStickers;
    return true;
  });
}

interface DashboardNavProps {
  onNavigate?: () => void;
  /** Icons only (the desktop rail): the names stay available to screen readers and as tooltips. */
  collapsed?: boolean;
}

export function DashboardNav({ onNavigate, collapsed = false }: DashboardNavProps) {
  const t = useTranslations('shell.nav');
  const tStates = useTranslations('common.states');
  const pathname = usePathname();
  const me = useMe();

  /** In the rail each icon gets a tooltip with the page name, on the side facing the content. */
  const withTooltip = (label: string, element: ReactElement) =>
    collapsed ? (
      <Tooltip>
        <TooltipTrigger asChild>{element}</TooltipTrigger>
        <TooltipContent side="left">{label}</TooltipContent>
      </Tooltip>
    ) : (
      element
    );

  return (
    <nav aria-label={t('label')}>
      <ul className="grid gap-1">
        {visibleItems(me.data).map((item) => {
          const label = t(item.key);
          const className = cn(
            'flex h-10 items-center rounded-lg text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:outline-2 focus-visible:outline-ring',
            collapsed ? 'justify-center' : 'gap-3 px-3',
          );
          const text = <span className={cn(collapsed && 'sr-only')}>{label}</span>;

          if (!item.href) {
            return (
              <li key={item.key}>
                {withTooltip(
                  `${label} · ${tStates('comingSoon')}`,
                  <span
                    aria-disabled
                    className={cn(className, 'cursor-not-allowed text-fg-subtle')}
                  >
                    <PixelIcon name={item.icon} />
                    {text}
                    {collapsed ? (
                      <span className="sr-only">{tStates('comingSoon')}</span>
                    ) : (
                      <Badge variant="neutral" className="ms-auto">
                        {tStates('comingSoon')}
                      </Badge>
                    )}
                  </span>,
                )}
              </li>
            );
          }
          const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
          return (
            <li key={item.key}>
              {withTooltip(
                label,
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    className,
                    active
                      ? 'bg-primary-subtle text-primary-subtle-fg'
                      : 'text-fg-muted hover:bg-surface-3 hover:text-fg',
                  )}
                >
                  <PixelIcon name={item.icon} />
                  {text}
                </Link>,
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
