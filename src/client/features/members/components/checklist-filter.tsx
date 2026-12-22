'use client';

import { useId } from 'react';

import { cn } from '@/client/lib/utils';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SelectChevron } from '@/components/ui/select';

export interface ChecklistOption<T extends string> {
  value: T;
  label: string;
  /** Options with a group are listed under its name, in the order the groups first appear. */
  group?: string;
}

interface ChecklistFilterProps<T extends string> {
  /** The filter's name, for assistive technology. */
  label: string;
  /** The option that clears the choice, and the control's text while nothing is chosen. */
  allLabel: string;
  /** The control's text for several choices, in correct Arabic ("لجنتان"). */
  countLabel: (count: number) => string;
  /** A short line above the options. */
  hint?: string;
  options: ReadonlyArray<ChecklistOption<T>>;
  /** The chosen values; none means the filter is off. */
  selected: readonly T[] | undefined;
  onChange: (selected: T[] | undefined) => void;
}

/** Keeps the menu open, so several options can be ticked in a row. */
const keepOpen = (event: Event) => event.preventDefault();

/** A filter that takes several options: any of the ticked ones matches. */
export function ChecklistFilter<T extends string>({
  label,
  allLabel,
  countLabel,
  hint,
  options,
  selected = [],
  onChange,
}: ChecklistFilterProps<T>) {
  const valueId = useId();
  const active = selected.length > 0;
  // A choice that is not offered (an archived committee from an old link) still counts.
  const only =
    selected.length === 1 ? options.find((option) => option.value === selected[0]) : undefined;
  const groups = new Map<string | undefined, Array<ChecklistOption<T>>>();
  for (const option of options) {
    groups.set(option.group, [...(groups.get(option.group) ?? []), option]);
  }

  function toggle(value: T, checked: boolean) {
    const rest = selected.filter((item) => item !== value);
    const next = checked ? [...rest, value] : rest;
    onChange(next.length > 0 ? next : undefined);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={label}
          aria-describedby={valueId}
          className={cn(
            'group flex h-11 w-[calc(50%-0.25rem)] items-center justify-between gap-2 rounded-md border border-input bg-surface-1 py-1 ps-3 pe-1.5 text-sm text-fg shadow-sm sm:h-9 sm:w-auto',
            'transition-colors outline-none focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-ring/30 focus-visible:outline-solid',
            active && 'border-primary/50 bg-primary-subtle font-medium text-primary-subtle-fg',
          )}
        >
          <span id={valueId} className="truncate">
            {active ? (only?.label ?? countLabel(selected.length)) : allLabel}
          </span>
          <SelectChevron />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-56">
        {hint ? (
          <>
            <DropdownMenuLabel>{hint}</DropdownMenuLabel>
            <DropdownMenuSeparator />
          </>
        ) : null}
        <DropdownMenuCheckboxItem
          checked={!active}
          onCheckedChange={() => onChange(undefined)}
          onSelect={keepOpen}
        >
          {allLabel}
        </DropdownMenuCheckboxItem>
        {[...groups].map(([group, items]) => (
          <DropdownMenuGroup key={group ?? ''} aria-label={group}>
            {group === undefined ? null : <DropdownMenuLabel>{group}</DropdownMenuLabel>}
            {items.map((option) => (
              <DropdownMenuCheckboxItem
                key={option.value}
                checked={selected.includes(option.value)}
                onCheckedChange={(checked) => toggle(option.value, checked)}
                onSelect={keepOpen}
              >
                {option.label}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
