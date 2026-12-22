import { describe, expect, it } from 'vitest';

import { messages } from '../messages';

/** Every message of the app with its key, as `namespace.path.to.key`. */
function flatten(value: unknown, path = ''): Array<[string, string]> {
  if (typeof value === 'string') return [[path, value]];
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, child]) =>
    flatten(child, path ? `${path}.${key}` : key),
  );
}

describe('the Arabic messages', () => {
  const all = flatten(messages.ar);

  it('write every number with Western digits', () => {
    expect(all.filter(([, text]) => /[٠-٩۰-۹]/.test(text))).toEqual([]);
  });

  it('call the archived items toggle the same thing everywhere', () => {
    const toggles = all.filter(([key]) => key.endsWith('.showArchived'));
    expect(toggles.length).toBeGreaterThan(1);
    expect(new Set(toggles.map(([, text]) => text))).toEqual(new Set(['إظهار المؤرشف']));
  });
});
