'use client';

import { RotateCw, SearchX } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { cn } from '@/client/lib/utils';
import { EmptyState } from '@/components/patterns/empty-state';
import { Button } from '@/components/ui/button';
import { Highlight } from '@/components/ui/highlight';
import { PixelIcon } from '@/components/ui/pixel-icon';
import { Skeleton } from '@/components/ui/skeleton';
import { Link } from '@/i18n/navigation';

import type { SearchResult, SearchState } from '../hooks/use-search';

interface SearchResultsProps {
  state: SearchState;
  query: string;
  listId: string;
  optionId: (result: SearchResult) => string;
  activeId: string | undefined;
  onActivate: (id: string) => void;
  /** A result is being opened in this tab. */
  onOpen: (result: SearchResult) => void;
}

/** The results under the search field: a listbox whose options are real links, and its states. */
export function SearchResults({
  state,
  query,
  listId,
  optionId,
  activeId,
  onActivate,
  onOpen,
}: SearchResultsProps) {
  const t = useTranslations('search');
  const { groups, loading, retryMembers, needsMoreLetters } = state;

  return (
    <>
      {groups.length > 0 ? (
        <div role="listbox" id={listId} aria-label={t('label')}>
          {groups.map(({ key, results }) => (
            <div key={key} role="group" aria-labelledby={`${listId}-${key}`} className="pb-1">
              <div
                id={`${listId}-${key}`}
                role="presentation"
                className="px-3 pt-2 pb-1 text-xs font-medium text-fg-muted"
              >
                {t(`groups.${key}`)}
              </div>
              {results.map((result) => (
                <Link
                  key={result.id}
                  id={optionId(result)}
                  href={result.href}
                  prefetch={false}
                  role="option"
                  aria-selected={result.id === activeId}
                  // The field keeps the focus; the arrow keys move between options.
                  tabIndex={-1}
                  onPointerMove={() => onActivate(result.id)}
                  // Not called for a click that opens a new tab, which leaves the search as it is.
                  onNavigate={(event) => {
                    event.preventDefault();
                    onOpen(result);
                  }}
                  className={cn(
                    'flex min-h-10 scroll-my-9 items-center gap-3 rounded-md px-3 py-2 text-sm text-fg outline-none pointer-coarse:min-h-11',
                    result.id === activeId && 'bg-surface-3',
                  )}
                >
                  <PixelIcon name={result.icon} className="size-4 text-fg-muted" />
                  <Highlight text={result.label} query={query} className="min-w-0 truncate" />
                  {result.detail ? (
                    <span className="ms-auto max-w-[45%] shrink-0 truncate text-xs text-fg-muted">
                      {result.detail}
                    </span>
                  ) : null}
                </Link>
              ))}
            </div>
          ))}
        </div>
      ) : null}

      {loading ? (
        <div data-slot="search-loading" className="grid gap-2 px-3 py-2">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-5 w-1/2" />
        </div>
      ) : null}

      {retryMembers ? (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
          <p role="alert" className="text-danger">
            {t('membersFailed')}
          </p>
          <Button variant="outline" size="sm" onClick={retryMembers}>
            <RotateCw aria-hidden />
            {t('retry')}
          </Button>
        </div>
      ) : null}

      {groups.length === 0 && !loading && !retryMembers ? (
        <EmptyState
          variant="plain"
          icon={SearchX}
          title={<span className="break-words">{t('empty.title', { query: query.trim() })}</span>}
          description={needsMoreLetters ? t('empty.short') : t('empty.body')}
        />
      ) : null}
    </>
  );
}
