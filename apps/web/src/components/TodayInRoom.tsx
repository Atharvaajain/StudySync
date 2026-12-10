import type { TodayInRoomDto } from '@studysync/shared';
import { memberTodayMs } from '../realtime/useTodayInRoom';
import { Card, formatTotal } from './ui';

/** Rooms series colour, the same as the History charts. */
const ROOMS = '#eb6834';

/**
 * Today in this room (F-23, I-09): each member's own local today, in this room, as a bar per
 * member (bars share one scale; the exact time is always written next to them).
 */
export function TodayInRoom({ today, now }: { today: TodayInRoomDto | null; now: number }) {
  const rows = (today?.members ?? []).map((m) => ({
    member: m,
    ms: memberTodayMs(today, m.user.id, now),
  }));
  const max = Math.max(1, ...rows.map((r) => r.ms));
  return (
    <Card title="Today in this room" testId="today-in-room">
      {rows.length === 0 ? (
        <p className="text-sm text-slate-500">Nobody has studied here today yet.</p>
      ) : (
        <ul className="space-y-2.5 text-sm">
          {rows.map(({ member: m, ms }) => (
            <li
              key={m.user.id}
              data-testid="today-member"
              data-user-name={m.user.name}
              className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)_auto] items-center gap-3"
            >
              <span className="truncate font-medium text-slate-900">
                {m.studyingSince && (
                  <span
                    aria-hidden="true"
                    className="mr-1.5 inline-block size-2 rounded-full bg-emerald-500 align-middle"
                  />
                )}
                {m.user.name}
              </span>
              <span className="h-2 rounded-full bg-slate-100" aria-hidden="true">
                <span
                  className="block h-2 rounded-full"
                  style={{ width: `${(ms / max) * 100}%`, background: ROOMS }}
                />
              </span>
              <span className="font-mono text-slate-700">{formatTotal(ms)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-slate-400">Each member’s own day, in their own timezone.</p>
    </Card>
  );
}
