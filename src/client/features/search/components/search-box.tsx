'use client';

import { Search, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';

import { usePendingPage } from '@/client/lib/pending-page';
import { cn } from '@/client/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { usePathname, useRouter } from '@/i18n/navigation';
import { normalizeForSearch } from '@/shared/lib/arabic';

import { SearchResults } from './search-results';
import { MAX_QUERY_LENGTH, useSearch, type SearchResult } from '../hooks/use-search';

interface SearchBoxProps {
  /** `inline`: results drop below the field. `dialog`: they fill the dialog the field is in. */
  layout: 'inline' | 'dialog';
  inputRef: RefObject<HTMLInputElement | null>;
  /** Shown at the end of the field while it is empty. */
  hint?: ReactNode;
  /** Shown after the field. */
  after?: ReactNode;
  /** A result was opened. */
  onDone?: () => void;
}

/**
 * The search field and its results: a combobox that keeps the focus while the arrow keys move
 * between the options (WAI-ARIA "list autocomplete"). Nothing shows until something is typed.
 */
export function SearchBox({ layout, inputRef, hint, after, onDone }: SearchBoxProps) {
  const t = useTranslations('search');
  const router = useRouter();
  const pathname = usePathname();
  const { markPending } = usePendingPage();
  const listId = useId();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [chosenId, setChosenId] = useState<string | null>(null);

  const state = useSearch(text);
  const results = state.groups.flatMap((group) => group.results);
  // Followed by id, so results that arrive later do not move it; the first one until then.
  const active = results.find((result) => result.id === chosenId) ?? results[0];
  const shown = open && normalizeForSearch(text) !== '';
  const expanded = shown && results.length > 0;
  const optionId = (result: SearchResult) => `${listId}-${result.id}`;

  function change(next: string) {
    setText(next);
    setChosenId(null);
    setOpen(true);
  }

  function openResult({ href }: SearchResult) {
    if (href.startsWith(`${pathname}?`)) {
      // The page is already here and reads its query in the browser: only the address changes.
      window.history.pushState(null, '', href.slice(pathname.length));
      window.scrollTo(0, 0);
    } else {
      markPending(href);
      router.push(href);
    }
    setText('');
    setChosenId(null);
    setOpen(false);
    onDone?.();
  }

  function move(step: 1 | -1) {
    const from = active ? results.indexOf(active) : -1;
    const next = results[(from + step + results.length) % results.length];
    if (!next) return;
    setChosenId(next.id);
    document.getElementById(optionId(next))?.scrollIntoView({ block: 'nearest' });
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!shown) setOpen(true);
      else move(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!expanded || !active) return;
      openResult(active);
    } else if (event.key === 'Escape' && layout === 'inline') {
      // First closes the results, then empties the field. In the dialog, Esc closes the dialog.
      if (shown) setOpen(false);
      else change('');
    }
  }

  const status = !shown
    ? ''
    : state.loading
      ? t('loading')
      : state.retryMembers
        ? ''
        : t('count', { count: results.length });

  return (
    <div
      className={cn('min-w-0', layout === 'dialog' ? 'flex min-h-0 flex-1 flex-col' : 'relative')}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <div className={cn('flex items-center gap-2', layout === 'dialog' && 'p-3')}>
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle"
            aria-hidden
          />
          <Input
            ref={inputRef}
            role="combobox"
            aria-label={t('label')}
            aria-autocomplete="list"
            aria-expanded={expanded}
            aria-controls={expanded ? listId : undefined}
            aria-activedescendant={expanded && active ? optionId(active) : undefined}
            aria-keyshortcuts="Control+K Meta+K"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            maxLength={MAX_QUERY_LENGTH}
            placeholder={t('placeholder')}
            value={text}
            onChange={(event) => change(event.target.value)}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onKeyDown={onKeyDown}
            className={cn('ps-9 pe-10', layout === 'inline' && 'h-9 pointer-coarse:h-11')}
          />
          <div className="absolute inset-y-0 end-1 flex items-center">
            {text === '' ? (
              hint
            ) : (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t('clear')}
                onClick={() => {
                  change('');
                  inputRef.current?.focus();
                }}
              >
                <X aria-hidden />
              </Button>
            )}
          </div>
        </div>
        {after}
      </div>

      <p role="status" className="sr-only">
        {status}
      </p>

      {shown ? (
        <div
          data-slot="search-panel"
          // Clicking between results must not take the focus from the field.
          onMouseDown={(event) => event.preventDefault()}
          className={cn(
            'overflow-y-auto p-1',
            layout === 'inline'
              ? 'absolute inset-x-0 top-full z-10 mt-2 max-h-[min(28rem,calc(100dvh-5rem))] animate-pop-in rounded-lg border border-border bg-overlay text-fg shadow-lg'
              : 'min-h-0 flex-1 border-t border-border',
          )}
        >
          <SearchResults
            state={state}
            query={text}
            listId={listId}
            optionId={optionId}
            activeId={active?.id}
            onActivate={setChosenId}
            onOpen={openResult}
          />
        </div>
      ) : null}
    </div>
  );
}
