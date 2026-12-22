'use client';

import { RotateCcw, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { cn } from '@/client/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { Me } from '@/shared/contracts/auth';
import {
  memberStatusSchema,
  type ListMembersQuery,
  type MemberGenderFilter,
  type MemberRoleFilter,
} from '@/shared/contracts/members';

import { ChecklistFilter } from './checklist-filter';
import { useClubTypes } from '../hooks/use-member-actions';

const ALL = 'all';

/** One height for the search box and every filter; a filter that narrows the list is tinted. */
const filterClass = (active: boolean) =>
  cn(
    // Two filters to a row on a phone, one line high enough for a finger; compact from `sm` up.
    'h-11 w-[calc(50%-0.25rem)] gap-2 sm:h-9 sm:w-auto',
    active && 'border-primary/50 bg-primary-subtle font-medium text-primary-subtle-fg',
  );

const SEARCH_DEBOUNCE_MS = 300;

interface MembersToolbarProps {
  query: ListMembersQuery;
  onChange: (patch: Partial<ListMembersQuery>) => void;
  access: Me['access'] | undefined;
}

export function MembersToolbar({ query, onChange, access }: MembersToolbarProps) {
  const t = useTranslations('members.filters');
  const tCommon = useTranslations('common.actions');
  const [search, setSearch] = useState(query.q ?? '');
  const [addressQ, setAddressQ] = useState(query.q);

  // The address changed: the field follows it (a link from the global search, the back button)
  // unless it holds text that has not reached the address yet — that is someone typing, and it
  // also covers this field's own earlier push arriving while they went on.
  if (query.q !== addressQ) {
    setAddressQ(query.q);
    const typing = (search.trim() || undefined) !== addressQ;
    if (!typing) setSearch(query.q ?? '');
  }

  // Push the search to the URL once typing pauses.
  useEffect(() => {
    const next = search.trim() || undefined;
    if (next === query.q) return;
    const timer = setTimeout(() => onChange({ q: next }), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search, query.q, onChange]);

  const clubs = access?.clubs ?? [];
  // Membership types belong to a club, so they are offered once the club is known: chosen, or the only one.
  const typesClubId = query.clubId ?? (clubs.length === 1 ? clubs[0]?.id : undefined);
  const types = useClubTypes(typesClubId);
  const committees = (access?.committees ?? []).filter(
    (committee) => !query.clubId || committee.clubId === query.clubId,
  );
  // Committees of several clubs are listed under their club's name.
  const severalClubs = new Set(committees.map((committee) => committee.clubId)).size > 1;
  const clubName = (clubId: string) => clubs.find((club) => club.id === clubId)?.name;
  const hasFilters = Boolean(
    query.q ||
    query.clubId ||
    query.committeeId?.length ||
    query.status !== 'active' ||
    query.membershipTypeId?.length ||
    query.role?.length ||
    query.registered !== undefined ||
    query.gender?.length ||
    query.from ||
    query.to,
  );

  return (
    <>
      <div className="relative w-full sm:w-72">
        <Search
          className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle"
          aria-hidden
        />
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('search')}
          aria-label={t('search')}
          className="h-11 ps-9 sm:h-9"
        />
      </div>

      {clubs.length > 1 ? (
        <Select
          value={query.clubId ?? ALL}
          onValueChange={(value) =>
            // Committees and membership types belong to a club, so they go with the old one.
            onChange({
              clubId: value === ALL ? undefined : value,
              committeeId: undefined,
              membershipTypeId: undefined,
            })
          }
        >
          <SelectTrigger className={filterClass(Boolean(query.clubId))} aria-label={t('club')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t('allClubs')}</SelectItem>
            {clubs.map((club) => (
              <SelectItem key={club.id} value={club.id}>
                {club.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}

      {committees.length > 1 ? (
        <ChecklistFilter
          label={t('committee')}
          allLabel={t('allCommittees')}
          countLabel={(count) => t('committeesSelected', { count })}
          hint={t('committeeHint')}
          options={committees.map((committee) => ({
            value: committee.id,
            label: committee.name,
            group: severalClubs ? clubName(committee.clubId) : undefined,
          }))}
          selected={query.committeeId}
          onChange={(committeeId) => onChange({ committeeId })}
        />
      ) : null}

      <Select
        value={query.status}
        onValueChange={(value) => onChange({ status: memberStatusSchema.parse(value) })}
      >
        <SelectTrigger className={filterClass(query.status !== 'active')} aria-label={t('status')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="active">{t('statusActive')}</SelectItem>
          <SelectItem value="removed">{t('statusRemoved')}</SelectItem>
          <SelectItem value="all">{t('statusAll')}</SelectItem>
        </SelectContent>
      </Select>

      {(types.data?.items.length ?? 0) > 0 ? (
        <ChecklistFilter
          label={t('membershipType')}
          allLabel={t('allTypes')}
          countLabel={(count) => t('typesSelected', { count })}
          options={(types.data?.items ?? []).map((type) => ({ value: type.id, label: type.name }))}
          selected={query.membershipTypeId}
          onChange={(membershipTypeId) => onChange({ membershipTypeId })}
        />
      ) : null}

      <ChecklistFilter<MemberRoleFilter>
        label={t('role')}
        allLabel={t('allRoles')}
        countLabel={(count) => t('rolesSelected', { count })}
        options={[
          { value: 'CLUB_OFFICER', label: t('roleOfficer') },
          { value: 'COMMITTEE_LEAD', label: t('roleLead') },
          { value: 'MEMBER', label: t('roleMember') },
        ]}
        selected={query.role}
        onChange={(role) => onChange({ role })}
      />

      <Select
        value={query.registered === undefined ? ALL : query.registered ? 'yes' : 'no'}
        onValueChange={(value) =>
          onChange({ registered: value === ALL ? undefined : value === 'yes' })
        }
      >
        <SelectTrigger
          className={filterClass(query.registered !== undefined)}
          aria-label={t('registered')}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t('allRegistered')}</SelectItem>
          <SelectItem value="yes">{t('registeredYes')}</SelectItem>
          <SelectItem value="no">{t('registeredNo')}</SelectItem>
        </SelectContent>
      </Select>

      <ChecklistFilter<MemberGenderFilter>
        label={t('gender')}
        allLabel={t('allGenders')}
        countLabel={(count) => t('gendersSelected', { count })}
        options={[
          { value: 'MALE', label: t('genderMale') },
          { value: 'FEMALE', label: t('genderFemale') },
          { value: 'UNSPECIFIED', label: t('genderUnspecified') },
        ]}
        selected={query.gender}
        onChange={(gender) => onChange({ gender })}
      />

      {hasFilters ? (
        <Button
          variant="ghost"
          className="h-11 sm:h-9"
          onClick={() => {
            setSearch('');
            onChange({
              q: undefined,
              clubId: undefined,
              committeeId: undefined,
              membershipTypeId: undefined,
              role: undefined,
              registered: undefined,
              gender: undefined,
              status: 'active',
              from: undefined,
              to: undefined,
            });
          }}
        >
          <RotateCcw aria-hidden />
          {tCommon('clearFilters')}
        </Button>
      ) : null}
    </>
  );
}
