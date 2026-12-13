'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { useMemo, useState, type KeyboardEvent, type Ref } from 'react';

import { cn } from '@/client/lib/utils';
import { DirectionalIcon } from '@/components/ui/directional-icon';
import { PixelIcon } from '@/components/ui/pixel-icon';
import { addDays, dateOnlyToDate, dateToDateOnly, todayInAppTimeZone } from '@/shared/lib/dates';

/** A month as its first day: `2026-12-01`. */
function monthStart(isoDate: string): string {
  return `${isoDate.slice(0, 7)}-01`;
}

/** Moves a `YYYY-MM-DD` date by whole months, keeping the day when the month has it. */
function addMonths(isoDate: string, months: number): string {
  const date = dateOnlyToDate(isoDate);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, last));
  return dateToDateOnly(date);
}

/** The 42 days (six weeks, Sunday first) that cover the month holding `isoDate`. */
function monthGrid(isoDate: string): string[] {
  const first = monthStart(isoDate);
  const offset = dateOnlyToDate(first).getUTCDay();
  const start = addDays(first, -offset);
  return Array.from({ length: 42 }, (_, index) => addDays(start, index));
}

/** One corner mark of the panel, the crosshair the spec blocks use. */
function CornerTick({ className }: { className: string }) {
  return (
    <span className={cn('pointer-events-none absolute size-[9px]', className)} aria-hidden>
      <span className="absolute start-1 top-0 h-[9px] w-px bg-muted" />
      <span className="absolute start-0 top-1 h-px w-[9px] bg-muted" />
    </span>
  );
}

export interface DatePickerProps {
  /** `YYYY-MM-DD`, or an empty string for no date. */
  value: string;
  onValueChange: (value: string) => void;
  /** The earliest and the latest day that can be chosen, `YYYY-MM-DD`. */
  min?: string;
  max?: string;
  /** Offers «clear» in the panel. Leave it off for a field that always needs a date. */
  clearable?: boolean;
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  name?: string;
  className?: string;
  onBlur?: () => void;
  ref?: Ref<HTMLButtonElement>;
  'aria-invalid'?: boolean | 'true' | 'false';
  'aria-describedby'?: string;
  'aria-required'?: boolean | 'true' | 'false';
}

/**
 * A calendar in the platform's own cells instead of the browser's date panel: square day cells,
 * the chosen day a solid cell, today an outlined one, a mono month header. The value is a plain
 * `YYYY-MM-DD` string — the same form the API takes — so it drops into a form field as is.
 */
export function DatePicker({
  value,
  onValueChange,
  min,
  max,
  clearable = false,
  placeholder,
  disabled,
  id,
  name,
  className,
  onBlur,
  ref,
  ...aria
}: DatePickerProps) {
  const t = useTranslations('ui.datePicker');
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  const today = todayInAppTimeZone();
  const [focused, setFocused] = useState(value || today);

  const clamp = (isoDate: string) => {
    if (min && isoDate < min) return min;
    if (max && isoDate > max) return max;
    return isoDate;
  };
  const grid = useMemo(() => monthGrid(focused), [focused]);
  const weekdays = useMemo(
    () =>
      grid.slice(0, 7).map((isoDate) =>
        format.dateTime(dateOnlyToDate(isoDate), {
          weekday: 'narrow',
          timeZone: 'UTC',
        }),
      ),
    [grid, format],
  );
  const monthName = format.dateTime(dateOnlyToDate(focused), {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const isOff = (isoDate: string) => Boolean((min && isoDate < min) || (max && isoDate > max));

  function choose(isoDate: string) {
    if (isOff(isoDate)) return;
    onValueChange(isoDate);
    setOpen(false);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
    const step: Record<string, number> = {
      ArrowLeft: rtl ? 1 : -1,
      ArrowRight: rtl ? -1 : 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    let next: string | undefined;
    if (event.key in step) next = addDays(focused, step[event.key] ?? 0);
    else if (event.key === 'PageUp') next = addMonths(focused, event.shiftKey ? -12 : -1);
    else if (event.key === 'PageDown') next = addMonths(focused, event.shiftKey ? 12 : 1);
    if (next === undefined) return;
    event.preventDefault();
    const target = clamp(next);
    setFocused(target);
    // The grid is redrawn for the new month; move the focus once it has.
    requestAnimationFrame(() =>
      document.querySelector<HTMLButtonElement>(`[data-day="${target}"]`)?.focus(),
    );
  }

  const shown = value ? format.dateTime(dateOnlyToDate(value), 'date', { timeZone: 'UTC' }) : null;

  return (
    <PopoverPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        if (next) setFocused(clamp(value || today));
        else onBlur?.();
        setOpen(next);
      }}
    >
      <PopoverPrimitive.Trigger asChild>
        <button
          ref={ref}
          id={id}
          name={name}
          type="button"
          disabled={disabled}
          data-slot="date-picker-trigger"
          data-placeholder={shown ? undefined : ''}
          className={cn(
            'flex h-11 w-full min-w-0 items-center gap-2 rounded-md border border-input bg-surface-1 px-3 text-start text-sm text-fg',
            'transition-colors outline-none data-placeholder:text-fg-subtle',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
            'disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger',
            className,
          )}
          {...aria}
        >
          <PixelIcon name="calendar" className="size-4 text-brand" />
          <span className="min-w-0 flex-1 truncate">
            {shown ?? placeholder ?? t('placeholder')}
          </span>
        </button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          data-slot="date-picker-content"
          aria-label={t('calendar')}
          sideOffset={6}
          collisionPadding={12}
          align="start"
          className={cn(
            'relative z-50 w-[min(20rem,calc(100vw-1.5rem))] overflow-y-auto rounded-xl border border-border bg-overlay p-3 text-fg shadow-lg',
            'max-h-(--radix-popover-content-available-height)',
            'data-[state=closed]:animate-pop-out data-[state=open]:animate-pop-in',
          )}
        >
          <CornerTick className="-start-[5px] -top-[5px]" />
          <CornerTick className="-end-[5px] -top-[5px]" />
          <CornerTick className="-start-[5px] -bottom-[5px]" />
          <CornerTick className="-end-[5px] -bottom-[5px]" />

          <div className="mb-2 flex items-center justify-between gap-2">
            <button
              type="button"
              aria-label={t('previousMonth')}
              onClick={() => setFocused(addMonths(focused, -1))}
              className="grid size-9 place-items-center rounded-md border border-border text-fg-muted transition-colors outline-none hover:bg-surface-3 hover:text-fg focus-visible:outline-2 focus-visible:outline-ring pointer-coarse:size-11"
            >
              <DirectionalIcon icon={ChevronLeft} className="size-4" />
            </button>
            <div className="grid min-w-0 flex-1 justify-items-center gap-0.5" aria-live="polite">
              <span className="truncate text-sm font-semibold">{monthName}</span>
              <span
                dir="ltr"
                className="font-mono text-[11px] leading-4 font-medium tracking-[0.08em] text-muted [unicode-bidi:isolate]"
              >
                {focused.slice(0, 4)} · {focused.slice(5, 7)}
              </span>
            </div>
            <button
              type="button"
              aria-label={t('nextMonth')}
              onClick={() => setFocused(addMonths(focused, 1))}
              className="grid size-9 place-items-center rounded-md border border-border text-fg-muted transition-colors outline-none hover:bg-surface-3 hover:text-fg focus-visible:outline-2 focus-visible:outline-ring pointer-coarse:size-11"
            >
              <DirectionalIcon icon={ChevronRight} className="size-4" />
            </button>
          </div>

          <div
            role="group"
            aria-label={monthName}
            onKeyDown={onKeyDown}
            className="grid grid-cols-7 gap-1"
          >
            {weekdays.map((weekday, index) => (
              <span
                key={index}
                aria-hidden
                className="grid h-7 place-items-center text-[11px] font-medium text-muted"
              >
                {weekday}
              </span>
            ))}
            {grid.map((isoDate) => {
              const inMonth = isoDate.slice(0, 7) === focused.slice(0, 7);
              const selected = isoDate === value;
              const isToday = isoDate === today;
              const off = isOff(isoDate);
              return (
                <button
                  key={isoDate}
                  type="button"
                  data-day={isoDate}
                  aria-pressed={selected}
                  aria-current={isToday ? 'date' : undefined}
                  aria-label={format.dateTime(dateOnlyToDate(isoDate), 'date', {
                    timeZone: 'UTC',
                  })}
                  disabled={off}
                  tabIndex={isoDate === focused ? 0 : -1}
                  onClick={() => choose(isoDate)}
                  className={cn(
                    'relative grid h-10 w-full place-items-center rounded-md font-mono text-sm transition-colors outline-none pointer-coarse:h-11',
                    'focus-visible:outline-2 focus-visible:outline-ring',
                    inMonth ? 'text-fg' : 'text-fg-subtle/60',
                    !selected && !off && 'hover:bg-surface-3',
                    isToday && !selected && 'ring-1 ring-brand ring-inset',
                    selected && 'bg-brand font-bold text-on-brand',
                    off && 'cursor-not-allowed opacity-30',
                  )}
                >
                  {Number(isoDate.slice(8, 10))}
                  {isToday ? (
                    <span
                      aria-hidden
                      className={cn(
                        'absolute end-1 top-1 size-1 rounded-[1px]',
                        selected ? 'bg-on-brand' : 'bg-brand',
                      )}
                    />
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-2">
            <button
              type="button"
              disabled={isOff(today)}
              onClick={() => choose(today)}
              className="min-h-9 rounded-md px-3 text-sm font-semibold text-primary transition-colors outline-none hover:bg-primary-subtle focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40 pointer-coarse:min-h-11"
            >
              {t('today')}
            </button>
            {clearable && value ? (
              <button
                type="button"
                onClick={() => {
                  onValueChange('');
                  setOpen(false);
                }}
                className="min-h-9 rounded-md px-3 text-sm text-fg-muted transition-colors outline-none hover:bg-surface-3 hover:text-fg focus-visible:outline-2 focus-visible:outline-ring pointer-coarse:min-h-11"
              >
                {t('clear')}
              </button>
            ) : null}
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
