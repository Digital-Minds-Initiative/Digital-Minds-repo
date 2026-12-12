'use client';

import { ChevronDown, ChevronUp } from 'lucide-react';
import { Select as SelectPrimitive } from 'radix-ui';
import type * as React from 'react';

import { cn } from '@/client/lib/utils';
import { PixelIcon } from '@/components/ui/pixel-icon';

export const Select = SelectPrimitive.Root;
export const SelectGroup = SelectPrimitive.Group;
export const SelectValue = SelectPrimitive.Value;

/**
 * The chevron of every dropdown control: a pixel glyph on its own small cell, which fills with the
 * brand colour while the control is open. The control carries `group` and Radix's `data-state`.
 */
export function SelectChevron({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-8 shrink-0 place-items-center rounded-[6px] bg-surface-3 text-brand transition-colors group-data-[state=open]:bg-brand group-data-[state=open]:text-on-brand sm:size-6',
        className,
      )}
      {...props}
    >
      <PixelIcon
        name="chevron"
        className="size-4 transition-transform group-data-[state=open]:rotate-180"
      />
    </span>
  );
}

export function SelectTrigger({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger>) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      className={cn(
        'group flex h-11 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-surface-1 py-1 ps-3 pe-1.5 text-start text-sm text-fg shadow-sm sm:h-9',
        'transition-colors outline-none data-placeholder:text-fg-subtle',
        'focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-ring/30',
        'disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger',
        '[&>span:first-child]:min-w-0 [&>span:first-child]:flex-1 [&>span:first-child]:truncate',
        className,
      )}
      {...props}
    >
      {children}
      {/* The chevron is a pixel glyph on its own small cell, so the control reads as part of the kit. */}
      <SelectPrimitive.Icon asChild>
        <SelectChevron />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

export function SelectContent({
  className,
  children,
  position = 'popper',
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        data-slot="select-content"
        position={position}
        collisionPadding={12}
        className={cn(
          'relative z-50 max-h-(--radix-select-content-available-height) min-w-32 overflow-hidden rounded-xl border border-border bg-overlay text-fg shadow-lg',
          'data-[state=closed]:animate-pop-out data-[state=open]:animate-pop-in',
          position === 'popper' &&
            'w-full min-w-(--radix-select-trigger-width) data-[side=bottom]:translate-y-1 data-[side=top]:-translate-y-1',
          className,
        )}
        {...props}
      >
        <SelectPrimitive.ScrollUpButton className="flex h-6 items-center justify-center text-fg-muted">
          <ChevronUp className="size-4" aria-hidden />
        </SelectPrimitive.ScrollUpButton>
        <SelectPrimitive.Viewport className="p-1.5">{children}</SelectPrimitive.Viewport>
        <SelectPrimitive.ScrollDownButton className="flex h-6 items-center justify-center text-fg-muted">
          <ChevronDown className="size-4" aria-hidden />
        </SelectPrimitive.ScrollDownButton>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

export function SelectLabel({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Label>) {
  return (
    <SelectPrimitive.Label
      data-slot="select-label"
      className={cn('px-2 py-1.5 text-xs font-medium text-fg-muted', className)}
      {...props}
    />
  );
}

export function SelectItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        'group relative flex w-full cursor-default items-center gap-2.5 rounded-md py-1.5 ps-2 pe-2 text-sm outline-none select-none pointer-coarse:min-h-11',
        'focus:bg-surface-3 data-disabled:pointer-events-none data-disabled:opacity-50',
        'data-[state=checked]:font-semibold',
        className,
      )}
      {...props}
    >
      {/* One cell: solid for the chosen option, an outline for the rest. */}
      <span
        aria-hidden
        className="size-2.5 shrink-0 rounded-[2px] border border-border-strong transition-colors group-data-[state=checked]:border-brand group-data-[state=checked]:bg-brand"
      />
      <span className="min-w-0 flex-1">
        <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      </span>
    </SelectPrimitive.Item>
  );
}

export function SelectSeparator({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Separator>) {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      className={cn('-mx-1 my-1 h-px bg-border', className)}
      {...props}
    />
  );
}
