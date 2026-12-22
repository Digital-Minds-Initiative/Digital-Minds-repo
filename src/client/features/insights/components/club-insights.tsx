'use client';

import { ChartColumn } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { useMe } from '@/client/features/auth';
import { useUrlChoice } from '@/client/lib/use-url-choice';
import { EmptyState } from '@/components/patterns/empty-state';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';

import { useClubInsights } from '../hooks/use-insights';

function Stat({ value, label }: { value: number; label: string }) {
  const format = useFormatter();
  return (
    <div className="grid content-start gap-1 rounded-card border border-border bg-surface-1 p-3 sm:p-4">
      <span className="text-xl font-semibold sm:text-2xl">{format.number(value)}</span>
      <span className="text-xs text-fg-muted sm:text-sm">{label}</span>
    </div>
  );
}

/**
 * A row of bars, one per week. The date labels take a row of their own under the bars, and the top
 * padding is the room for the tallest bar's figure: nothing in a column ever shrinks to fit, so
 * every bar stands on one line. Each bar is named for screen readers.
 */
function WeekBars({
  weeks,
}: {
  weeks: Array<{ startsOn: string; points: number; activeMembers: number }>;
}) {
  const t = useTranslations('insights.weeks');
  const format = useFormatter();
  const max = Math.max(1, ...weeks.map((week) => week.points));
  const date = (value: string) =>
    format.dateTime(new Date(`${value}T00:00:00Z`), {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T00:00:00Z`), { day: 'numeric', timeZone: 'UTC' });
  if (weeks.every((week) => week.points === 0)) {
    return <p className="text-sm text-fg-muted">{t('empty')}</p>;
  }
  return (
    <ol className="grid h-44 auto-cols-fr grid-flow-col gap-2" dir="ltr">
      {weeks.map((week) => (
        <li
          key={week.startsOn}
          className="flex h-full min-w-0 flex-col items-center gap-1"
          aria-label={t('week', {
            date: date(week.startsOn),
            points: week.points,
            people: week.activeMembers,
          })}
        >
          <span
            aria-hidden
            className="flex min-h-0 w-full flex-1 flex-col items-center justify-end pt-6"
          >
            <span className="shrink-0 pb-1 text-xs leading-5 text-fg-muted">
              {week.points > 0 ? format.number(week.points) : ''}
            </span>
            <span
              data-slot="week-bar"
              className="w-full shrink-0 rounded-t-md bg-primary"
              style={{ height: `${Math.max(week.points > 0 ? 4 : 0, (week.points / max) * 100)}%` }}
            />
          </span>
          <span
            data-slot="week-label"
            className="shrink-0 text-[12px] leading-4 whitespace-nowrap text-fg-muted"
            aria-hidden
          >
            <span className="sm:hidden">{day(week.startsOn)}</span>
            <span className="hidden sm:inline">{date(week.startsOn)}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** «نظرة على النادي» (docs/adr/0039-club-insights.md): the club's weeks, committees and quiet members. */
export function ClubInsights() {
  const t = useTranslations('insights');
  const format = useFormatter();
  const me = useMe();
  const [chosenClub, setChosenClub] = useUrlChoice('clubId');
  const clubs = useMemo(
    () =>
      me.data
        ? me.data.access.clubs.filter((club) => club.canManage || me.data.user.isFullAdmin)
        : [],
    [me.data],
  );
  const clubId = (clubs.find((club) => club.id === chosenClub) ?? clubs[0])?.id ?? null;
  const insights = useClubInsights(clubId);

  if (me.isPending) return <Skeleton className="h-64" />;
  if (clubs.length === 0 || clubId === null) {
    return (
      <EmptyState icon={ChartColumn} title={t('noClub.title')} description={t('noClub.body')} />
    );
  }

  return (
    <div className="grid gap-6">
      {clubs.length > 1 ? (
        <label className="grid max-w-xs gap-1 text-sm font-semibold">
          {t('club')}
          <Select value={clubId} onValueChange={setChosenClub}>
            <SelectTrigger className="font-normal">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {clubs.map((club) => (
                <SelectItem key={club.id} value={club.id}>
                  {club.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
      ) : (
        <p className="m-0 text-sm font-semibold text-fg-muted">{clubs[0]?.name}</p>
      )}

      {insights.isPending ? (
        <Skeleton aria-busy className="h-64" />
      ) : insights.isError ? (
        <p role="alert" className="text-sm text-danger">
          {t('error')}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <Stat value={insights.data.members.total} label={t('stats.members')} />
            <Stat value={insights.data.members.joinedLast30Days} label={t('stats.joined')} />
            <Stat value={insights.data.members.quiet} label={t('stats.quiet')} />
          </div>

          <section className="grid gap-3 rounded-card border border-border bg-surface-1 p-4 sm:p-5">
            <div>
              <h2 className="text-base font-semibold">{t('weeks.title')}</h2>
              <p className="text-sm text-fg-muted">{t('weeks.hint')}</p>
            </div>
            <WeekBars weeks={insights.data.weeks} />
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="grid content-start gap-3 rounded-card border border-border bg-surface-1 p-4 sm:p-5">
              <h2 className="text-base font-semibold">{t('committees.title')}</h2>
              {insights.data.committees.length === 0 ? (
                <p className="text-sm text-fg-muted">{t('committees.empty')}</p>
              ) : (
                <ul className="grid gap-3">
                  {insights.data.committees.map((committee) => {
                    const max = Math.max(1, ...insights.data.committees.map((c) => c.points));
                    return (
                      <li key={committee.id} className="grid gap-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                          <span className="font-medium">{committee.name}</span>
                          <span className="text-fg-muted">
                            {t('committees.points', { points: format.number(committee.points) })}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label={committee.name}
                          aria-valuemin={0}
                          aria-valuemax={max}
                          aria-valuenow={committee.points}
                          className="h-2 overflow-hidden rounded-full bg-surface-3"
                        >
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${(committee.points / max) * 100}%` }}
                          />
                        </div>
                        <span className="text-xs text-fg-muted">
                          {t('committees.people', {
                            active: committee.activeMembers,
                            total: committee.members,
                          })}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="grid content-start gap-3 rounded-card border border-border bg-surface-1 p-4 sm:p-5">
              <div>
                <h2 className="text-base font-semibold">{t('quiet.title')}</h2>
                <p className="text-sm text-fg-muted">{t('quiet.hint')}</p>
              </div>
              {insights.data.quietMembers.length === 0 ? (
                <p className="text-sm text-fg-muted">{t('quiet.none')}</p>
              ) : (
                <ul className="grid gap-1">
                  {insights.data.quietMembers.map((member) => (
                    <li
                      key={member.memberId}
                      className="flex flex-wrap items-baseline justify-between gap-2 rounded-md bg-surface-2 px-3 py-2 text-sm"
                    >
                      <span className="min-w-0 font-medium break-words">
                        {member.fullName ?? t('deletedMember')}
                      </span>
                      <span className="text-xs text-fg-muted">
                        {member.lastActiveOn === null
                          ? t('quiet.never')
                          : t('quiet.last', {
                              date: format.dateTime(new Date(`${member.lastActiveOn}T00:00:00Z`), {
                                day: 'numeric',
                                month: 'short',
                                timeZone: 'UTC',
                              }),
                            })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
