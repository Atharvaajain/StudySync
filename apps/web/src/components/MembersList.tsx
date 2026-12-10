import type { ReactNode } from 'react';
import {
  breakRemainingMs,
  displayMemberStatus,
  formatCountdown,
  type MemberStatusDto,
  type RoomStatus,
  type SessionDto,
} from '@studysync/shared';
import { Avatar, ProgressRing, cardClass, formatTotal } from './ui';

const STATUS_META: Record<
  RoomStatus,
  { label: string; pill: string; dot: string; ring: string | null }
> = {
  STUDYING: {
    label: 'Studying',
    pill: 'bg-emerald-50 text-emerald-800',
    dot: 'bg-emerald-500',
    ring: '#10b981',
  },
  ON_BREAK: {
    label: 'On Break',
    pill: 'bg-amber-50 text-amber-800',
    dot: 'bg-amber-400',
    ring: '#f59e0b',
  },
  IDLE: {
    label: 'Idle',
    pill: 'bg-slate-100 text-slate-600',
    dot: 'bg-slate-400',
    ring: '#cbd5e1',
  },
  OFFLINE: {
    label: 'Offline',
    pill: 'bg-slate-100 text-slate-500',
    dot: 'bg-slate-600',
    ring: null,
  },
};

interface Props {
  members: MemberStatusDto[];
  myUserId: string;
  /** My own session: my seat's break ring shrinks with my real break length. */
  mySession: SessionDto | null;
  now: number;
  /** Study time here today for a member (display only). */
  todayMs: (userId: string) => number;
  /** An extra seat at the end (the invite card). */
  extraSeat?: ReactNode;
}

/**
 * The study hall: one seat per member, each showing that member's OWN status, rendered from
 * their own data. The ring is a status colour, never a shared timer (R2); others' break rings
 * stay full because only their break end is known, the countdown is written in the pill.
 */
export function MembersList({ members, myUserId, mySession, now, todayMs, extraSeat }: Props) {
  const seats = [
    ...members.filter((m) => m.user.id === myUserId),
    ...members.filter((m) => m.user.id !== myUserId),
  ];
  return (
    <section aria-labelledby="members-heading" className={`@container ${cardClass}`}>
      <h2
        id="members-heading"
        className="text-xs font-semibold uppercase tracking-wide text-slate-500"
      >
        Members · {members.length}
      </h2>
      <ul
        className="mt-3 grid grid-cols-2 gap-3 @xl:grid-cols-3 @4xl:grid-cols-4"
        data-testid="members-list"
      >
        {seats.map((m) => {
          const status = displayMemberStatus(m, now);
          const meta = STATUS_META[status];
          const isMe = m.user.id === myUserId;
          const countdown =
            status === 'ON_BREAK' && m.breakEndsAt
              ? ` ${formatCountdown(breakRemainingMs(m.breakEndsAt, now))}`
              : '';
          const myBreak = isMe && status === 'ON_BREAK' ? mySession?.break : undefined;
          const fraction = myBreak
            ? breakRemainingMs(myBreak.endsAt, now, myBreak.startedAt) /
              (myBreak.durationMinutes * 60_000)
            : meta.ring
              ? 1
              : 0;
          return (
            <li
              key={m.user.id}
              data-testid="member-row"
              data-user-name={m.user.name}
              data-status={status}
              className={`relative flex min-w-0 flex-col items-center gap-1.5 rounded-xl border p-3 text-center sm:p-4 ${
                isMe
                  ? 'border-indigo-300 bg-indigo-50/40 ring-1 ring-indigo-300'
                  : 'border-slate-100'
              } ${status === 'OFFLINE' ? 'bg-slate-50' : ''}`}
            >
              {isMe && (
                <span className="absolute right-2 top-2 rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                  You
                </span>
              )}
              <ProgressRing
                className={`size-[4.5rem] ${status === 'OFFLINE' ? 'opacity-50' : ''}`}
                fraction={fraction}
                color={meta.ring ?? '#e2e8f0'}
                track={status === 'ON_BREAK' ? '#fef3c7' : '#f1f5f9'}
                stroke={6}
              >
                <Avatar id={m.user.id} name={m.user.name} className="size-[3.6rem] text-lg" />
              </ProgressRing>
              <span className="w-full truncate font-semibold text-slate-900">{m.user.name}</span>
              <span
                className={`inline-flex max-w-full flex-wrap items-center justify-center gap-x-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.pill}`}
                data-testid="member-status"
              >
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums">
                  <span aria-hidden="true" className={`size-2 rounded-full ${meta.dot}`} />
                  {meta.label}
                  {countdown}
                </span>
                {m.reconnecting && <span className="font-normal opacity-75">· reconnecting…</span>}
              </span>
              <span className="text-xs text-slate-500">
                {formatTotal(todayMs(m.user.id))} here today
              </span>
            </li>
          );
        })}
        {extraSeat}
      </ul>
    </section>
  );
}
