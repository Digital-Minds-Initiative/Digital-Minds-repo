import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { IdCard, UsersRound } from 'lucide-react';

import { Button } from '@/components/ui/button';

import { EmptyState } from './empty-state';

const meta = {
  title: 'Patterns/EmptyState',
  component: EmptyState,
  args: {
    icon: UsersRound,
    title: 'لا يوجد أعضاء',
    description: 'لا يوجد أعضاء يطابقون البحث أو عوامل التصفية.',
  },
} satisfies Meta<typeof EmptyState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Framed: Story = {
  args: { action: <Button variant="outline">مسح عوامل التصفية</Button> },
};

/** The profile page of someone who is in no club yet. */
export const NoCard: Story = {
  args: {
    icon: IdCard,
    title: 'لا توجد لديك بطاقة بعد',
    description: 'ستظهر بطاقتك هنا بعد انضمامك إلى أحد الأندية.',
  },
};

export const Plain: Story = { args: { variant: 'plain' } };
