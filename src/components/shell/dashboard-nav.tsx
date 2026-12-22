'use client';

import { useTranslations } from 'next-intl';
import type { ReactElement } from 'react';

import { useMe } from '@/client/features/auth';
import { DASHBOARD_SECTIONS, visibleSections } from '@/client/lib/dashboard-sections';
import { cn } from '@/client/lib/utils';
import { Badge } from '@/components/ui/badge';
import { PixelIcon } from '@/components/ui/pixel-icon';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Link, usePathname } from '@/i18n/navigation';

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
  // Until /me has loaded, every section is listed.
  const sections = me.data ? visibleSections(me.data) : DASHBOARD_SECTIONS;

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
        {sections.map((item) => {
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
