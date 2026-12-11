import {
  STREAK_MIN_STUDY_MS,
  type SessionDto,
  type StreakDto,
  type TodayDto,
} from '@studysync/shared';
import { Card, formatTotal } from './ui';

/** Running study time not yet included in a fetched total (counted live, display only). */
export function liveExtraMs(
  session: SessionDto | null,
  fetchedServerNow: string,
  now: number,
): number {
  if (!session || session.phase !== 'STUDYING' || !session.currentSegmentStartedAt) return 0;
  const from = Math.max(Date.parse(fetchedServerNow), Date.parse(session.currentSegmentStartedAt));
  return Math.max(0, now - from);
}

/** My study time today (live) against the streak day (D-9), for the timer ring. */
export function todayGoal(
  today: TodayDto | null,
  session: SessionDto | null,
  now: number,
): { doneMs: number; targetMs: number } | null {
  if (!today) return null;
  return {
    doneMs: today.totalMs + liveExtraMs(session, today.serverNow, now),
    targetMs: STREAK_MIN_STUDY_MS,
  };
}

/** TODAY: Solo / Rooms / Total in the user's timezone (F-10, F-33). Breaks never count. */
export function TodayCard({
  today,
  session,
  now,
}: {
  today: TodayDto | null;
  session: SessionDto | null;
  now: number;
}) {
  if (!today) {
    return (
      <Card title="Today" testId="today">
        <p className="text-sm text-slate-500">Loading…</p>
      </Card>
    );
  }
  const extra = liveExtraMs(session, today.serverNow, now);
  const soloMs = today.soloMs + (session?.roomId === null ? extra : 0);
  const roomsMs = today.roomsMs + (session?.roomId ? extra : 0);
  const totalMs = today.totalMs + extra;
  return (
    <Card title={`Today · ${today.localDate}`} testId="today">
      <dl className="grid grid-cols-3 gap-2">
        {(
          [
            ['Solo', soloMs, 'today-solo', 'bg-blue-50', '#2a78d6'],
            ['Rooms', roomsMs, 'today-rooms', 'bg-orange-50', '#eb6834'],
            ['Total', totalMs, 'today-total', 'bg-indigo-50', '#6366f1'],
          ] as const
        ).map(([label, ms, id, tile, swatch]) => (
          <div key={label} className={`min-w-0 rounded-xl p-3 ${tile}`}>
            <dt className="flex items-center gap-1.5 text-xs text-slate-600">
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full"
                style={{ background: swatch }}
              />
              {label}
            </dt>
            <dd
              className="mt-1 font-mono text-lg font-bold text-slate-900 sm:text-xl"
              data-testid={id}
            >
              {formatTotal(ms)}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-slate-500">
        Days follow your timezone ({today.timezone}). {STREAK_MIN_STUDY_MS / 60_000} minutes of
        study keeps your streak.
      </p>
    </Card>
  );
}

/** Streak: consecutive local days with ≥ 5 min (D-9), computed from history (F-36, F-37). */
export function StreakCard({ streak }: { streak: StreakDto | null }) {
  return (
    <Card title="Streak" testId="streak">
      {!streak ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : (
        <div className="flex items-baseline justify-between gap-4">
          <p className="text-3xl font-bold text-slate-900">
            <span data-testid="streak-current">{streak.current}</span>{' '}
            <span className="text-base font-normal text-slate-500">
              day{streak.current === 1 ? '' : 's'} 🔥
            </span>
          </p>
          <p className="text-right text-xs text-slate-500">
            Longest: <span data-testid="streak-longest">{streak.longest}</span>
            <br />
            {streak.todayQualified
              ? 'Today counts ✓'
              : streak.atRisk
                ? `Study ${formatTotal(streak.thresholdMs - streak.todayMs)} more today to keep it`
                : `${formatTotal(streak.thresholdMs - streak.todayMs)} more today to count`}
          </p>
        </div>
      )}
    </Card>
  );
}
