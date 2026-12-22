import { describe, expect, it } from 'vitest';

import { DASHBOARD_SECTIONS } from '../dashboard-sections';
import { iconCells } from '../dm-engine';

describe('the sidebar icons', () => {
  it('gives every section its own icon', () => {
    const icons = DASHBOARD_SECTIONS.map((section) => section.icon);
    expect(new Set(icons).size).toBe(icons.length);
  });

  it('gives insights a bar chart and the sticker studio a sticker', () => {
    const iconOf = (key: string) => DASHBOARD_SECTIONS.find((section) => section.key === key)?.icon;
    expect(iconOf('insights')).toBe('chart');
    expect(iconOf('stickers')).toBe('sticker');
  });

  it.each(['chart', 'sticker'] as const)('draws %s inside the 8×8 grid', (name) => {
    const cells = iconCells(name, 6);
    expect(cells.length).toBeGreaterThan(0);
    for (const cell of cells) {
      expect(cell.x + cell.s).toBeLessThanOrEqual(48);
      expect(cell.y + cell.s).toBeLessThanOrEqual(48);
    }
  });

  it('leaves the bottom corner of the sticker empty, where it peels', () => {
    const corner = iconCells('sticker', 6).filter((cell) => cell.x > 36 && cell.y > 36);
    expect(corner).toEqual([]);
  });
});
