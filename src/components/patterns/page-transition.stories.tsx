import type { Meta, StoryObj } from '@storybook/nextjs-vite';

import { PageTransition } from './page-transition';

/** It covers its positioned parent, so each story gives it a page to cover. */
const meta = {
  title: 'Patterns/PageTransition',
  component: PageTransition,
  args: { phase: 'loading' },
  decorators: [
    (Story) => (
      <div className="relative h-96 overflow-hidden rounded-card border border-border p-6">
        <p>محتوى الصفحة تحت الشاشة</p>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PageTransition>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loading: Story = {};

/** Faded out: the page underneath is back and can be used. */
export const Leaving: Story = { args: { phase: 'leaving' } };

export const Idle: Story = { args: { phase: 'idle' } };
