import { startPageTransition } from '@/client/lib/page-transition';

/** Next.js calls this as every client-side navigation starts, back and forward included. */
export function onRouterTransitionStart(url: string): void {
  startPageTransition(url);
}
