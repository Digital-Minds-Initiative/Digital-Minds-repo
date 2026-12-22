'use client';

import { useTranslations } from 'next-intl';

import { useMe } from '@/client/features/auth';
import { useMembers } from '@/client/features/members';
import type { IconName } from '@/client/lib/dm-engine';
import { listMembersQuerySchema } from '@/shared/contracts/members';
import { normalizeForSearch } from '@/shared/lib/arabic';

import { useDebouncedValue } from './use-debounced-value';
import { searchActions, searchPages, type SearchActionKey } from '../lib/entries';
import { matchRank, rankMatches } from '../lib/match';

const MEMBERS_DEBOUNCE_MS = 250;
/** Shorter queries match too many people to be worth asking the server. */
const MEMBERS_MIN_LETTERS = 2;
const MAX_PER_GROUP = 5;
/** The members list refuses a longer `q`. */
export const MAX_QUERY_LENGTH = 100;

/** The label on the button itself, so search always calls an action what its page calls it. */
const ACTION_LABELS = {
  addMember: 'members.toolbar.addMember',
  importMembers: 'members.toolbar.importMembers',
  exportMembers: 'members.export.button',
  bulkPoints: 'points.bulk.open',
  clubPoints: 'points.bulk.openClub',
  newSticker: 'wallet.studio.new',
  claimCodes: 'wallet.claims.title',
  newQuest: 'quests.manage.new',
  addClub: 'clubs.toolbar.addClub',
  membershipTypes: 'clubs.club.tabs.types',
  appointOfficer: 'permissions.officers.appoint',
  appointLead: 'permissions.leads.appoint',
  rolesHistory: 'permissions.tabs.history',
} as const satisfies Record<SearchActionKey, string>;

export interface SearchResult {
  id: string;
  href: string;
  icon: IconName;
  label: string;
  /** Where it is: the page of an action, the club of a committee or a member. */
  detail?: string;
}

interface SearchGroup {
  key: 'pages' | 'actions' | 'clubs' | 'committees' | 'members';
  results: SearchResult[];
}

export interface SearchState {
  /** Only the groups with results, members last so their arrival moves nothing. */
  groups: SearchGroup[];
  /** Whether more results may still arrive. */
  loading: boolean;
  /** Set when the members request failed. */
  retryMembers: (() => void) | null;
  /** Whether typing more would also search members. */
  needsMoreLetters: boolean;
}

const membersHref = (query: Record<string, string>) =>
  `/dashboard/members?${new URLSearchParams(query).toString()}`;

const splitKeywords = (list: string) => list.split('،');

/**
 * What the signed-in person finds for `text`. Pages, actions, clubs and committees come from what
 * the browser already has, at once; members from the list endpoint once typing pauses. Nothing is
 * found — or asked — before `/me` says what this person may see.
 */
export function useSearch(text: string): SearchState {
  const t = useTranslations();
  const me = useMe();
  const access = me.data?.access;
  const typed = text.trim();
  const settled = useDebouncedValue(typed, MEMBERS_DEBOUNCE_MS);

  const letters = normalizeForSearch(typed).length;
  const mayListMembers = access?.canAccessDashboard === true;
  const members = useMembers(
    listMembersQuerySchema.parse({ q: settled, pageSize: MAX_PER_GROUP }),
    {
      enabled: mayListMembers && normalizeForSearch(settled).length >= MEMBERS_MIN_LETTERS,
    },
  );

  if (letters === 0 || !me.data) {
    return { groups: [], loading: letters > 0, retryMembers: null, needsMoreLetters: false };
  }

  const pageLabel = (key: ReturnType<typeof searchPages>[number]['key']) =>
    key === 'claim' ? t('wallet.claim.title') : t(`shell.nav.${key}`);

  const pages = searchPages(me.data).map((page) => ({
    ...page,
    label: pageLabel(page.key),
    keywords: splitKeywords(t(`search.pageKeywords.${page.key}`)),
  }));
  const actions = searchActions(me.data).map((action) => ({
    ...action,
    label: t(ACTION_LABELS[action.action]),
    keywords: splitKeywords(t(`search.actionKeywords.${action.action}`)),
  }));
  const clubs = mayListMembers ? me.data.access.clubs : [];
  const committees = mayListMembers ? me.data.access.committees : [];

  // While the text is ahead of the answer, the answer is about something else: showing it would
  // let Enter open the wrong person.
  const asksMembers = mayListMembers && letters >= MEMBERS_MIN_LETTERS;
  const upToDate = asksMembers && settled === typed;
  const found = upToDate && !members.isPlaceholderData ? members.data : undefined;
  const failed = upToDate && members.isError;

  const groups: SearchGroup[] = [
    {
      key: 'pages',
      results: rankMatches(pages, ({ label, keywords }) => matchRank(typed, label, keywords)).map(
        ({ key, icon, href, label }) => ({ id: `page-${key}`, icon, href, label }),
      ),
    },
    {
      key: 'actions',
      results: rankMatches(actions, ({ label, keywords }) => matchRank(typed, label, keywords)).map(
        ({ key, action, icon, href, label }) => ({
          id: `action-${action}`,
          icon,
          href,
          label,
          detail: pageLabel(key),
        }),
      ),
    },
    {
      key: 'clubs',
      results: rankMatches(clubs, ({ name }) => matchRank(typed, name))
        .slice(0, MAX_PER_GROUP)
        .map(({ id, name }) => ({
          id: `club-${id}`,
          icon: 'building',
          href: membersHref({ clubId: id }),
          label: name,
        })),
    },
    {
      key: 'committees',
      results: rankMatches(committees, ({ name }) => matchRank(typed, name))
        .slice(0, MAX_PER_GROUP)
        .map(({ id, name, clubId }) => ({
          id: `committee-${id}`,
          icon: 'flag',
          href: membersHref({ committeeId: id }),
          label: name,
          detail: clubs.find((club) => club.id === clubId)?.name,
        })),
    },
    {
      key: 'members',
      results: (found?.items ?? []).map(({ id, user, club }) => ({
        id: `member-${id}`,
        icon: 'people',
        href: membersHref({ q: user.fullName.slice(0, MAX_QUERY_LENGTH) }),
        label: user.fullName,
        detail: club.name,
      })),
    },
  ];

  return {
    groups: groups.filter((group) => group.results.length > 0),
    loading: asksMembers && !found && !failed,
    retryMembers: failed ? () => void members.refetch() : null,
    needsMoreLetters: mayListMembers && letters < MEMBERS_MIN_LETTERS,
  };
}
