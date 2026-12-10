import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { addDays, localDateOf, type RoomDto, type RoomHistoryDto } from '@studysync/shared';
import { useAuth } from '../auth/AuthContext';
import { Card, ErrorNote, Loading, formatTotal } from '../components/ui';
import { api, errorMessage } from '../lib/api';
import { serverClock } from '../lib/serverClock';

const RANGES = [7, 30, 90] as const;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function dateLabel(date: string, today: string): string {
  if (date === today) return 'Today';
  if (date === addDays(today, -1)) return 'Yesterday';
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] ?? '';
  return `${weekday}, ${MONTHS[m - 1] ?? ''} ${d}`;
}

/**
 * Room history (F-48, roadmap 4.2): study done in this room, per day and per member. Each
 * member's time counts on their own local date; study time stays individual (never a shared
 * timer), so the page lists people side by side without ranking them over the period.
 */
export function RoomHistoryPage() {
  const { roomId = '' } = useParams();
  const { user } = useAuth();
  const today = localDateOf(serverClock.now(), user?.timezone ?? 'UTC');
  const [range, setRange] = useState<(typeof RANGES)[number]>(7);
  const [room, setRoom] = useState<RoomDto | null>(null);
  const [history, setHistory] = useState<RoomHistoryDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setHistory(null);
    try {
      const [r, h] = await Promise.all([
        api<RoomDto>(`/rooms/${roomId}`),
        api<RoomHistoryDto>(
          `/rooms/${roomId}/history?from=${addDays(today, -(range - 1))}&to=${today}`,
        ),
      ]);
      setRoom(r);
      setHistory(h);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [roomId, range, today]);
  useEffect(() => {
    void load();
  }, [load]);

  const days = [...(history?.days ?? [])].reverse();
  const maxMs = Math.max(1, ...days.flatMap((d) => d.members.map((m) => m.studyMs)));
  const roomTotal = days.reduce((sum, d) => sum + d.members.reduce((s, m) => s + m.studyMs, 0), 0);

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-sm">
            <Link to={`/rooms/${roomId}`} className="text-indigo-700 underline">
              ← Back to the room
            </Link>
          </p>
          <h1 className="text-2xl font-bold text-slate-900" data-testid="room-history-title">
            {room ? `${room.name} · history` : 'Room history'}
          </h1>
        </div>
        <div className="flex gap-1 text-xs" role="group" aria-label="Days shown">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={range === r}
              data-testid={`room-range-${r}`}
              onClick={() => setRange(r)}
              className={`rounded px-2 py-1 ${range === r ? 'bg-indigo-600 text-white' : 'bg-white text-slate-700 shadow-sm'}`}
            >
              {r} days
            </button>
          ))}
        </div>
      </header>

      <ErrorNote message={error} onRetry={() => void load()} />
      {!history && !error && <Loading />}

      {history && (
        <p className="text-sm text-slate-600" data-testid="room-history-summary">
          {days.length === 0
            ? `No study in this room in the last ${range} days.`
            : `${formatTotal(roomTotal)} studied here on ${days.length} day${days.length === 1 ? '' : 's'} in the last ${range} days. Each person's time is their own and counted on their own local day — breaks never count.`}
        </p>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {days.map((day) => {
          const dayTotal = day.members.reduce((s, m) => s + m.studyMs, 0);
          return (
            <Card
              key={day.date}
              title={`${dateLabel(day.date, today)} · ${formatTotal(dayTotal)}`}
              testId="room-history-day"
            >
              <ul className="space-y-1" data-date={day.date}>
                {day.members.map((m) => (
                  <li
                    key={m.user.id}
                    data-testid="room-history-member"
                    data-study-ms={m.studyMs}
                    className="grid grid-cols-[minmax(0,8rem)_1fr_4.5rem] items-center gap-2 text-sm"
                  >
                    <span className="truncate text-slate-800">
                      {m.user.name}
                      {m.user.id === user?.id ? ' (you)' : ''}
                    </span>
                    <span className="h-2.5 rounded bg-slate-100" aria-hidden="true">
                      <span
                        className="block h-2.5 rounded bg-[#eb6834]"
                        style={{ width: `${(m.studyMs / maxMs) * 100}%` }}
                      />
                    </span>
                    <span className="text-right font-mono text-slate-900">
                      {formatTotal(m.studyMs)}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
