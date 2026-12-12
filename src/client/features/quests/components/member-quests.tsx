'use client';

import { CheckCircle2, Flag } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';

import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import walletPassAr from '@/i18n/messages/ar/walletPass.json';
import type { MyQuest } from '@/shared/contracts/quests';

import { useMyQuests } from '../hooks/use-quests';

const builtIn = walletPassAr.sticker as Record<string, string>;

function Quest({ quest }: { quest: MyQuest }) {
  const t = useTranslations('quests.mine');
  const format = useFormatter();
  const percent = Math.round((quest.progress / quest.target) * 100);
  const date = (value: string) =>
    format.dateTime(new Date(`${value}T00:00:00Z`), {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });

  return (
    <li className="grid gap-2 rounded-lg border border-border bg-surface-1 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-2 text-sm font-semibold">
          {quest.status === 'COMPLETED' ? (
            <CheckCircle2 aria-hidden className="size-4 shrink-0 text-success" />
          ) : (
            <Flag aria-hidden className="size-4 shrink-0 text-fg-muted" />
          )}
          <span className="break-words">{quest.title}</span>
        </p>
        <Badge variant={quest.status === 'COMPLETED' ? 'success' : 'neutral'}>
          {t(`status.${quest.status}`)}
        </Badge>
      </div>
      <div
        role="progressbar"
        aria-label={quest.title}
        aria-valuemin={0}
        aria-valuemax={quest.target}
        aria-valuenow={quest.progress}
        className="h-2 overflow-hidden rounded-full bg-surface-3"
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
      </div>
      <p className="flex flex-wrap items-center justify-between gap-x-3 text-xs text-fg-muted">
        <span>
          {t('progress', {
            current: format.number(quest.progress),
            target: format.number(quest.target),
          })}{' '}
          {t(`metric.${quest.metric}`)}
        </span>
        <span>{t('window', { from: date(quest.startsOn), to: date(quest.endsOn) })}</span>
      </p>
      <p className="text-xs text-fg-muted">
        {quest.club.name}
        {quest.rewardKey !== null
          ? ` · ${t('reward', { sticker: builtIn[quest.rewardKey] ?? '' })}`
          : ''}
      </p>
    </li>
  );
}

/** «المهام»: the goals of the member's clubs and how far they are (docs/adr/0037-quests.md). */
export function MemberQuests() {
  const t = useTranslations('quests.mine');
  const { data, isPending, isError } = useMyQuests();
  if (isPending) return <Skeleton className="h-24" />;
  if (isError) return <p className="text-sm text-fg-muted">{t('error')}</p>;
  const quests = data.quests.filter((quest) => quest.status !== 'ENDED');
  if (quests.length === 0) return null;
  return (
    <section aria-labelledby="member-quests-title" className="grid gap-3">
      <div>
        <h2 id="member-quests-title" className="text-base font-semibold">
          {t('title')}
        </h2>
        <p className="text-sm text-fg-muted">{t('description')}</p>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {quests.map((quest) => (
          <Quest key={quest.id} quest={quest} />
        ))}
      </ul>
    </section>
  );
}
