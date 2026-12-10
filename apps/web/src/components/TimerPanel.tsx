import { useState, type ReactNode } from 'react';
import {
  breakRemainingMs,
  canResume,
  displayPhase,
  elapsedStudyMs,
  formatCountdown,
  formatDuration,
  type BreakMinutes,
  type SessionDto,
} from '@studysync/shared';
import { requestBreakNotifications } from '../lib/breakNotification';
import { unlockBreakSound } from '../lib/breakSound';
import { BreakPicker } from './BreakPicker';
import { ProgressRing, cardClass } from './ui';

interface Props {
  session: SessionDto | null;
  now: number;
  pending: boolean;
  onStart: () => void;
  onBreak: (minutes: BreakMinutes) => void;
  onResume: () => void;
  onEnd: () => void;
  /** Task line: picker before Start, "working on" during the session (F-29). */
  taskSlot?: ReactNode;
  /** Extra note under the controls (e.g. where the session lives). */
  note?: ReactNode;
  /** My study time today vs the 25-minute streak day (F-36): the ring shows it. */
  goal?: { doneMs: number; targetMs: number } | null;
}

const button =
  'rounded-xl px-5 py-2.5 font-semibold disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2';

const PHASE_PILL = {
  NO_SESSION: { label: 'Not studying', pill: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
  STUDYING: { label: 'Studying', pill: 'bg-emerald-50 text-emerald-800', dot: 'bg-emerald-500' },
  ON_BREAK: { label: 'On Break', pill: 'bg-amber-50 text-amber-800', dot: 'bg-amber-400' },
  BREAK_OVER: { label: 'Break over', pill: 'bg-slate-100 text-slate-700', dot: 'bg-slate-500' },
} as const;

/**
 * YOUR timer only. Every value is rendered from server timestamps (F-32):
 * elapsed = closed segments + (now − current segment start); countdown = break end − now.
 * Nothing here ever resumes the timer by itself (R5).
 */
export function TimerPanel({
  session,
  now,
  pending,
  onStart,
  onBreak,
  onResume,
  onEnd,
  taskSlot,
  note,
  goal,
}: Props) {
  const [picking, setPicking] = useState(false);
  const phase = session ? displayPhase(session, now) : null;
  const elapsed = session ? elapsedStudyMs(session, now) : 0;
  const pill = PHASE_PILL[phase ?? 'NO_SESSION'];

  // The ring: during a break, the break left; otherwise today's progress to a streak day.
  const breakLeft =
    phase === 'ON_BREAK' && session?.break
      ? breakRemainingMs(session.break.endsAt, now, session.break.startedAt)
      : null;
  const ring =
    breakLeft !== null && session?.break
      ? {
          fraction: breakLeft / (session.break.durationMinutes * 60_000),
          color: '#fbbf24',
          colorTo: '#f97316',
          caption: `${formatCountdown(breakLeft)} of break left`,
        }
      : goal
        ? {
            fraction: goal.doneMs / goal.targetMs,
            color: phase === 'STUDYING' ? '#6366f1' : '#a5b4fc',
            colorTo: phase === 'STUDYING' ? '#a855f7' : '#c4b5fd',
            caption:
              goal.doneMs >= goal.targetMs
                ? '✓ Today counts'
                : `${Math.ceil((goal.targetMs - goal.doneMs) / 60_000)} min more to count today`,
          }
        : { fraction: 0, color: '#6366f1', colorTo: undefined, caption: '' };

  return (
    <section
      aria-labelledby="timer-heading"
      className={`@container ${cardClass} bg-gradient-to-br from-white via-white to-indigo-50`}
    >
      <div className="grid items-center gap-x-8 gap-y-5 @lg:grid-cols-[auto_minmax(0,1fr)]">
        <ProgressRing
          className="mx-auto size-56 @2xl:size-64"
          fraction={ring.fraction}
          color={ring.color}
          {...(ring.colorTo ? { colorTo: ring.colorTo } : {})}
          track={phase === 'ON_BREAK' ? '#fef3c7' : '#eef2ff'}
        >
          <div className="space-y-1.5 px-6">
            <p
              data-testid="timer-phase"
              data-phase={phase ?? 'NO_SESSION'}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${pill.pill}`}
            >
              <span aria-hidden="true" className={`size-2 rounded-full ${pill.dot}`} />
              {pill.label}
            </p>
            <p
              data-testid="elapsed"
              className={`font-mono text-4xl font-bold tabular-nums @2xl:text-5xl ${phase === 'STUDYING' ? 'text-slate-900' : 'text-slate-400'}`}
            >
              {formatDuration(elapsed)}
            </p>
            {ring.caption && <p className="text-xs text-slate-500">{ring.caption}</p>}
          </div>
        </ProgressRing>
        <div className="min-w-0">
          <h2
            id="timer-heading"
            className="text-xs font-semibold uppercase tracking-wide text-slate-500"
          >
            Your timer
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Study time this session — breaks never count.
          </p>
          {taskSlot && <div className="mt-3">{taskSlot}</div>}

          {phase === 'ON_BREAK' && session?.break && (
            <div className="mt-4 rounded-xl bg-amber-50 p-3">
              <p className="text-sm text-amber-900">
                Break ({session.break.durationMinutes} min) ends in{' '}
                <span
                  data-testid="break-countdown"
                  className="font-mono text-lg font-bold tabular-nums"
                >
                  {formatCountdown(
                    breakRemainingMs(session.break.endsAt, now, session.break.startedAt),
                  )}
                </span>
              </p>
              <p className="mt-1 text-xs text-amber-800" data-testid="break-hint">
                Keep StudySync open during your break — closing it saves your session after 2
                minutes. Resume becomes available when the countdown ends.
              </p>
            </div>
          )}

          {phase === 'BREAK_OVER' && (
            <p
              data-testid="break-over-banner"
              className="mt-4 rounded-xl bg-slate-100 p-3 text-sm text-slate-800"
            >
              Break over — your timer is paused until you click <strong>Resume</strong>.
              {session?.autoSaveAt && (
                <span className="block text-xs text-slate-600" data-testid="idle-countdown">
                  Auto-saving in{' '}
                  {formatCountdown(Math.max(0, Date.parse(session.autoSaveAt) - now))} unless you
                  resume.
                </span>
              )}
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            {session === null && (
              <button
                type="button"
                data-testid="start-study"
                disabled={pending}
                onClick={onStart}
                className={`${button} bg-emerald-700 text-white hover:bg-emerald-800 focus:ring-emerald-300`}
              >
                Start Study
              </button>
            )}

            {phase === 'STUDYING' && !picking && (
              <button
                type="button"
                data-testid="take-break"
                disabled={pending}
                onClick={() => setPicking(true)}
                className={`${button} bg-orange-700 text-white hover:bg-orange-800 focus:ring-orange-300`}
              >
                Take Break
              </button>
            )}

            {(phase === 'ON_BREAK' || phase === 'BREAK_OVER') && (
              <button
                type="button"
                data-testid="resume-study"
                disabled={pending || !session || !canResume(session, now)}
                onClick={onResume}
                className={`${button} bg-indigo-600 text-white hover:bg-indigo-700 focus:ring-indigo-300`}
              >
                Resume
              </button>
            )}

            {session !== null && (
              <button
                type="button"
                data-testid="end-study"
                disabled={pending}
                onClick={() => {
                  setPicking(false);
                  onEnd();
                }}
                className={`${button} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 focus:ring-slate-300`}
              >
                End Study
              </button>
            )}
          </div>

          {note && <div className="mt-3 text-xs text-slate-500">{note}</div>}

          {phase === 'STUDYING' && picking && (
            <BreakPicker
              disabled={pending}
              onCancel={() => setPicking(false)}
              onPick={(minutes) => {
                setPicking(false);
                requestBreakNotifications(); // user gesture: the only moment a prompt is allowed
                unlockBreakSound(); // ...and the only moment audio may be unlocked
                onBreak(minutes);
              }}
            />
          )}
        </div>
      </div>
    </section>
  );
}
