'use client';

import { useEffect, useSyncExternalStore } from 'react';

import { usePathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';

/*
 * When the page transition screen shows. Next.js says that a navigation started
 * (src/instrumentation-client.ts: links, `router.push`/`replace`, back and forward) and the
 * pathname says that the new page is on screen.
 *
 * The state lives here and not in React on purpose: Next.js announces the start inside the same
 * React transition that then waits for the page, so a `setState` would only show the screen once
 * the page is already there. An external store is applied at once.
 */

/** The shortest time the screen stays up, so a fast page does not make it flicker. Tune it here. */
export const PAGE_TRANSITION_MIN_MS = 200;
/** The fade-out, the same length as `--duration-base` in src/styles/tokens.css. */
export const PAGE_TRANSITION_FADE_MS = 200;
/** A navigation that never arrives gives the page back after this long. */
export const PAGE_TRANSITION_GIVE_UP_MS = 15_000;

export type PageTransitionPhase = 'idle' | 'loading' | 'leaving';

let phase: PageTransitionPhase = 'idle';
/** The page on screen; null while no dashboard page is, so its first load shows nothing. */
let currentPath: string | null = null;
/** The page being waited for; null once it has arrived. */
let target: string | null = null;
/** Pages a later click replaced: one of them arriving late is not the page being waited for. */
let replaced: string[] = [];
let shownAt = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function setPhase(next: PageTransitionPhase): void {
  if (phase === next) return;
  phase = next;
  listeners.forEach((listener) => listener());
}

/** One timer at a time: whatever happens next replaces what was planned before. */
function plan(run: () => void, ms: number): void {
  clearTimeout(timer);
  timer = setTimeout(run, ms);
}

function fadeOut(): void {
  setPhase('leaving');
  plan(() => setPhase('idle'), PAGE_TRANSITION_FADE_MS);
}

/** Stops waiting: the screen completes its shortest time, then fades out. */
function finish(): void {
  if (target === null) return;
  target = null;
  replaced = [];
  const remaining = PAGE_TRANSITION_MIN_MS - (Date.now() - shownAt);
  if (remaining > 0) plan(fadeOut, remaining);
  else fadeOut();
}

/** The pathname without its locale, as `usePathname` gives it; null for another site. */
function pathOf(href: string): string | null {
  const url = new URL(href, window.location.href);
  if (url.origin !== window.location.origin) return null;
  const [, first = '', ...rest] = url.pathname.split('/');
  return (routing.locales as readonly string[]).includes(first)
    ? `/${rest.join('/')}`
    : url.pathname;
}

const isDashboardPath = (path: string) => path === '/dashboard' || path.startsWith('/dashboard/');

/** A navigation started. Only the pathname counts, so filters, search and paging show nothing. */
export function startPageTransition(href: string): void {
  if (currentPath === null) return;
  const path = pathOf(href);
  // The latest navigation wins: going nowhere new also ends the wait for the one before it.
  if (path === null || path === currentPath || !isDashboardPath(path)) {
    finish();
    return;
  }
  if (target !== null && target !== path) replaced.push(target);
  target = path;
  if (phase !== 'loading') shownAt = Date.now();
  setPhase('loading');
  plan(finish, PAGE_TRANSITION_GIVE_UP_MS);
}

/** A page is on screen. Any page but a replaced one ends the wait, so a redirect does too. */
function arrive(path: string): void {
  currentPath = path;
  if (path === target || !replaced.includes(path)) finish();
}

/** The dashboard left the screen: nothing to wait for and nothing to show. */
function reset(): void {
  clearTimeout(timer);
  currentPath = null;
  target = null;
  replaced = [];
  setPhase('idle');
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The screen's phase, for the one place that draws it: the dashboard's content area. */
export function usePageTransition(): PageTransitionPhase {
  const pathname = usePathname();
  useEffect(() => reset, []);
  useEffect(() => arrive(pathname), [pathname]);
  return useSyncExternalStore(
    subscribe,
    () => phase,
    () => 'idle',
  );
}
