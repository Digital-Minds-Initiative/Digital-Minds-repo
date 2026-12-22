import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import { meQueryKey } from '@/client/features/auth';
import { createQueryClient } from '@/client/lib/query-client';
import { cn } from '@/client/lib/utils';
import type { Me } from '@/shared/contracts/auth';

import { DashboardNav } from './dashboard-nav';

const CLUB = { id: '0192d000-0000-7000-8000-00000000000a', name: 'نادي الحاسبات', slug: 'a' };
const COMMITTEE = { id: '0192d000-0000-7000-8000-0000000000a1', name: 'لجنة البرمجة' };

function person(role: 'officer' | 'lead' | 'member'): Me {
  const canAccessDashboard = role !== 'member';
  return {
    user: {
      id: '0192d000-0000-7000-8000-0000000000e1',
      fullName: 'سارة عبدالرحمن القحطاني',
      uniEmail: 's000000001@st.uqu.edu.sa',
      isFullAdmin: false,
    },
    memberships: [
      {
        club: CLUB,
        role: role === 'officer' ? 'CLUB_OFFICER' : 'MEMBER',
        membershipType: { id: '0192d000-0000-7000-8000-0000000000f1', name: 'عضو' },
        committees: [{ ...COMMITTEE, role: role === 'lead' ? 'LEAD' : 'MEMBER' }],
      },
    ],
    access: {
      canAccessDashboard,
      canManageClubs: false,
      clubs: canAccessDashboard ? [{ ...CLUB, canManage: role === 'officer' }] : [],
      committees: canAccessDashboard ? [{ ...COMMITTEE, clubId: CLUB.id }] : [],
    },
  };
}

/** The sidebar as one person sees it: their `/me` is already loaded, so nothing is requested. */
function SignedInAs({ me, children }: { me: Me; children: ReactNode }) {
  const [client] = useState(() => {
    const queryClient = createQueryClient();
    queryClient.setQueryDefaults(meQueryKey, { staleTime: Infinity });
    queryClient.setQueryData(meQueryKey, me);
    return queryClient;
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

/** A sidebar for one person, as wide as the real one (or as the collapsed rail). */
function Sidebar({ role, collapsed }: { role: Parameters<typeof person>[0]; collapsed?: boolean }) {
  return (
    <SignedInAs me={person(role)}>
      <div
        className={cn(
          'rounded-card border border-border bg-surface-2 p-4',
          collapsed ? 'w-[4.5rem]' : 'w-64',
        )}
      >
        <DashboardNav collapsed={collapsed} />
      </div>
    </SignedInAs>
  );
}

const meta = {
  title: 'Shell/DashboardNav',
  component: DashboardNav,
  parameters: {
    nextjs: { appDirectory: true, navigation: { pathname: '/dashboard/stickers' } },
  },
} satisfies Meta<typeof DashboardNav>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Everything, under its three headings; the current page carries the marker on the start side. */
export const ClubOfficer: Story = { render: () => <Sidebar role="officer" /> };

/** A lead has no quests, insights or permissions: the headings stay, with fewer pages under them. */
export const CommitteeLead: Story = { render: () => <Sidebar role="lead" /> };

/** Someone who manages nothing: their own two pages and no heading. */
export const Member: Story = { render: () => <Sidebar role="member" /> };

/** The collapsed rail: icons with tooltips, and thin lines in place of the headings. */
export const Collapsed: Story = { render: () => <Sidebar role="officer" collapsed /> };
