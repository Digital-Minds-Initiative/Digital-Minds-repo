'use client';

import { useTranslations } from 'next-intl';
import { useId, type ReactElement } from 'react';

import { useMe } from '@/client/features/auth';
import {
  DASHBOARD_SECTIONS,
  groupSections,
  visibleSections,
  type DashboardSection,
} from '@/client/lib/dashboard-sections';
import { usePendingPage } from '@/client/lib/pending-page';
import { cn } from '@/client/lib/utils';
import { Badge } from '@/components/ui/badge';
import { PixelIcon } from '@/components/ui/pixel-icon';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Link } from '@/i18n/navigation';

interface DashboardNavProps {
  /** A section was opened in this tab; its page may still be on its way. */
  onNavigate?: (href: string) => void;
  /** Icons only (the desktop rail): the names stay available to screen readers and as tooltips. */
  collapsed?: boolean;
}

/**
 * The dashboard's sections under their group headings. The rail has no room for headings, so a
 * thin line stands between its groups and the list keeps the group's name for screen readers.
 */
export function DashboardNav({ onNavigate, collapsed = false }: DashboardNavProps) {
  const id = useId();
  const t = useTranslations('shell.nav');
  const tStates = useTranslations('common.states');
  // The page being opened is the marked one from the click on, not from its arrival.
  const { pathname, opening, markPending } = usePendingPage();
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

  const renderSection = (item: DashboardSection) => {
    const label = t(item.key);
    const className = cn(
      'relative flex h-11 items-center rounded-lg text-base font-medium whitespace-nowrap outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-safe:transition-colors',
      collapsed ? 'justify-center' : 'gap-3 px-3',
    );
    const text = <span className={cn(collapsed && 'sr-only')}>{label}</span>;

    if (!item.href) {
      return (
        <li key={item.key}>
          {withTooltip(
            `${label} · ${tStates('comingSoon')}`,
            <span aria-disabled className={cn(className, 'cursor-not-allowed text-fg-subtle')}>
              <PixelIcon name={item.icon} className="size-6" />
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
    const { href } = item;
    const active = item.exact ? pathname === href : pathname.startsWith(href);
    return (
      <li key={item.key}>
        {withTooltip(
          label,
          <Link
            href={href}
            // The pages hold no data of their own, so the whole page can wait in the browser. Only once
            // /me says which ones this person can open.
            prefetch={me.data !== undefined && !opening}
            onNavigate={() => {
              markPending(href);
              onNavigate?.(href);
            }}
            aria-current={active ? 'page' : undefined}
            className={cn(
              className,
              active
                ? 'bg-primary-subtle font-semibold text-primary-subtle-fg'
                : 'text-fg/85 hover:bg-surface-3 hover:text-fg',
            )}
          >
            {active ? (
              <span
                aria-hidden
                data-slot="active-marker"
                className="absolute inset-y-0 start-0 my-auto h-6 w-1 rounded-full bg-primary"
              />
            ) : null}
            <PixelIcon name={item.icon} className="size-6" />
            {text}
          </Link>,
        )}
      </li>
    );
  };

  return (
    <nav aria-label={t('label')}>
      {groupSections(sections).map(({ group, sections: items }) => {
        const headingId = `${id}-${group ?? 'personal'}`;
        return (
          <div key={headingId}>
            {group && collapsed ? (
              <div
                aria-hidden
                data-slot="nav-separator"
                className="mx-auto my-2 h-px w-8 bg-border-strong/50"
              />
            ) : null}
            {group && !collapsed ? (
              // A fixed size: the sidebar keeps its own proportions whatever the type scale does.
              <p
                id={headingId}
                className="px-3 pt-3 pb-1 text-[13px] leading-5 font-medium text-fg-muted"
              >
                {t(`groups.${group}`)}
              </p>
            ) : null}
            <ul
              aria-labelledby={group && !collapsed ? headingId : undefined}
              aria-label={group && collapsed ? t(`groups.${group}`) : undefined}
              className="grid gap-0.5"
            >
              {items.map(renderSection)}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
