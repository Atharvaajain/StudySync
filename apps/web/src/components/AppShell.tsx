import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { formatCountdown, formatDuration } from '@studysync/shared';
import { useEffect, useState } from 'react';
import { maybeNotifyBreakOver } from '../lib/breakNotification';
import { maybeChimeBreakOver } from '../lib/breakSound';
import { serverClock } from '../lib/serverClock';
import { useNow } from '../lib/useNow';
import { useAuth } from '../auth/AuthContext';
import { useRealtime } from '../realtime/RealtimeProvider';
import type { MyRoomDto } from '@studysync/shared';
import { api } from '../lib/api';
import { Avatar, BrandMark } from './ui';

const navClass = ({ isActive }: { isActive: boolean }) =>
  `lg:flex lg:items-center lg:gap-3 lg:rounded-lg lg:px-3 lg:py-2 ${
    isActive
      ? 'font-semibold text-indigo-700 lg:bg-indigo-50'
      : 'text-slate-600 hover:text-slate-900 lg:hover:bg-slate-50'
  }`;

/**
 * "Your rooms" in the sidebar (laptops and wider): every room I am a member of, and where my
 * session lives. Read-only links; creating, joining and leaving stay on the dashboard.
 */
function SidebarRooms({ sessionRoomId }: { sessionRoomId: string | null }) {
  const { pathname } = useLocation();
  const { socket } = useRealtime();
  const myId = useAuth().user?.id ?? null;
  const [rooms, setRooms] = useState<MyRoomDto[] | null>(null);
  useEffect(() => {
    let live = true;
    api<{ items: MyRoomDto[] }>('/rooms')
      .then((r) => live && setRooms(r.items))
      .catch(() => undefined); // the dashboard shows room errors; the sidebar just waits
    return () => {
      live = false;
    };
  }, [pathname, sessionRoomId]);
  useEffect(() => {
    if (!socket) return;
    const onRemoved = ({ roomId, userId }: { roomId: string; userId: string }) => {
      if (userId === myId) setRooms((list) => list && list.filter((r) => r.id !== roomId));
    };
    socket.on('member_removed', onRemoved);
    return () => {
      socket.off('member_removed', onRemoved);
    };
  }, [socket, myId]);

  return (
    <div className="mt-6 hidden min-h-0 flex-1 overflow-y-auto lg:block">
      <h2 className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        Your rooms
      </h2>
      {rooms && rooms.length > 0 ? (
        <ul className="mt-2 space-y-0.5">
          {rooms.map((room) => (
            <li key={room.id}>
              <NavLink
                to={`/rooms/${room.id}`}
                className={({ isActive }) =>
                  `block rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-indigo-50 text-indigo-800' : 'text-slate-700 hover:bg-slate-50'}`
                }
              >
                <span className="block truncate font-medium">{room.name}</span>
                <span className="flex items-center gap-1.5 text-xs text-slate-500">
                  {room.id === sessionRoomId ? (
                    <>
                      <span aria-hidden="true" className="size-2 rounded-full bg-emerald-500" />
                      Your session is here
                    </>
                  ) : (
                    <>
                      {room.memberCount} member{room.memberCount === 1 ? '' : 's'} ·{' '}
                      <span className="font-mono">{room.code}</span>
                    </>
                  )}
                </span>
              </NavLink>
            </li>
          ))}
        </ul>
      ) : (
        rooms && <p className="mt-2 px-3 text-xs text-slate-500">No rooms yet.</p>
      )}
      {pathname !== '/' && (
        <Link
          to="/"
          className="mt-2 block rounded-lg px-3 py-2 text-sm font-semibold text-indigo-700 hover:bg-slate-50"
        >
          ＋ Create or join a room
        </Link>
      )}
    </div>
  );
}

/**
 * Header, navigation, connection status, the "session saved" notice (F-40) and the
 * "Back to room — your session saves in m:ss" banner for room sessions (E-09, D-7).
 */
export function AppShell() {
  const { user, logout } = useAuth();
  const { connection, session, lastAutoSaved, dismissAutoSaved } = useRealtime();
  const now = useNow(1_000);

  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  // Break-end notification: checked every second (scheduled from break.endsAt) and on every
  // session push (confirmed by the server's BREAK_OVER). Display only; never resumes (R5).
  useEffect(() => {
    maybeNotifyBreakOver(session, serverClock.now());
    maybeChimeBreakOver(session, serverClock.now());
  }, [session, now]);
  const location = useLocation();
  const roomPath = session?.roomId ? `/rooms/${session.roomId}` : null;
  const showRoomBanner = roomPath !== null && location.pathname !== roomPath;

  return (
    <div className="lg:flex">
      <aside className="border-b border-slate-200 bg-white lg:w-60 lg:shrink-0 lg:border-r lg:border-b-0">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-3 sm:px-6 lg:sticky lg:top-0 lg:h-screen lg:flex-col lg:flex-nowrap lg:items-stretch lg:justify-start lg:px-3 lg:py-5">
          <nav
            className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm lg:flex-col lg:items-stretch lg:gap-1"
            aria-label="Main"
          >
            <span className="flex items-center gap-2 text-lg font-bold text-slate-900 lg:mb-5 lg:px-3">
              <BrandMark className="h-7 w-7" />
              <span className="max-[420px]:sr-only">StudySync</span>
            </span>
            <NavLink to="/" end className={navClass}>
              <NavIcon d="M3 10.5 10 4l7 6.5V17a1 1 0 0 1-1 1h-4v-5H8v5H4a1 1 0 0 1-1-1z" />
              Dashboard
            </NavLink>
            <NavLink to="/history" className={navClass}>
              <NavIcon d="M3 17h14M5 14V9m4 5V5m4 9v-3" />
              History
            </NavLink>
            <NavLink to="/settings" className={navClass}>
              <NavIcon d="M10 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM10 2.5v2m0 11v2m7.5-7.5h-2m-11 0h-2m12.8-5.3-1.4 1.4m-7.8 7.8-1.4 1.4m0-10.6 1.4 1.4m7.8 7.8 1.4 1.4" />
              Settings
            </NavLink>
          </nav>
          <SidebarRooms sessionRoomId={session?.roomId ?? null} />
          <div className="flex items-center gap-3 text-sm lg:mt-4 lg:flex-wrap lg:rounded-xl lg:bg-slate-50 lg:p-3">
            {user && (
              <Avatar id={user.id} name={user.name} className="hidden size-9 text-sm lg:grid" />
            )}
            <span className="min-w-0 lg:flex-1">
              <span
                className="block truncate text-slate-700 lg:font-semibold lg:text-slate-900"
                data-testid="signed-in-as"
              >
                {user?.name}
              </span>
              <span
                data-testid="connection"
                data-connection={connection}
                className={`block text-xs ${connection === 'connected' ? 'text-emerald-700' : 'text-amber-700'}`}
              >
                {connection === 'connected'
                  ? '● Live'
                  : connection === 'failed'
                    ? '● Offline'
                    : '● Reconnecting…'}
              </span>
            </span>
            <button
              type="button"
              data-testid="logout"
              onClick={() => void logout()}
              className="text-slate-600 underline lg:text-xs"
            >
              Log out
            </button>
          </div>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <div className="mx-auto max-w-[96rem] px-3 py-4 sm:px-6 lg:px-8 lg:py-6">
          {(!online || connection === 'failed') && (
            <p
              role="status"
              data-testid="connection-banner"
              className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900"
            >
              {online ? 'Can’t reach StudySync right now. Retrying…' : 'You are offline.'} Your
              timer keeps running on the server; a session saves only after 2 minutes away.
            </p>
          )}
          {lastAutoSaved && (
            <p
              role="status"
              data-testid="auto-saved-notice"
              className="mb-4 flex flex-wrap justify-between gap-2 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
            >
              <span>
                Your session was saved{' '}
                {lastAutoSaved.endReason === 'IDLE_TIMEOUT'
                  ? 'after 30 minutes in Break Over'
                  : 'after you were away for 2 minutes'}{' '}
                — studied {formatDuration(lastAutoSaved.studiedMs)}.
              </span>
              <span className="flex gap-3">
                <Link
                  to={`/sessions/${lastAutoSaved.sessionId}`}
                  onClick={dismissAutoSaved}
                  className="underline"
                >
                  View summary
                </Link>
                <button type="button" onClick={dismissAutoSaved} className="underline">
                  Dismiss
                </button>
              </span>
            </p>
          )}
          {showRoomBanner && (
            <p
              data-testid="back-to-room"
              className="mb-4 rounded-md bg-indigo-50 px-3 py-2 text-sm text-indigo-900"
            >
              <NavLink to={roomPath} className="font-semibold underline">
                Back to {session?.roomName}
              </NavLink>
              {session?.disconnectedAt && session.autoSaveAt ? (
                <>
                  {' '}
                  — your session saves in{' '}
                  <span className="font-mono" data-testid="back-to-room-countdown">
                    {formatCountdown(Math.max(0, Date.parse(session.autoSaveAt) - now))}
                  </span>
                </>
              ) : (
                ' — your session lives in this room.'
              )}
            </p>
          )}
          <main>
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}

/** A small line icon for the sidebar (decorative; the link text names it). */
function NavIcon({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className="hidden size-5 shrink-0 lg:block"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={d} />
    </svg>
  );
}
