'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Bell, Minus, Plus, Sparkles } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { ApiError } from '@/client/lib/api-client';
import { useErrorText } from '@/client/lib/use-error-text';
import { cn } from '@/client/lib/utils';
import { FormField } from '@/components/patterns/form-field';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { idSchema } from '@/shared/contracts/core';
import {
  POINTS_AMOUNT_LIMIT,
  POINTS_REASON_MAX,
  workDateSchema,
  type CreatePointTransactionBody,
  type PointTransaction,
  type UpdatePointTransactionBody,
} from '@/shared/contracts/points';
import { toLatinDigits } from '@/shared/lib/arabic';
import { todayInAppTimeZone } from '@/shared/lib/dates';
import { collapseWhitespace } from '@/shared/lib/text';

type PointsFormMode =
  | {
      type: 'add';
      memberName: string;
      /** Shown under the name, so the right one of two members with the same name is chosen. */
      memberEmail: string;
      /** The member's balance in the committee, when the screen knows it: the dialog shows what it becomes. */
      currentBalance?: number;
      /** Committees the person may record points in for this member. */
      committees: ReadonlyArray<{ id: string; name: string }>;
      onSubmit: (committeeId: string, body: CreatePointTransactionBody) => Promise<unknown>;
    }
  | {
      type: 'edit';
      transaction: PointTransaction;
      /** Only the fields that changed. */
      onSubmit: (body: UpdatePointTransactionBody) => Promise<unknown>;
    };

export interface PointsFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: PointsFormMode;
}

const FIELDS = ['committeeId', 'amount', 'reason', 'workDate'] as const;

/** The amounts most points are given in, one tap each. */
const QUICK_AMOUNTS = [5, 10, 25, 50, 100] as const;
/** Reasons that come up again and again; tapping one fills the field, and it can still be edited. */
const QUICK_REASONS = ['attendance', 'workshop', 'task', 'organising', 'initiative'] as const;

/**
 * Digits only (Arabic-Indic ones are accepted), 1 to the limit. It stays a string — the form's
 * input and output types must match — and is turned into a number when the request is built.
 */
export const amountFieldSchema = z
  .string()
  .transform((value) => toLatinDigits(value.trim()))
  .pipe(z.string().regex(/^\d+$/, { message: 'invalid_format' }))
  .superRefine((value, ctx) => {
    const amount = Number(value);
    if (amount < 1)
      ctx.addIssue({ code: 'too_small', origin: 'number', minimum: 1, inclusive: true });
    if (amount > POINTS_AMOUNT_LIMIT) {
      ctx.addIssue({
        code: 'too_big',
        origin: 'number',
        maximum: POINTS_AMOUNT_LIMIT,
        inclusive: true,
      });
    }
  });

const formSchema = z.object({
  committeeId: z.string(),
  kind: z.enum(['add', 'deduct']),
  amount: amountFieldSchema,
  // The contract's rule, with the "required" wording for an empty reason.
  reason: z
    .string()
    .transform(collapseWhitespace)
    .pipe(z.string().min(1, { message: 'invalid_type' }).max(POINTS_REASON_MAX)),
  workDate: workDateSchema,
});

/**
 * One form to record points and to correct a recorded transaction. The person types a positive
 * number and picks add or deduct, so a deduction is never a minus sign typed by mistake; the sign
 * is applied when the request is built. When editing, only what changed is sent.
 */
export function PointsFormDialog(props: PointsFormDialogProps) {
  // Mounted only while open, so every opening starts from the transaction's current values.
  return props.open ? <PointsForm {...props} /> : null;
}

function PointsForm({ onOpenChange, mode }: PointsFormDialogProps) {
  const t = useTranslations('points.form');
  const errorText = useErrorText();
  const [formError, setFormError] = useState<string | null>(null);
  const busyRef = useRef(false);
  const editing = mode.type === 'edit' ? mode.transaction : null;
  const today = useMemo(() => todayInAppTimeZone(), []);
  const onlyCommittee =
    mode.type === 'add' && mode.committees.length === 1 ? mode.committees[0] : null;

  const form = useForm<z.input<typeof formSchema>, unknown, z.output<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      committeeId: onlyCommittee?.id ?? '',
      kind: editing && editing.amount < 0 ? 'deduct' : 'add',
      amount: editing ? String(Math.abs(editing.amount)) : '',
      reason: editing?.reason ?? '',
      workDate: editing?.workDate ?? today,
    },
  });

  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    if (mode.type === 'add' && !idSchema.safeParse(values.committeeId).success) {
      form.setError('committeeId', { type: 'invalid_type', message: 'invalid_type' });
      return;
    }
    const magnitude = Number(values.amount);
    const amount = values.kind === 'deduct' ? -magnitude : magnitude;
    try {
      if (mode.type === 'add') {
        await mode.onSubmit(values.committeeId, {
          amount,
          reason: values.reason,
          workDate: values.workDate,
        });
      } else {
        const current = mode.transaction;
        const changes: UpdatePointTransactionBody = {
          ...(amount !== current.amount ? { amount } : {}),
          ...(collapseWhitespace(values.reason) !== current.reason
            ? { reason: values.reason }
            : {}),
          ...(values.workDate !== current.workDate ? { workDate: values.workDate } : {}),
        };
        if (Object.keys(changes).length === 0) {
          setFormError(t('noChanges'));
          return;
        }
        await mode.onSubmit(changes);
      }
      onOpenChange(false);
    } catch (error) {
      if (error instanceof ApiError) {
        const issue = error.details.issues?.find((candidate) =>
          (FIELDS as readonly string[]).includes(String(candidate.path.at(-1))),
        );
        if (issue) {
          form.setError(issue.path.at(-1) as (typeof FIELDS)[number], {
            type: issue.code,
            message: issue.code,
          });
          return;
        }
      }
      setFormError(errorText(error));
    }
  });

  function onFormSubmit(event: FormEvent<HTMLFormElement>) {
    // A double click arrives before the button shows as busy: one request is enough, or the same
    // points would be recorded twice.
    if (busyRef.current) {
      event.preventDefault();
      return;
    }
    busyRef.current = true;
    void submit(event).finally(() => {
      busyRef.current = false;
    });
  }

  const format = useFormatter();
  const [kind, amountText, reasonText] = useWatch({
    control: form.control,
    name: ['kind', 'amount', 'reason'],
  });
  const typed = Number(toLatinDigits(amountText.trim()));
  const amountOk = /^\d+$/.test(toLatinDigits(amountText.trim())) && typed >= 1;
  const signed = amountOk ? (kind === 'deduct' ? -typed : typed) : 0;
  const balanceBefore = mode.type === 'add' ? mode.currentBalance : undefined;
  const setAmount = (next: number) =>
    form.setValue('amount', String(Math.min(POINTS_AMOUNT_LIMIT, Math.max(1, next))), {
      shouldDirty: true,
      shouldValidate: form.formState.isSubmitted,
    });
  const recipient = mode.type === 'add' ? mode.memberName : null;

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!form.formState.isSubmitting) onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-xl gap-5 p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>{mode.type === 'add' ? t('addTitle') : t('editTitle')}</DialogTitle>
          <DialogDescription>
            {mode.type === 'add'
              ? t('addDescription', { name: mode.memberName })
              : t('editDescription')}
          </DialogDescription>
        </DialogHeader>

        {mode.type === 'add' ? (
          <div className="relative grid gap-3 overflow-hidden rounded-xl bg-deep p-4 text-on-deep">
            <div className="flex items-center gap-3">
              <Avatar name={mode.memberName} size="lg" />
              <div className="grid min-w-0 flex-1 gap-0.5">
                <span className="truncate text-base font-semibold">{mode.memberName}</span>
                <bdi dir="ltr" className="truncate text-xs text-on-deep-muted">
                  {mode.memberEmail}
                </bdi>
              </div>
            </div>
            <div className="flex items-end justify-between gap-3 border-t border-dashed border-on-deep-muted/40 pt-3">
              <div className="grid gap-0.5">
                <span className="text-xs text-on-deep-muted">{t('hero.committee')}</span>
                <span className="text-sm font-medium">
                  {onlyCommittee?.name ?? t('fields.committeePlaceholder')}
                </span>
              </div>
              <div
                aria-live="polite"
                className="flex items-center gap-2 rounded-lg bg-on-deep/10 px-3 py-1.5 font-mono [direction:ltr]"
              >
                {balanceBefore === undefined ? (
                  <span
                    className={cn(
                      'text-2xl font-bold',
                      signed < 0
                        ? 'text-error'
                        : signed > 0
                          ? 'text-success'
                          : 'text-on-deep-muted',
                    )}
                  >
                    {signed > 0 ? '+' : ''}
                    {format.number(signed, 'integer')}
                  </span>
                ) : (
                  <>
                    <span className="text-sm text-on-deep-muted">
                      {format.number(balanceBefore, 'integer')}
                    </span>
                    <span aria-hidden className="text-on-deep-muted">
                      →
                    </span>
                    <span
                      className={cn(
                        'text-2xl font-bold',
                        signed < 0 ? 'text-error' : signed > 0 ? 'text-success' : 'text-on-deep',
                      )}
                    >
                      {format.number(balanceBefore + signed, 'integer')}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        ) : (
          <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm text-fg-muted">
            {mode.transaction.committee.name}
          </p>
        )}

        <form onSubmit={onFormSubmit} noValidate className="grid gap-5">
          {mode.type === 'add' && !onlyCommittee ? (
            <FormField
              control={form.control}
              name="committeeId"
              label={t('fields.committee')}
              required
              render={({ field, controlProps }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id={controlProps.id} aria-invalid={controlProps['aria-invalid']}>
                    <SelectValue placeholder={t('fields.committeePlaceholder')} />
                  </SelectTrigger>
                  <SelectContent>
                    {mode.committees.map((committee) => (
                      <SelectItem key={committee.id} value={committee.id}>
                        {committee.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          ) : null}

          <FormField
            control={form.control}
            name="kind"
            label={t('kind')}
            render={({ field }) => (
              <div role="group" aria-label={t('kind')} className="grid grid-cols-2 gap-2">
                {(['add', 'deduct'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={field.value === value}
                    onClick={() => field.onChange(value)}
                    className={cn(
                      'flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition-colors',
                      'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid',
                      field.value === value
                        ? value === 'add'
                          ? 'border-success bg-success-subtle text-success-subtle-fg'
                          : 'border-danger bg-danger-subtle text-danger-subtle-fg'
                        : 'border-border-strong bg-transparent text-fg-muted hover:bg-surface-2',
                    )}
                  >
                    {value === 'add' ? <Plus aria-hidden /> : <Minus aria-hidden />}
                    {t(`kinds.${value}`)}
                  </button>
                ))}
              </div>
            )}
          />

          <FormField
            control={form.control}
            name="amount"
            label={t('fields.amount')}
            description={t('fields.amountHint')}
            required
            render={({ field, controlProps }) => (
              <div className="grid gap-2.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={t('stepDown')}
                    onClick={() => setAmount((amountOk ? typed : 1) - 1)}
                    className="grid size-14 shrink-0 cursor-pointer place-items-center rounded-xl border border-border-strong bg-surface-1 text-fg-muted transition-colors outline-none hover:bg-surface-3 hover:text-fg focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <Minus className="size-5" aria-hidden />
                  </button>
                  <Input
                    {...field}
                    {...controlProps}
                    inputMode="numeric"
                    dir="ltr"
                    autoComplete="off"
                    autoFocus
                    className="h-14 flex-1 rounded-xl text-center font-mono text-3xl font-bold"
                  />
                  <button
                    type="button"
                    aria-label={t('stepUp')}
                    onClick={() => setAmount((amountOk ? typed : 0) + 1)}
                    className="grid size-14 shrink-0 cursor-pointer place-items-center rounded-xl border border-border-strong bg-surface-1 text-fg-muted transition-colors outline-none hover:bg-surface-3 hover:text-fg focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <Plus className="size-5" aria-hidden />
                  </button>
                </div>
                <div className="flex flex-wrap gap-2" role="group" aria-label={t('quickAmounts')}>
                  {QUICK_AMOUNTS.map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={amountOk && typed === value}
                      onClick={() => setAmount(value)}
                      className={cn(
                        'h-10 min-w-14 cursor-pointer rounded-lg border px-3 font-mono text-sm font-semibold transition-colors outline-none focus-visible:outline-2 focus-visible:outline-ring',
                        amountOk && typed === value
                          ? 'border-primary bg-primary text-primary-fg'
                          : 'border-border-strong bg-surface-1 text-fg hover:bg-surface-3',
                      )}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </div>
            )}
          />

          <FormField
            control={form.control}
            name="reason"
            label={t('fields.reason')}
            description={t('fields.reasonHint')}
            required
            render={({ field, controlProps }) => (
              <div className="grid gap-2.5">
                <textarea
                  {...field}
                  {...controlProps}
                  rows={2}
                  maxLength={POINTS_REASON_MAX * 2}
                  className="min-h-16 w-full rounded-md border border-border-strong bg-surface-1 px-3 py-2 text-sm text-fg transition-colors outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid aria-invalid:border-danger"
                />
                <div className="flex flex-wrap gap-2" role="group" aria-label={t('quickReasons')}>
                  {QUICK_REASONS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        form.setValue('reason', t(`reasonChips.${key}`), {
                          shouldDirty: true,
                          shouldValidate: form.formState.isSubmitted,
                        })
                      }
                      className="h-9 cursor-pointer rounded-full border border-dashed border-border-strong px-3 text-xs font-medium text-fg-muted transition-colors outline-none hover:bg-surface-3 hover:text-fg focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      {t(`reasonChips.${key}`)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          />

          <FormField
            control={form.control}
            name="workDate"
            label={t('fields.workDate')}
            description={t('fields.workDateHint')}
            required
            render={({ field, controlProps }) => (
              <DatePicker
                {...controlProps}
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                ref={field.ref}
                max={today}
              />
            )}
          />

          {mode.type === 'add' && recipient !== null ? (
            <div className="flex items-start gap-3 rounded-xl border border-dashed border-border-strong bg-surface-2 p-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary-subtle text-primary-subtle-fg">
                <Bell className="size-4" aria-hidden />
              </span>
              <div className="grid min-w-0 gap-0.5">
                <span className="flex items-center gap-1 text-xs font-semibold">
                  <Sparkles className="size-3 text-warning" aria-hidden />
                  {t('notify.title', { name: recipient })}
                </span>
                <span className="text-sm text-fg-muted">
                  {amountOk
                    ? t(kind === 'deduct' ? 'notify.deducted' : 'notify.added', {
                        amount: format.number(typed, 'integer'),
                      })
                    : t('notify.idle')}
                  {reasonText.trim() ? `: ${collapseWhitespace(reasonText)}` : ''}
                </span>
              </div>
            </div>
          ) : null}

          {formError ? (
            <p role="alert" className="text-sm font-medium text-danger">
              {formError}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('cancel')}
            </Button>
            <Button type="submit" size="lg" loading={form.formState.isSubmitting}>
              {mode.type === 'add' ? t('submitAdd') : t('submitEdit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
