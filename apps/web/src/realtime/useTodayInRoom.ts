import { useCallback, useEffect, useState } from 'react';
import type { TodayInRoomDto } from '@studysync/shared';
import { api } from '../lib/api';
import { useRealtime } from './RealtimeProvider';

const REFRESH_MS = 60_000;

/**
 * Today in this room (F-23, I-09): each member's own local today, in this room. Refetched every
 * 60 s and whenever a member's status changes; the running part ticks locally from
 * `studyingSince` (display only).
 */
export function useTodayInRoom(roomId: string) {
  const { socket } = useRealtime();
  const [today, setToday] = useState<TodayInRoomDto | null>(null);
  const load = useCallback(async () => {
    try {
      setToday(await api<TodayInRoomDto>(`/rooms/${roomId}/today`));
    } catch {
      // keep the last values; the next refresh retries
    }
  }, [roomId]);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), REFRESH_MS);
    return () => window.clearInterval(id);
  }, [load]);
  useEffect(() => {
    if (!socket) return;
    let pending: number | undefined;
    const onChange = ({ roomId: r }: { roomId: string }) => {
      if (r !== roomId) return;
      window.clearTimeout(pending);
      pending = window.setTimeout(() => void load(), 300);
    };
    socket.on('status_changed', onChange);
    return () => {
      window.clearTimeout(pending);
      socket.off('status_changed', onChange);
    };
  }, [socket, roomId, load]);

  return today;
}

/** A member's study time in this room today, including the running part. */
export function memberTodayMs(today: TodayInRoomDto | null, userId: string, now: number): number {
  const m = today?.members.find((x) => x.user.id === userId);
  if (!today || !m) return 0;
  const live = m.studyingSince
    ? Math.max(0, now - Math.max(Date.parse(today.serverNow), Date.parse(m.studyingSince)))
    : 0;
  return m.todayMs + live;
}
