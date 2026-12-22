import { useTranslations } from 'next-intl';

import type { PageTransitionPhase } from '@/client/lib/page-transition';
import { cn } from '@/client/lib/utils';
import { PixelMark } from '@/components/ui/pixel-mark';

/**
 * The screen between two dashboard pages: «صبر» above the diamond. It covers its positioned parent
 * — the content area, never the sidebar or the header — while the page loads underneath. The
 * status region is always there, empty when idle, so screen readers announce what appears in it.
 */
export function PageTransition({ phase }: { phase: PageTransitionPhase }) {
  const t = useTranslations('ui.pageTransition');
  return (
    <div role="status">
      {phase === 'idle' ? null : (
        <div
          data-slot="page-transition"
          className={cn(
            'absolute inset-0 z-20 bg-bg motion-safe:animate-fade-in',
            'motion-safe:transition-opacity motion-safe:duration-(--duration-base)',
            phase === 'leaving' && 'pointer-events-none opacity-0',
          )}
        >
          {/* As tall as the visible content area and sticky under the header (3.5rem), so it is
              centred on screen however long the page is. */}
          <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] flex h-[calc(100dvh-3.5rem-env(safe-area-inset-top))] max-h-full flex-col items-center justify-center gap-4">
            <span className="sr-only">{t('loading')}</span>
            <p aria-hidden className="text-xl font-semibold text-fg">
              {t('word')}
            </p>
            <PixelMark glyph="diamond" wave />
          </div>
        </div>
      )}
    </div>
  );
}
