import type { Meta, StoryObj } from '@storybook/nextjs-vite';

import { Highlight } from './highlight';

const meta = {
  title: 'UI/Highlight',
  component: Highlight,
  args: { text: 'أحمد إبراهيم القرشي', query: 'ابراهيم' },
} satisfies Meta<typeof Highlight>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** The query matches the way search does: hamzas, diacritics, tatweel and ة/ه do not matter. */
export const Spellings: Story = {
  render: () => (
    <ul className="grid gap-2 text-sm">
      <li>
        <Highlight text="مُحَمَّد عبدالله الغامدي" query="محمد" />
      </li>
      <li>
        <Highlight text="محـــمد عبدالله" query="محمد" />
      </li>
      <li>
        <Highlight text="فاطمة الزهراني" query="فاطمه" />
      </li>
      <li>
        <Highlight text="عبدالرحمن فيصل القرشي" query="عبدالرحمن القرشي" />
      </li>
      <li>
        <Highlight text="تصدير Excel" query="excel" />
      </li>
      <li>
        <Highlight text="نادي الحاسبات" query="لا يطابق" />
      </li>
    </ul>
  ),
};
