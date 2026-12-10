import { useCallback, useEffect, useState } from 'react';
import {
  addDays,
  localDateOf,
  type DailyStatsDto,
  type StreakDto,
  type TodayDto,
} from '@studysync/shared';
import { useAuth } from '../auth/AuthContext';
import { api } from '../lib/api';
import { serverClock } from '../lib/serverClock';
import { useRealtime } from './RealtimeProvider';

const STATS_REFRESH_MS = 60_000;

/**
 * My today and streak (and, on the dashboard, the last 7 days), refetched after every session
 * change and every minute. Reads only: every number comes from the server's history (F-33).
 */
export function useMyStats({ withWeek = false }: { withWeek?: boolean } = {}) {
  const { revision } = useRealtime();
  const timezone = useAuth().user?.timezone ?? 'UTC';
  const [today, setToday] = useState<TodayDto | null>(null);
  const [streak, setStreak] = useState<StreakDto | null>(null);
  const [week, setWeek] = useState<DailyStatsDto | null>(null);
  const load = useCallback(async () => {
    try {
      const day = localDateOf(serverClock.now(), timezone);
      const [t, s, w] = await Promise.all([
        api<TodayDto>('/stats/today'),
        api<StreakDto>('/stats/streak'),
        withWeek
          ? api<DailyStatsDto>(`/stats/daily?from=${addDays(day, -6)}&to=${day}`)
          : Promise.resolve(null),
      ]);
      setToday(t);
      setStreak(s);
      setWeek(w);
    } catch {
      // keep the last values; the next refresh retries
    }
  }, [withWeek, timezone]);
  useEffect(() => {
    void load();
  }, [load, revision]);
  useEffect(() => {
    const id = window.setInterval(() => void load(), STATS_REFRESH_MS);
    return () => window.clearInterval(id);
  }, [load]);
  return { today, streak, week };
}
