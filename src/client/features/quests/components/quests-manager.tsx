'use client';

import { Archive, ArchiveRestore, Flag, Plus } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';

import { useMe } from '@/client/features/auth';
import { ApiError } from '@/client/lib/api-client';
import { useUrlChoice } from '@/client/lib/use-url-choice';
import { EmptyState } from '@/components/patterns/empty-state';
import { FormField } from '@/components/patterns/form-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import walletPassAr from '@/i18n/messages/ar/walletPass.json';
import {
  createQuestBodySchema,
  QUEST_METRICS,
  type CreateQuestBody,
} from '@/shared/contracts/quests';
import { addDays, todayInAppTimeZone } from '@/shared/lib/dates';
import { AWARDABLE_STICKER_KEYS } from '@/shared/lib/stickers';

import { useClubQuests, useQuestActions } from '../hooks/use-quests';

const builtIn = walletPassAr.sticker as Record<string, string>;
/** Radix Select cannot hold an empty value, so «no reward» travels as this word. */
const NO_REWARD = 'none';

type FormValues = {
  title: string;
  metric: (typeof QUEST_METRICS)[number];
  target: number;
  startsOn: string;
  endsOn: string;
  rewardKey: string;
};

function NewQuestDialog({ clubId, onClose }: { clubId: string; onClose: () => void }) {
  const t = useTranslations('quests.manage');
  const { create } = useQuestActions(clubId);
  const [error, setError] = useState<string | null>(null);
  const today = todayInAppTimeZone();
  const form = useForm<FormValues>({
    defaultValues: {
      title: '',
      metric: 'POINTS_EARNED',
      target: 50,
      startsOn: today,
      endsOn: addDays(today, 30),
      rewardKey: '',
    },
  });

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    const parsed = createQuestBodySchema.safeParse({
      ...values,
      target: Number(values.target),
      rewardKey: values.rewardKey === '' ? null : values.rewardKey,
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (typeof field === 'string' && field in values) {
          form.setError(field as keyof FormValues, { type: issue.code, message: issue.message });
        }
      }
      return;
    }
    try {
      await create.mutateAsync(parsed.data satisfies CreateQuestBody);
      onClose();
    } catch (caught) {
      const reason = caught instanceof ApiError ? caught.details.reason : undefined;
      setError(
        reason === 'quest_limit_reached' ||
          reason === 'club_archived' ||
          reason === 'reward_sticker_unavailable'
          ? t(`errors.${reason}`)
          : caught instanceof ApiError &&
              caught.details.issues?.some((issue) => issue.code === 'reward_sticker_unavailable')
            ? t('errors.reward_sticker_unavailable')
            : t('errors.generic'),
      );
    }
  });

  return (
    <Dialog open onOpenChange={(open) => !open && !form.formState.isSubmitting && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('creating')}</DialogTitle>
          <DialogDescription>{t('creatingHint')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void submit(event)} className="grid gap-4" noValidate>
          <FormField
            control={form.control}
            name="title"
            label={t('fields.title')}
            required
            render={({ field, controlProps }) => (
              <Input {...field} {...controlProps} maxLength={80} autoComplete="off" autoFocus />
            )}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="metric"
              label={t('fields.metric')}
              render={({ field, controlProps }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger {...controlProps} onBlur={field.onBlur} ref={field.ref}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {QUEST_METRICS.map((metric) => (
                      <SelectItem key={metric} value={metric}>
                        {t(`metricOptions.${metric}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <FormField
              control={form.control}
              name="target"
              label={t('fields.target')}
              required
              render={({ field, controlProps }) => (
                <Input
                  {...field}
                  {...controlProps}
                  type="number"
                  min={1}
                  inputMode="numeric"
                  dir="ltr"
                />
              )}
            />
            <FormField
              control={form.control}
              name="startsOn"
              label={t('fields.startsOn')}
              required
              render={({ field, controlProps }) => (
                <DatePicker
                  {...controlProps}
                  value={field.value}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  ref={field.ref}
                />
              )}
            />
            <FormField
              control={form.control}
              name="endsOn"
              label={t('fields.endsOn')}
              required
              render={({ field, controlProps }) => (
                <DatePicker
                  {...controlProps}
                  value={field.value}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  ref={field.ref}
                />
              )}
            />
          </div>
          <FormField
            control={form.control}
            name="rewardKey"
            label={t('fields.reward')}
            render={({ field, controlProps }) => (
              <Select
                value={field.value === '' ? NO_REWARD : field.value}
                onValueChange={(value) => field.onChange(value === NO_REWARD ? '' : value)}
              >
                <SelectTrigger {...controlProps} onBlur={field.onBlur} ref={field.ref}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_REWARD}>{t('noReward')}</SelectItem>
                  {AWARDABLE_STICKER_KEYS.map((key) => (
                    <SelectItem key={key} value={key}>
                      {builtIn[key] ?? key}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {error !== null ? (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              {t('cancel')}
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? t('submitting') : t('submit')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Where an officer sets a club's quests and archives the ones that are over (ADR 0038). */
export function QuestsManager() {
  const t = useTranslations('quests.manage');
  const tMine = useTranslations('quests.mine');
  const format = useFormatter();
  const me = useMe();
  const [chosenClub, setChosenClub] = useUrlChoice('clubId');
  const [creating, setCreating] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const clubs = useMemo(
    () =>
      me.data
        ? me.data.access.clubs.filter((club) => club.canManage || me.data.user.isFullAdmin)
        : [],
    [me.data],
  );
  const clubId = (clubs.find((club) => club.id === chosenClub) ?? clubs[0])?.id ?? null;
  const list = useClubQuests(clubId, showArchived);
  const { archive } = useQuestActions(clubId ?? '');

  if (me.isPending) return <Skeleton className="h-48" />;
  if (clubs.length === 0 || clubId === null) {
    return <EmptyState icon={Flag} title={t('noClub.title')} description={t('noClub.body')} />;
  }
  const quests = list.data?.quests ?? [];
  const date = (value: string) =>
    format.dateTime(new Date(`${value}T00:00:00Z`), {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        {clubs.length > 1 ? (
          <label className="grid gap-1 text-sm font-semibold">
            {t('club')}
            <Select value={clubId} onValueChange={setChosenClub}>
              <SelectTrigger className="min-w-48">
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
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(event) => setShowArchived(event.target.checked)}
              className="size-4"
            />
            {t('showArchived')}
          </label>
          <Button onClick={() => setCreating(true)}>
            <Plus aria-hidden />
            {t('new')}
          </Button>
        </div>
      </div>

      {list.isPending ? (
        <Skeleton className="h-40" />
      ) : quests.length === 0 ? (
        <EmptyState icon={Flag} title={t('empty.title')} description={t('empty.body')} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {quests.map((quest) => (
            <li
              key={quest.id}
              className="grid content-start gap-2 rounded-card border border-border bg-surface-1 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="min-w-0 text-sm font-semibold break-words">{quest.title}</h3>
                {quest.archived ? <Badge variant="neutral">{t('archived')}</Badge> : null}
              </div>
              <p className="text-xs text-fg-muted">
                {format.number(quest.target)} {tMine(`metric.${quest.metric}`)} ·{' '}
                {tMine('window', { from: date(quest.startsOn), to: date(quest.endsOn) })}
              </p>
              {quest.rewardKey !== null ? (
                <p className="text-xs text-fg-muted">
                  {tMine('reward', { sticker: builtIn[quest.rewardKey] ?? '' })}
                </p>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-fg-muted">
                  {t('completed', { count: format.number(quest.completedCount) })}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={archive.isPending}
                  onClick={() => archive.mutate({ questId: quest.id, archived: !quest.archived })}
                >
                  {quest.archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
                  {quest.archived ? t('restore') : t('archive')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {creating ? <NewQuestDialog clubId={clubId} onClose={() => setCreating(false)} /> : null}
    </div>
  );
}
