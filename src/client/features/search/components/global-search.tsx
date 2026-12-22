'use client';

import { Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useRef, useState, useSyncExternalStore } from 'react';

import { useMe } from '@/client/features/auth';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

import { SearchBox } from './search-box';
import { useSearchShortcut } from '../hooks/use-search-shortcut';

const noSubscription = () => () => {};
const isMac = () => /Mac|iPhone|iPad/.test(navigator.userAgent);

/**
 * Search in the dashboard header: a field where there is room for one, and on a phone an icon that
 * opens the same field in a dialog. Ctrl/⌘ K opens whichever of the two is on screen.
 */
export function GlobalSearch() {
  const t = useTranslations('search');
  const me = useMe();
  const mac = useSyncExternalStore(noSubscription, isMac, () => false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const dialogField = useRef<HTMLInputElement>(null);

  useSearchShortcut(
    useCallback(() => {
      if (dialogOpen) return true;
      const inline = wrapper.current;
      // Behind an open dialog or menu the header is hidden from assistive tech, and so is this.
      if (!inline || inline.closest('[aria-hidden="true"]')) return false;
      if (getComputedStyle(inline).display === 'none') {
        setDialogOpen(true);
      } else {
        field.current?.focus();
        field.current?.select();
      }
      return true;
    }, [dialogOpen]),
  );

  // Signed out, or `/me` failed: the page says so, and there is nothing to search.
  if (me.isError) return null;

  return (
    <>
      <div ref={wrapper} className="hidden max-w-md min-w-0 flex-1 md:block">
        <SearchBox
          layout="inline"
          inputRef={field}
          hint={
            <kbd
              aria-hidden
              dir="ltr"
              className="pointer-events-none me-1 hidden rounded-sm border border-border bg-surface-2 px-1.5 py-0.5 font-sans text-xs text-fg-muted lg:block pointer-coarse:hidden"
            >
              {mac ? t('shortcutMac') : t('shortcut')}
            </kbd>
          }
        />
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogTrigger asChild>
          <Button variant="ghost" size="icon" className="md:hidden" aria-label={t('open')}>
            <Search aria-hidden />
          </Button>
        </DialogTrigger>
        <DialogContent
          hideCloseButton
          aria-describedby={undefined}
          className="top-[calc(0.75rem+env(safe-area-inset-top))] flex max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] translate-y-0 flex-col gap-0 overflow-hidden p-0"
        >
          <DialogTitle className="sr-only">{t('label')}</DialogTitle>
          <SearchBox
            layout="dialog"
            inputRef={dialogField}
            onDone={() => setDialogOpen(false)}
            after={
              <DialogClose asChild>
                <Button variant="ghost">{t('cancel')}</Button>
              </DialogClose>
            }
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
