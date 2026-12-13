'use client';

import { Award, Bell, Flag, Minus, Plus, Undo2, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';

import { useMe } from '@/client/features/auth';
import { cn } from '@/client/lib/utils';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from '@/components/ui/toaster';
import walletPassAr from '@/i18n/messages/ar/walletPass.json';
import type { Notification } from '@/shared/contracts/notifications';

import { useMarkNotificationsRead, useNotifications } from '../hooks/use-notifications';

const builtInStickers = walletPassAr.sticker as Record<string, string>;

function stickerName(params: Notification['params']): string {
  if (typeof params.name === 'string') return params.name;
  const key = String(params.sticker ?? '');
  return builtInStickers[key] ?? key;
}

/** What a notification says, with only the values the sentence needs. */
function useNotificationText(): (notification: Notification) => string {
  const t = useTranslations('notifications.kind');
  return (notification) => {
    const { kind, params } = notification;
    const club = String(params.club ?? '');
    switch (kind) {
      case 'POINTS_ADDED':
      case 'POINTS_DEDUCTED':
      case 'POINTS_CANCELLED':
        return t(kind, {
          amount: Number(params.amount ?? 0),
          club,
          reason: String(params.reason ?? ''),
        });
      case 'STICKER_AWARDED':
        return params.reason === undefined
          ? t('STICKER_AWARDED', { sticker: stickerName(params), club })
          : t('STICKER_AWARDED_REASON', {
              sticker: stickerName(params),
              club,
              reason: String(params.reason),
            });
      case 'QUEST_COMPLETED':
        return t('QUEST_COMPLETED', { quest: String(params.quest ?? ''), club });
      default:
        return t('UNKNOWN', { club });
    }
  };
}

/** The mark in front of a notification: what kind of thing happened, at a glance. */
function kindIcon(kind: Notification['kind']): { icon: LucideIcon; tone: string } {
  switch (kind) {
    case 'POINTS_ADDED':
      return { icon: Plus, tone: 'bg-success-subtle text-success-subtle-fg' };
    case 'POINTS_DEDUCTED':
      return { icon: Minus, tone: 'bg-danger-subtle text-danger-subtle-fg' };
    case 'POINTS_CANCELLED':
      return { icon: Undo2, tone: 'bg-surface-3 text-fg-muted' };
    case 'STICKER_AWARDED':
      return { icon: Award, tone: 'bg-warning-subtle text-warning-subtle-fg' };
    case 'QUEST_COMPLETED':
      return { icon: Flag, tone: 'bg-primary-subtle text-primary-subtle-fg' };
    default:
      return { icon: Bell, tone: 'bg-surface-3 text-fg-muted' };
  }
}

const dateFormat = new Intl.DateTimeFormat('ar-SA-u-nu-latn', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

function KindMark({ kind }: { kind: Notification['kind'] }) {
  const { icon: Icon, tone } = kindIcon(kind);
  return (
    <span
      aria-hidden
      className={cn('mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg', tone)}
    >
      <Icon className="size-4" />
    </span>
  );
}

/** The bell in the dashboard header: unread count and the latest notes, read when opened. */
function SignedInBell() {
  const t = useTranslations('notifications');
  const { data, isPending, isError } = useNotifications();
  const markRead = useMarkNotificationsRead();
  const unread = data?.unreadCount ?? 0;
  const textOf = useNotificationText();

  // A notification that arrives while the app is open is announced once, as a toast, so a member
  // who has just been given points sees it at once. What was already there on the first load is not.
  const knownIds = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!data) return;
    if (knownIds.current === null) {
      knownIds.current = new Set(data.items.map((item) => item.id));
      return;
    }
    const known = knownIds.current;
    const fresh = data.items.filter((item) => !known.has(item.id) && item.readAt === null);
    for (const item of data.items) known.add(item.id);
    // Oldest first, so the newest ends on top; a long backlog is one line, not a wall of toasts.
    const shown = fresh.slice(0, 3).reverse();
    for (const item of shown) toast(textOf(item));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `textOf` is rebuilt every render
  }, [data]);

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (open && unread > 0) markRead.mutate({});
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={unread > 0 ? t('bell.labelUnread', { count: unread }) : t('bell.label')}
        >
          <Bell aria-hidden />
          {unread > 0 ? (
            <span
              aria-hidden
              className="absolute end-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] leading-4 font-semibold text-danger-fg"
            >
              {unread > 9 ? '9+' : unread}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        collisionPadding={12}
        className="max-h-[min(28rem,var(--radix-dropdown-menu-content-available-height))] w-[min(22rem,calc(100vw-1.5rem))]"
      >
        <DropdownMenuLabel className="text-sm font-semibold">{t('bell.title')}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {isPending ? (
          <p className="px-2 py-3 text-sm text-fg-muted">{t('bell.loading')}</p>
        ) : isError ? (
          <p role="alert" className="px-2 py-3 text-sm text-danger">
            {t('bell.error')}
          </p>
        ) : data.items.length === 0 ? (
          <p className="px-2 py-3 text-sm text-fg-muted">{t('bell.empty')}</p>
        ) : (
          <ul className="grid gap-0.5">
            {data.items.map((notification) => (
              <li
                key={notification.id}
                className={cn(
                  'flex items-start gap-2.5 rounded-md px-2 py-2 text-sm',
                  notification.readAt === null && 'bg-primary-subtle',
                )}
              >
                <KindMark kind={notification.kind} />
                <div className="grid min-w-0 flex-1 gap-0.5">
                  <span className="break-words text-fg">{textOf(notification)}</span>
                  <time dateTime={notification.createdAt} className="text-xs text-fg-muted">
                    {dateFormat.format(new Date(notification.createdAt))}
                  </time>
                </div>
              </li>
            ))}
          </ul>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Shown only once /me has answered: a signed-out visitor has no notifications to ask for. */
export function NotificationBell() {
  const me = useMe();
  if (!me.data) return null;
  return <SignedInBell />;
}
