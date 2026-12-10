import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { type RoomDto, type SessionSummaryDto } from '@studysync/shared';
import { SessionSummary } from '../components/SessionSummary';
import { StreakCard, TodayCard, todayGoal } from '../components/StatsCards';
import { DailyChart } from '../components/StudyCharts';
import { TaskList } from '../components/TaskList';
import { TimerPanel } from '../components/TimerPanel';
import { RoomsPanel } from '../components/RoomsPanel';
import { Card, ErrorNote, Loading, inputClass } from '../components/ui';
import { useAuth } from '../auth/AuthContext';
import { api, errorMessage } from '../lib/api';
import { useNow } from '../lib/useNow';
import { useMyStats } from '../realtime/useMyStats';
import { useTasks } from '../realtime/useTasks';
import { useTimer } from '../realtime/useTimer';

/** "Good evening, Atharva" and the date, in the user's own timezone (display only). */
function greetingOf(name: string, timezone: string, now: number): { title: string; date: string } {
  const first = name.trim().split(/\s+/)[0] ?? name;
  try {
    const hour = Number(
      new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: timezone })
        .formatToParts(now)
        .find((p) => p.type === 'hour')?.value ?? '12',
    );
    const part =
      hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 17 ? 'afternoon' : 'evening';
    const date = new Intl.DateTimeFormat(undefined, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: timezone,
    }).format(now);
    return { title: `Good ${part}, ${first}`, date };
  } catch {
    return { title: `Welcome back, ${first}`, date: '' };
  }
}

/**
 * "Study with friends" (F-12): create a room mid-study and open it. Entering the room moves the
 * solo session into it (join_room, row 11) — the timer continues, nothing resets.
 */
function StudyWithFriends() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  if (!open) {
    return (
      <button
        type="button"
        data-testid="study-with-friends"
        className="text-indigo-700 underline"
        onClick={() => setOpen(true)}
      >
        Study with friends
      </button>
    );
  }
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        api<RoomDto>('/rooms', { method: 'POST', body: { name } })
          .then((room) => navigate(`/rooms/${room.id}`))
          .catch((err: unknown) => setError(errorMessage(err)));
      }}
    >
      <input
        aria-label="New room name"
        data-testid="friends-room-name"
        className={`${inputClass} w-56`}
        placeholder="Room name"
        maxLength={60}
        required
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <button type="submit" data-testid="friends-create" className="text-indigo-700 underline">
        Create room and move my session
      </button>
      {error && <span className="text-red-700">{error}</span>}
    </form>
  );
}

export function DashboardPage() {
  const now = useNow();
  const timer = useTimer();
  const tasks = useTasks();
  const { user } = useAuth();
  const { today, streak, week } = useMyStats({ withWeek: true });
  const greeting = greetingOf(user?.name ?? '', user?.timezone ?? 'UTC', now);
  const [summary, setSummary] = useState<SessionSummaryDto | null>(null);
  const [startTaskId, setStartTaskId] = useState<string>('');
  const session = timer.session;
  const openTasks = tasks.tasks.filter((t) => t.status === 'TODO');

  const taskSlot =
    session === null ? (
      <label className="flex items-center gap-2 text-sm text-slate-600">
        Working on
        <select
          data-testid="start-task"
          className="rounded-md border border-slate-300 px-2 py-1"
          value={startTaskId}
          onChange={(e) => setStartTaskId(e.target.value)}
        >
          <option value="">No task</option>
          {openTasks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
      </label>
    ) : (
      <label className="flex items-center gap-2 text-sm text-slate-600">
        Working on
        <select
          data-testid="session-task"
          className="rounded-md border border-slate-300 px-2 py-1"
          value={session.task?.id ?? ''}
          disabled={timer.pending}
          onChange={(e) => void timer.setTask(e.target.value || null)}
        >
          <option value="">No task</option>
          {session.task && !openTasks.some((t) => t.id === session.task?.id) && (
            <option value={session.task.id}>{session.task.title}</option>
          )}
          {openTasks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
      </label>
    );

  return (
    <div className="space-y-4">
      <ErrorNote message={timer.error} onDismiss={timer.clearError} />
      {summary && (
        <SessionSummary summary={summary} onDismiss={() => setSummary(null)} linkToDetails />
      )}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold break-words text-slate-900 sm:text-3xl">
            {greeting.title}
          </h1>
          {greeting.date && (
            <p className="text-sm text-slate-500">
              {greeting.date} · your study time is always yours
            </p>
          )}
        </div>
        {streak && streak.current > 0 && (
          <p className="rounded-full bg-orange-50 px-4 py-1.5 text-sm font-semibold text-orange-800 ring-1 ring-orange-100">
            🔥 {streak.current}-day streak
          </p>
        )}
      </header>
      {/* Laptops and wider: timer and today on the left; the week, tasks and rooms on the right. */}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="min-w-0 space-y-4">
          <TimerPanel
            session={session}
            now={now}
            pending={timer.pending}
            onStart={() => {
              setSummary(null);
              void timer.start(null, startTaskId || null).then((s) => {
                if (s) setStartTaskId('');
              });
            }}
            onBreak={(minutes) => void timer.takeBreak(minutes)}
            onResume={() => void timer.resume()}
            onEnd={() => void timer.end().then((s) => s && setSummary(s))}
            taskSlot={taskSlot}
            goal={todayGoal(today, session, now)}
            note={
              session?.roomId ? (
                <span data-testid="room-session-note">
                  This session lives in{' '}
                  <Link to={`/rooms/${session.roomId}`} className="underline">
                    {session.roomName}
                  </Link>
                  . Resume it from the room.
                </span>
              ) : session ? (
                <span className="flex flex-wrap items-center gap-3">
                  <span>Solo session. Your study time is always yours.</span>
                  <StudyWithFriends />
                </span>
              ) : (
                'Your study time is always yours.'
              )
            }
          />
          <div className="@container">
            <div className="grid gap-4 @xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <TodayCard today={today} session={session} now={now} />
              <StreakCard streak={streak} />
            </div>
          </div>
        </div>
        <div className="min-w-0 space-y-4">
          <Card title="Last 7 days" testId="week">
            {week ? <DailyChart data={week} /> : <Loading />}
          </Card>
          <TaskList
            tasks={tasks.tasks}
            error={tasks.error}
            onDismissError={tasks.clearError}
            onAdd={tasks.add}
            onToggle={tasks.toggle}
            onUpdate={tasks.update}
            onDelete={tasks.remove}
          />
          <RoomsPanel />
        </div>
      </div>
    </div>
  );
}
