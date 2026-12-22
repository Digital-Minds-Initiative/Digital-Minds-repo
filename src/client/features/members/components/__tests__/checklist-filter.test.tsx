// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeAll, describe, expect, it } from 'vitest';

import { renderWithProviders } from '@tests/utils/render';

import { ChecklistFilter, type ChecklistOption } from '../checklist-filter';

const committees = [
  { value: 'a', label: 'لجنة الإعلام' },
  { value: 'b', label: 'لجنة البرمجة' },
  { value: 'c', label: 'لجنة التصميم' },
];

beforeAll(() => {
  // Radix measures its popper content; jsdom has no ResizeObserver or pointer capture.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
});

function renderFilter({
  initial,
  options = committees,
}: { initial?: string[]; options?: ChecklistOption<string>[] } = {}) {
  let latest = initial;
  function Harness() {
    const [selected, setSelected] = useState(initial);
    return (
      <ChecklistFilter
        label="اللجنة"
        allLabel="كل اللجان"
        countLabel={(count) => `العدد ${String(count)}`}
        options={options}
        selected={selected}
        onChange={(next) => {
          latest = next;
          setSelected(next);
        }}
      />
    );
  }
  renderWithProviders(<Harness />);
  return { user: userEvent.setup(), value: () => latest };
}

const trigger = () => screen.getByLabelText('اللجنة');
const option = (name: string) => screen.getByRole('menuitemcheckbox', { name });
const isTicked = (name: string) => option(name).getAttribute('aria-checked') === 'true';

describe('ChecklistFilter', () => {
  it('shows the "all" text, ticked, until something is chosen', async () => {
    const { user } = renderFilter();
    expect(trigger().textContent).toBe('كل اللجان');
    await user.click(trigger());
    expect(screen.getAllByRole('menuitemcheckbox')).toHaveLength(4);
    expect(isTicked('كل اللجان')).toBe(true);
  });

  it('ticks several in a row without closing: a name for one, a count for more', async () => {
    const { user, value } = renderFilter();
    await user.click(trigger());
    await user.click(option('لجنة البرمجة'));
    expect(value()).toEqual(['b']);
    expect(trigger().textContent).toBe('لجنة البرمجة');
    await user.click(option('لجنة التصميم'));
    expect(value()).toEqual(['b', 'c']);
    expect(trigger().textContent).toBe('العدد 2');
    expect(isTicked('كل اللجان')).toBe(false);
  });

  it('unticks one, and the last one turns the filter off', async () => {
    const { user, value } = renderFilter({ initial: ['a', 'b'] });
    await user.click(trigger());
    await user.click(option('لجنة الإعلام'));
    expect(value()).toEqual(['b']);
    await user.click(option('لجنة البرمجة'));
    expect(value()).toBeUndefined();
  });

  it('clears everything with "all", and stays open', async () => {
    const { user, value } = renderFilter({ initial: ['a', 'b', 'c'] });
    await user.click(trigger());
    await user.click(option('كل اللجان'));
    expect(value()).toBeUndefined();
    expect(isTicked('كل اللجان')).toBe(true);
    expect(isTicked('لجنة الإعلام')).toBe(false);
  });

  it('works with the keyboard alone', async () => {
    const { user, value } = renderFilter();
    trigger().focus();
    await user.keyboard('{Enter}');
    await user.keyboard('{ArrowDown} {ArrowDown}{Enter}');
    expect(value()).toEqual(['a', 'b']);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it('counts a choice it does not offer instead of claiming "all"', () => {
    renderFilter({ initial: ['archived'] });
    expect(trigger().textContent).toBe('العدد 1');
  });

  it('lists grouped options under their group’s name', async () => {
    const { user } = renderFilter({
      options: [
        { value: 'a', label: 'لجنة الإعلام', group: 'نادي الحاسبات' },
        { value: 'b', label: 'لجنة الإعلام', group: 'نادي طويق' },
      ],
    });
    await user.click(trigger());
    for (const club of ['نادي الحاسبات', 'نادي طويق']) {
      const group = screen.getByRole('group', { name: club });
      expect(within(group).getByText(club)).toBeTruthy();
      expect(within(group).getAllByRole('menuitemcheckbox')).toHaveLength(1);
    }
  });
});
