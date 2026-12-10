/** Frontend unit tests (TESTING_STRATEGY §5.7): the client's version guard and task order. */
import { describe, expect, it } from 'vitest';
import type { SessionDto, TaskDto } from '@studysync/shared';
import { shouldNotifyBreakOver } from '../src/lib/breakNotification';
import { CHIME_WINDOW_MS, shouldChimeBreakOver } from '../src/lib/breakSound';
import { safeNext } from '../src/lib/safeNext';
import { sessionWhen } from '../src/lib/sessionWhen';
import { acceptSession } from '../src/realtime/sessionGuard';
import { sortTasks } from '../src/realtime/useTasks';

const session = (id: string, version: number): SessionDto => ({
  id,
  phase: 'STUDYING',
  version,
  roomId: null,
  roomName: null,
  task: null,
  startedAt: '2026-11-01T10:00:00.000Z',
  studyMsClosed: 0,
  currentSegmentStartedAt: '2026-11-01T10:00:00.000Z',
  break: null,
  disconnectedAt: null,
  autoSaveAt: null,
});

describe('acceptSession (§12.5 version guard)', () => {
  it('keeps the newest version and drops older pushes of the same session', () => {
    const ended = new Set<string>();
    const v2 = session('a', 2);
    expect(acceptSession(null, v2, ended)).toBe(v2);
    expect(acceptSession(v2, session('a', 1), ended)).toBe(v2);
    const v3 = session('a', 3);
    expect(acceptSession(v2, v3, ended)).toBe(v3);
  });

  it('ignores late pushes about a session that already ended; accepts a new one', () => {
    const ended = new Set<string>();
    expect(acceptSession(session('a', 4), null, ended)).toBeNull();
    expect(acceptSession(null, session('a', 3), ended)).toBeNull();
    const next = session('b', 1);
    expect(acceptSession(null, next, ended)).toBe(next);
  });
});

describe('sortTasks', () => {
  const task = (id: string, status: 'TODO' | 'DONE', dueDate: string | null, createdAt: string) =>
    ({ id, status, dueDate, createdAt }) as TaskDto;

  it('orders TODO first, then by due date (none last), then by creation', () => {
    const sorted = sortTasks([
      task('done', 'DONE', '2026-11-01', '2026-10-01T00:00:00Z'),
      task('none', 'TODO', null, '2026-10-01T00:00:00Z'),
      task('late', 'TODO', '2026-12-01', '2026-10-01T00:00:00Z'),
      task('soon-b', 'TODO', '2026-11-02', '2026-10-03T00:00:00Z'),
      task('soon-a', 'TODO', '2026-11-02', '2026-10-02T00:00:00Z'),
    ]);
    expect(sorted.map((t) => t.id)).toEqual(['soon-a', 'soon-b', 'late', 'none', 'done']);
  });
});

describe('break-end notification (roadmap 4.3)', () => {
  const base = {
    breakKey: 's1:2026-11-01T10:10:00.000Z',
    endsAtMs: Date.parse('2026-11-01T10:10:00.000Z'),
    nowMs: Date.parse('2026-11-01T10:10:00.000Z'),
    permission: 'granted' as const,
    hidden: true,
    alreadyNotified: false,
  };

  it('notifies once, at or after the end of the break, only when the tab is hidden', () => {
    expect(shouldNotifyBreakOver(base)).toBe(true);
    expect(shouldNotifyBreakOver({ ...base, nowMs: base.endsAtMs - 1 })).toBe(false);
    expect(shouldNotifyBreakOver({ ...base, alreadyNotified: true })).toBe(false);
    expect(shouldNotifyBreakOver({ ...base, hidden: false })).toBe(false);
  });

  it('needs permission', () => {
    for (const permission of ['default', 'denied', 'unsupported'] as const) {
      expect(shouldNotifyBreakOver({ ...base, permission })).toBe(false);
    }
  });
});

describe('safeNext (no open redirect after login)', () => {
  it('keeps in-app paths and rejects everything else', () => {
    expect(safeNext('/join/DSA7K2')).toBe('/join/DSA7K2');
    expect(safeNext('/rooms/x?y=1')).toBe('/rooms/x?y=1');
    for (const bad of [
      null,
      '',
      'https://evil.example',
      '//evil.example',
      '/\\evil.example',
      'join/X',
    ]) {
      expect(safeNext(bad)).toBe('/');
    }
  });
});

describe('break-end sound (roadmap 4.3)', () => {
  const base = { endsAtMs: 1_000_000, nowMs: 1_000_000, enabled: true, alreadyChimed: false };
  it('chimes once, at the end of the break, only when enabled and not long after', () => {
    expect(shouldChimeBreakOver(base)).toBe(true);
    expect(shouldChimeBreakOver({ ...base, nowMs: base.endsAtMs - 1 })).toBe(false);
    expect(shouldChimeBreakOver({ ...base, alreadyChimed: true })).toBe(false);
    expect(shouldChimeBreakOver({ ...base, enabled: false })).toBe(false);
    expect(shouldChimeBreakOver({ ...base, nowMs: base.endsAtMs + CHIME_WINDOW_MS })).toBe(true);
    expect(shouldChimeBreakOver({ ...base, nowMs: base.endsAtMs + CHIME_WINDOW_MS + 1 })).toBe(
      false,
    );
  });
});

describe('sessionWhen (session list label)', () => {
  const now = Date.parse('2026-12-10T12:00:00Z');
  it('shows the day and time range in the user timezone', () => {
    const label = sessionWhen('2026-12-09T13:00:00Z', '2026-12-09T14:30:00Z', 'Asia/Kolkata', now);
    expect(label).toMatch(/Dec 9/);
    expect(label).toMatch(/6:30.*–.*8:00/);
    expect(label).not.toMatch(/2026/);
  });
  it('uses the local date, not the UTC date', () => {
    expect(sessionWhen('2026-12-09T20:00:00Z', null, 'Asia/Kolkata', now)).toMatch(/Dec 10/);
  });
  it('adds the year for another year and omits the end while running', () => {
    const label = sessionWhen('2025-12-31T10:00:00Z', null, 'UTC', now);
    expect(label).toMatch(/2025/);
    expect(label).not.toMatch(/–/);
  });
});
