import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ROOM_MAX_MEMBERS, displayPhase, uuidSchema } from '@studysync/shared';
import { MembersList } from '../components/MembersList';
import { TaskList } from '../components/TaskList';
import { TodayInRoom } from '../components/TodayInRoom';
import { SessionSummary } from '../components/SessionSummary';
import { TimerPanel } from '../components/TimerPanel';
import { todayGoal } from '../components/StatsCards';
import { Avatar, ErrorNote, Loading, cardClass, ghostButton } from '../components/ui';
import { useAuth } from '../auth/AuthContext';
import { useNow } from '../lib/useNow';
import { useMyStats } from '../realtime/useMyStats';
import { useStudyRoom } from '../realtime/useStudyRoom';
import { memberTodayMs, useTodayInRoom } from '../realtime/useTodayInRoom';
import { useTasks } from '../realtime/useTasks';
import { useTimer } from '../realtime/useTimer';
import type { SessionSummaryDto } from '@studysync/shared';

const PHASE_ANNOUNCEMENT = {
  NO_SESSION: 'Not studying.',
  STUDYING: 'Studying. Your timer is running.',
  ON_BREAK: 'On break.',
  BREAK_OVER: 'Break over. Click Resume when you are ready.',
} as const;

/**
 * The room screen (F-22, ARCHITECTURE §16.3): members with their own statuses, shared room
 * tasks, YOUR timer and Today in this room. There is no room timer (R2).
 */
export function RoomPage() {
  const { roomId = '' } = useParams();
  if (!uuidSchema.safeParse(roomId).success) {
    return <ErrorNote message="This room does not exist." />;
  }
  return <Room key={roomId} roomId={roomId} />;
}

function Room({ roomId }: { roomId: string }) {
  const { user } = useAuth();
  const { state, join, leave, dismissError } = useStudyRoom(roomId);
  const timer = useTimer();
  const tasks = useTasks(roomId);
  const now = useNow();
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (text: string, what: string) => {
    void navigator.clipboard?.writeText(text).then(
      () => setCopied(what),
      () => setCopied(null),
    );
  };
  const copyInvite = () => {
    if (state.room) copy(`${window.location.origin}/join/${state.room.code}`, 'invite link');
  };
  const myStats = useMyStats();
  const roomToday = useTodayInRoom(roomId);
  const [summary, setSummary] = useState<SessionSummaryDto | null>(null);
  const members = useMemo(() => Object.values(state.members), [state.members]);
  const session = timer.session;
  const phase = session ? displayPhase(session, now) : 'NO_SESSION';

  // Announce phase changes (not every tick) for screen readers.
  const [announcement, setAnnouncement] = useState('');
  const lastPhase = useRef(phase);
  useEffect(() => {
    if (lastPhase.current !== phase) {
      lastPhase.current = phase;
      setAnnouncement(PHASE_ANNOUNCEMENT[phase]);
    }
  }, [phase]);

  return (
    <div className="space-y-4">
      <header className={cardClass}>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold break-words text-slate-900" data-testid="room-name">
              {state.room?.name ?? 'Room'}
            </h1>
            <p className="text-sm text-slate-500">
              {members.length > 0 &&
                `${members.length} member${members.length === 1 ? '' : 's'} · `}
              everyone keeps their own timer
            </p>
          </div>
          <span
            className="rounded-lg bg-indigo-50 px-3 py-1.5 font-mono text-lg font-bold tracking-[0.2em] text-indigo-700"
            data-testid="room-code"
            title="Room code"
          >
            {state.room?.code ?? '—'}
          </span>
          {state.room && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={ghostButton}
                onClick={() => copy(state.room!.code, 'code')}
              >
                Copy code
              </button>
              <button type="button" className={ghostButton} onClick={copyInvite}>
                Copy invite link
              </button>
              <Link
                to={`/rooms/${state.room.id}/history`}
                data-testid="room-history-link"
                className={ghostButton}
                // Studying here: open it in a new tab, so this room's screen stays open (R9).
                {...(timer.session?.roomId === state.room.id
                  ? { target: '_blank', rel: 'noopener' }
                  : {})}
              >
                Room history
              </Link>
              {copied && (
                <span role="status" className="text-sm text-emerald-700">
                  Copied {copied}.
                </span>
              )}
            </div>
          )}
          <div className="ml-auto flex items-center gap-4">
            {members.length > 0 && (
              <span className="hidden -space-x-2 sm:flex" aria-hidden="true">
                {members.slice(0, 5).map((m) => (
                  <Avatar
                    key={m.user.id}
                    id={m.user.id}
                    name={m.user.name}
                    className="size-9 text-xs ring-2 ring-white"
                  />
                ))}
                {members.length > 5 && (
                  <span className="grid size-9 place-items-center rounded-full bg-slate-200 text-xs font-bold text-slate-700 ring-2 ring-white">
                    +{members.length - 5}
                  </span>
                )}
              </span>
            )}
            {state.inRoom && (
              <button
                type="button"
                data-testid="leave-room"
                onClick={() => void leave()}
                className={ghostButton}
                title="Close the room screen. You stay a member."
              >
                Exit room
              </button>
            )}
          </div>
        </div>
      </header>

      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>

      <ErrorNote message={state.error} onDismiss={dismissError} />
      <ErrorNote message={timer.error} onDismiss={timer.clearError} />

      {state.removed ? (
        <section className={`${cardClass} text-center`} data-testid="room-removed">
          <p className="text-slate-700">
            You left {state.room?.name ?? 'this room'}. Your study time stays in your history.
            {state.room && (
              <>
                {' '}
                To come back, join again with the code{' '}
                <span className="font-mono font-semibold">{state.room.code}</span>.
              </>
            )}
          </p>
          <Link to="/" className="mt-3 inline-block text-indigo-700 underline">
            Back to the dashboard
          </Link>
        </section>
      ) : !state.inRoom && !state.room && state.error ? (
        <section className={`${cardClass} text-center`} data-testid="room-unavailable">
          <p className="text-slate-700">
            {state.errorCode === 'NOT_FOUND'
              ? 'This room doesn’t exist, or you are not a member. Ask a member for the room code.'
              : state.error}
          </p>
          <Link to="/" className="mt-3 inline-block text-indigo-700 underline">
            Back to the dashboard
          </Link>
        </section>
      ) : !state.inRoom && !state.room ? (
        <div className="flex justify-center p-6">
          <Loading label="Entering the room…" />
        </div>
      ) : !state.inRoom ? (
        <section className={`${cardClass} text-center`} data-testid="left-room">
          <p className="text-slate-700">You are not in this room right now.</p>
          <button
            type="button"
            data-testid="rejoin-room"
            onClick={() => void join()}
            className="mt-3 rounded-md bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700"
          >
            Rejoin room
          </button>
        </section>
      ) : (
        <>
          {summary && (
            <SessionSummary summary={summary} onDismiss={() => setSummary(null)} linkToDetails />
          )}
          {/* Laptops and wider: your timer and the study hall on the left, tasks and today beside. */}
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] 2xl:grid-cols-[minmax(0,1fr)_26rem]">
            <div className="min-w-0 space-y-4">
              <TimerPanel
                session={session}
                now={now}
                pending={timer.pending}
                onStart={() => {
                  setSummary(null);
                  void timer.start(roomId);
                }}
                onBreak={(minutes) => void timer.takeBreak(minutes)}
                onResume={() => void timer.resume()}
                onEnd={() => void timer.end().then((s) => s && setSummary(s))}
                goal={todayGoal(myStats.today, session, now)}
                taskSlot={
                  session?.task ? (
                    <p className="text-sm text-slate-600">
                      Working on <strong>{session.task.title}</strong>
                    </p>
                  ) : undefined
                }
              />
              <MembersList
                members={members}
                myUserId={user?.id ?? ''}
                mySession={session}
                now={now}
                todayMs={(userId) => memberTodayMs(roomToday, userId, now)}
                extraSeat={
                  state.room && members.length < ROOM_MAX_MEMBERS ? (
                    <li className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-indigo-200 bg-indigo-50/40 p-3 text-center">
                      <button
                        type="button"
                        onClick={copyInvite}
                        className="flex flex-col items-center gap-1 rounded-lg p-2 font-semibold text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                      >
                        <span aria-hidden="true" className="text-2xl leading-none">
                          ＋
                        </span>
                        Invite a friend
                      </button>
                      <span className="text-xs text-slate-500">
                        Code <span className="font-mono font-semibold">{state.room.code}</span>
                      </span>
                    </li>
                  ) : undefined
                }
              />
            </div>
            <div className="min-w-0 space-y-4">
              <TaskList
                heading="Room tasks"
                tasks={tasks.tasks}
                error={tasks.error}
                onDismissError={tasks.clearError}
                onAdd={tasks.add}
                onToggle={tasks.toggle}
                onUpdate={tasks.update}
                onDelete={tasks.remove}
                showPeople
                canDelete={(t) => t.createdBy.id === user?.id || state.room?.isCreator === true}
              />
              <TodayInRoom today={roomToday} now={now} />
            </div>
          </div>
          <p className="text-center text-xs text-slate-400">
            Everyone has their own timer. A break or a departure never affects anyone else.
          </p>
        </>
      )}
    </div>
  );
}
