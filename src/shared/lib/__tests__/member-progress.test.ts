import { describe, expect, it } from 'vitest';

import { levelForPoints, nextGoal, streakOf, weekStartOf } from '@/shared/lib/member-progress';

// 2026-12-11 is a Friday (Riyadh); the Saudi week runs Sunday 2026-12-06 to Saturday 2026-12-12.
const friday = new Date('2026-12-11T09:00:00+03:00');

describe('levels', () => {
  it('is level 1 below a hundred points and never below it', () => {
    expect(levelForPoints(0)).toEqual({ number: 1, into: 0, size: 100 });
    expect(levelForPoints(99)).toEqual({ number: 1, into: 99, size: 100 });
    expect(levelForPoints(-40)).toEqual({ number: 1, into: 0, size: 100 });
  });

  it('adds a level for every hundred points', () => {
    expect(levelForPoints(100)).toEqual({ number: 2, into: 0, size: 100 });
    expect(levelForPoints(520)).toEqual({ number: 6, into: 20, size: 100 });
  });
});

describe('weeks and streaks', () => {
  it('starts the week on Sunday', () => {
    expect(weekStartOf('2026-12-11')).toBe('2026-12-06');
    expect(weekStartOf('2026-12-06')).toBe('2026-12-06');
    expect(weekStartOf('2026-12-12')).toBe('2026-12-06');
    expect(weekStartOf('2026-12-13')).toBe('2026-12-13');
  });

  it('counts consecutive weeks with activity, this one included', () => {
    const streak = streakOf(['2026-12-09', '2026-12-02', '2026-11-26'], friday);
    expect(streak).toEqual({ weeks: 3, activeThisWeek: true });
  });

  it('keeps a streak alive through a week that has not had its activity yet', () => {
    expect(streakOf(['2026-12-02', '2026-11-25'], friday)).toEqual({
      weeks: 2,
      activeThisWeek: false,
    });
  });

  it('is broken by a missed whole week', () => {
    expect(streakOf(['2026-11-25'], friday)).toEqual({ weeks: 0, activeThisWeek: false });
    expect(streakOf(['2026-12-09', '2026-11-25'], friday).weeks).toBe(1);
  });

  it('is zero with no activity', () => {
    expect(streakOf([], friday)).toEqual({ weeks: 0, activeThisWeek: false });
  });
});

describe('the next goal', () => {
  it('starts with a first achievement', () => {
    expect(nextGoal(0, 0)).toEqual({ kind: 'first', current: 0, target: 1 });
  });

  it('then each stamp, one per fifty points', () => {
    expect(nextGoal(10, 1)).toEqual({ kind: 'stamp', current: 10, target: 50 });
    expect(nextGoal(120, 3)).toEqual({ kind: 'stamp', current: 120, target: 150 });
  });

  it('then the thousand-point sticker, then nothing', () => {
    expect(nextGoal(320, 9)).toEqual({ kind: 'thousand', current: 320, target: 1000 });
    expect(nextGoal(1000, 20)).toBeNull();
  });
});
