import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';

import { DatePicker } from './date-picker';

const meta = {
  title: 'UI/DatePicker',
  component: DatePicker,
  tags: ['autodocs'],
} satisfies Meta<typeof DatePicker>;

export default meta;
type Story = StoryObj<typeof meta>;

function Controlled({ clearable = false, max }: { clearable?: boolean; max?: string }) {
  const [value, setValue] = useState('2026-12-13');
  return (
    <div className="w-72">
      <DatePicker value={value} onValueChange={setValue} clearable={clearable} max={max} />
    </div>
  );
}

export const Default: Story = {
  args: { value: '', onValueChange: () => undefined },
  render: () => <Controlled />,
};

export const NoFuture: Story = {
  args: { value: '', onValueChange: () => undefined },
  render: () => <Controlled max="2026-12-20" />,
};

export const Clearable: Story = {
  args: { value: '', onValueChange: () => undefined },
  render: () => <Controlled clearable />,
};
