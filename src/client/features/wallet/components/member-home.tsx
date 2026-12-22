'use client';

import { Flame, Target, TrendingUp } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';

import { Skeleton } from '@/components/ui/skeleton';
import type { HomeClub } from '@/shared/contracts/wallet';

import { useMyHome } from '../hooks/use-my-home';

function Bar({ value, max, label }: { value: number; max: number; label: string }) {
  const percent = Math.max(0, Math.min(100, Math.round((value / max) * 100)));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(value, max)}
      className="h-2 overflow-hidden rounded-full bg-surface-3"
    >
      <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
    </div>
  );
}

function ClubProgress({ club }: { club: HomeClub }) {
  const t = useTranslations('wallet.home');
  const format = useFormatter();
  const { level, goal } = club;
  const streakNote =
    club.streakWeeks === 0
      ? t('streak.none')
      : club.activeThisWeek
        ? t('streak.active')
        : t('streak.pending');

  return (
    <article
      aria-label={club.club.name}
      className="grid gap-4 rounded-card border border-border bg-surface-1 p-4 sm:p-5"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold">{club.club.name}</h3>
        <span className="font-mono text-sm text-fg-muted" dir="ltr">
          {t('points', { points: club.points })}
        </span>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <section className="grid content-start gap-2 rounded-lg bg-surface-2 p-3">
          <p className="flex items-center gap-2 text-sm font-medium text-fg-muted">
            <TrendingUp aria-hidden className="size-4" />
            {t('level', { number: format.number(level.number) })}
          </p>
          <Bar
            value={level.into}
            max={level.size}
            label={t('level', { number: format.number(level.number) })}
          />
          <p className="text-xs text-fg-muted">
            {t('levelHint', { points: level.size - level.into })}
          </p>
        </section>

        <section className="grid content-start gap-2 rounded-lg bg-surface-2 p-3">
          <p className="flex items-center gap-2 text-sm font-medium text-fg-muted">
            <Flame aria-hidden className="size-4" />
            {t('streak.title')}
          </p>
          <p className="text-lg font-bold">{t('streak.weeks', { count: club.streakWeeks })}</p>
          <p className="text-xs text-fg-muted">{streakNote}</p>
        </section>

        <section className="grid content-start gap-2 rounded-lg bg-surface-2 p-3">
          <p className="flex items-center gap-2 text-sm font-medium text-fg-muted">
            <Target aria-hidden className="size-4" />
            {t('goal.title')}
          </p>
          {goal === null ? (
            <p className="text-sm">{t('goal.done')}</p>
          ) : (
            <>
              <p className="text-sm font-semibold">{t(`goal.${goal.kind}`)}</p>
              <Bar value={goal.current} max={goal.target} label={t(`goal.${goal.kind}`)} />
              <p className="text-xs text-fg-muted">
                {t('goal.progress', { current: goal.current, target: goal.target })}
              </p>
            </>
          )}
        </section>
      </div>

      <section className="grid gap-1">
        <h4 className="text-sm font-medium text-fg-muted">{t('recent.title')}</h4>
        {club.recent.length === 0 ? (
          <p className="text-sm text-fg-muted">{t('recent.empty')}</p>
        ) : (
          <ul className="m-0 grid list-none divide-y divide-border p-0">
            {club.recent.map((entry, index) => (
              <li key={`${entry.workDate}-${index}`} className="flex items-center gap-3 py-2">
                <span
                  className={`font-mono text-sm font-bold ${entry.amount >= 0 ? 'text-success' : 'text-danger'}`}
                  dir="ltr"
                >
                  {entry.amount > 0 ? '+' : ''}
                  {format.number(entry.amount)}
                </span>
                <span className="line-clamp-2 min-w-0 flex-1 text-sm break-words">
                  {entry.reason}
                </span>
                <time dateTime={entry.workDate} className="shrink-0 text-xs text-fg-muted">
                  {format.dateTime(new Date(`${entry.workDate}T00:00:00Z`), {
                    day: 'numeric',
                    month: 'short',
                    timeZone: 'UTC',
                  })}
                </time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </article>
  );
}

/**
 * «تقدّمك»: the member's own level, streak, next goal and latest points for each club they belong
 * to (docs/adr/0036-phone-access-and-member-home.md). It reads `/me/home`, which is the caller's own data only.
 */
export function MemberHome() {
  const t = useTranslations('wallet.home');
  const { data, isPending, isError } = useMyHome();

  if (isPending) {
    return (
      <section aria-busy aria-label={t('loading')} className="grid gap-3">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-56" />
      </section>
    );
  }
  if (isError) return <p className="text-sm text-fg-muted">{t('error')}</p>;
  if (data.clubs.length === 0) return null;

  return (
    <section aria-labelledby="member-home-title" className="grid gap-3">
      <h2 id="member-home-title" className="text-base font-semibold">
        {t('title')}
      </h2>
      <div className="grid gap-3">
        {data.clubs.map((club) => (
          <ClubProgress key={club.membershipId} club={club} />
        ))}
      </div>
    </section>
  );
}
