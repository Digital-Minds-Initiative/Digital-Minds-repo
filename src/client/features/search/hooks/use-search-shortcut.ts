import { useEffect } from 'react';

/**
 * Whether the event is Ctrl/⌘ K. With an Arabic layout the same key types «ن», so when the key
 * gives no Latin letter its position on the keyboard decides.
 */
function isSearchShortcut(event: KeyboardEvent): boolean {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return false;
  return /^[a-z]$/i.test(event.key) ? event.key.toLowerCase() === 'k' : event.code === 'KeyK';
}

/** Calls `onShortcut` on Ctrl/⌘ K; it returns false to leave the key to the browser. */
export function useSearchShortcut(onShortcut: () => boolean): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isSearchShortcut(event) && onShortcut()) event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onShortcut]);
}
