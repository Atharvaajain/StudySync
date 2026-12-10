import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import type { MyRoomDto, RoomDto } from '@studysync/shared';
import { useAuth } from '../auth/AuthContext';
import { api, errorMessage } from '../lib/api';
import { useRealtime } from '../realtime/RealtimeProvider';
import { Card, ErrorNote, Loading, inputClass, primaryButton } from './ui';

/**
 * My Rooms (F-19), Create Room (F-11), Join Room by code (F-14) and Leave a room for good (D-8)
 * on the dashboard. Leaving keeps the room for everyone else and all recorded study time.
 */
export function RoomsPanel() {
  const navigate = useNavigate();
  const [rooms, setRooms] = useState<MyRoomDto[] | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const { socket } = useRealtime();
  const myId = useAuth().user?.id ?? null;

  const load = useCallback(async () => {
    try {
      setRooms((await api<{ items: MyRoomDto[] }>('/rooms')).items);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  // Left on another tab or device: drop it here too.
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

  const leave = async (roomId: string) => {
    setLeaving(true);
    try {
      await api<void>(`/rooms/${roomId}/membership`, { method: 'DELETE' });
      setRooms((list) => list && list.filter((r) => r.id !== roomId));
      setConfirming(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLeaving(false);
    }
  };

  const create = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const room = await api<RoomDto>('/rooms', { method: 'POST', body: { name } });
      navigate(`/rooms/${room.id}`);
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const join = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const room = await api<RoomDto>('/rooms/join', { method: 'POST', body: { code } });
      navigate(`/rooms/${room.id}`);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Card title="Rooms" testId="rooms">
      <ErrorNote message={error} onDismiss={() => setError(null)} />
      {rooms === null && !error ? (
        <Loading label="Loading your rooms…" />
      ) : rooms && rooms.length > 0 ? (
        <ul className="divide-y divide-slate-100" data-testid="my-rooms">
          {rooms.map((room) => (
            <li
              key={room.id}
              data-testid="my-room"
              data-room-name={room.name}
              className="py-2 text-sm"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="font-medium text-slate-900">{room.name}</span>
                  <span className="ml-2 font-mono text-xs text-slate-500">{room.code}</span>
                  <span className="ml-2 text-xs text-slate-400">
                    {room.memberCount} member{room.memberCount === 1 ? '' : 's'}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-3">
                  <Link
                    to={`/rooms/${room.id}`}
                    className="font-semibold text-indigo-700 underline"
                  >
                    Open
                  </Link>
                  <button
                    type="button"
                    data-testid="leave-room-forever"
                    onClick={() => setConfirming(room.id)}
                    className="text-slate-500 underline hover:text-red-700"
                  >
                    Leave
                  </button>
                </span>
              </div>
              {confirming === room.id && (
                <div
                  role="alertdialog"
                  aria-label={`Leave ${room.name}?`}
                  data-testid="leave-room-confirm"
                  className="mt-2 rounded-md border border-red-200 bg-red-50 p-3 text-slate-700"
                >
                  <p>
                    Leave <strong>{room.name}</strong>? It disappears from your rooms and you stop
                    seeing its members and tasks. Your study time stays in your history, and you can
                    join again with the code{' '}
                    <span className="font-mono font-semibold">{room.code}</span>.
                  </p>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      data-testid="leave-room-confirm-yes"
                      disabled={leaving}
                      onClick={() => void leave(room.id)}
                      className="rounded-md bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      Leave room
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirming(null)}
                      className="rounded-md px-3 py-1.5 text-slate-700 underline"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-500">
          No rooms yet. Rooms show who is studying — everyone keeps their own timer.
        </p>
      )}
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <form onSubmit={(e) => void create(e)} className="flex gap-2" aria-label="Create a room">
          <input
            aria-label="Room name"
            data-testid="room-name-input"
            className={inputClass}
            placeholder="New room name"
            maxLength={60}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button type="submit" data-testid="create-room" className={primaryButton}>
            Create
          </button>
        </form>
        <form onSubmit={(e) => void join(e)} className="flex gap-2" aria-label="Join a room">
          <input
            aria-label="Room code"
            data-testid="room-code-input"
            className={`${inputClass} font-mono uppercase`}
            placeholder="Code (e.g. DSA7K2)"
            maxLength={6}
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <button type="submit" data-testid="join-room" className={primaryButton}>
            Join
          </button>
        </form>
      </div>
    </Card>
  );
}
