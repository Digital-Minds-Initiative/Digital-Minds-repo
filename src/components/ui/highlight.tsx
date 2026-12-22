import { findMatches } from '@/shared/lib/arabic-match';

/**
 * Text with the letters that match a search query marked, on the original spelling: «احمد» marks
 * «أحمد». Only colours change — padding or a different weight would break the joins between
 * Arabic letters.
 */
export function Highlight({
  text,
  query,
  className,
}: {
  text: string;
  query: string;
  className?: string;
}) {
  const ranges = findMatches(text, query);
  return (
    <span data-slot="highlight" className={className}>
      {ranges.map(({ start, end }, index) => (
        <span key={start}>
          {text.slice(ranges[index - 1]?.end ?? 0, start)}
          <mark className="rounded-[2px] bg-primary-subtle text-primary-subtle-fg">
            {text.slice(start, end)}
          </mark>
        </span>
      ))}
      {text.slice(ranges.at(-1)?.end ?? 0)}
    </span>
  );
}
