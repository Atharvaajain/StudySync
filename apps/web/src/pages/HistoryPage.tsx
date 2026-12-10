import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import {
  addDays,
  localDateOf,
  periodStart,
  type DailyStatsDto,
  type HeatmapDto,
  type PeriodStatsDto,
  type SessionHistoryItem,
  type SessionHistoryPage,
} from '@studysync/shared';
import { useAuth } from '../auth/AuthContext';
import { DailyChart, Heatmap, PeriodChart } from '../components/StudyCharts';
import { Card, ErrorNote, Loading, formatTotal } from '../components/ui';
import { api, errorMessage } from '../lib/api';
import { serverClock } from '../lib/serverClock';
import { sessionWhen } from '../lib/sessionWhen';

const RANGES = [7, 30, 90] as const;
const PERIODS = 12;
const HEATMAP_DAYS = 90;

/** Loads a stats endpoint; `null` while loading, with an error and a retry. */
function useStat<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!path) return;
    setError(null);
    try {
      setData(await api<T>(path));
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [path]);
  useEffect(() => {
    setData(null);
    void load();
  }, [load]);
  return { data, error, retry: load };
}

/**
 * F-41 + roadmap 3.2 / 3.3 / 4.1: daily totals (7 / 30 / 90 days), weekly / monthly charts and the activity heatmap
 * (all in your timezone; break time never counts), and the session list → summaries.
 */
export function HistoryPage() {
  const { user } = useAuth();
  const timezone = user?.timezone ?? 'UTC';
  const today = localDateOf(serverClock.now(), timezone);
  const [granularity, setGranularity] = useState<'week' | 'month'>('week');
  const [range, setRange] = useState<(typeof RANGES)[number]>(30);

  const daily = useStat<DailyStatsDto>(
    `/stats/daily?from=${addDays(today, -(range - 1))}&to=${today}`,
  );
  const periodFrom =
    granularity === 'week'
      ? addDays(periodStart(today, 'week'), -7 * (PERIODS - 1))
      : (() => {
          const [y, m] = today.split('-').map(Number) as [number, number];
          const back = new Date(Date.UTC(y, m - 1 - (PERIODS - 1), 1));
          return back.toISOString().slice(0, 10);
        })();
  const periods = useStat<PeriodStatsDto>(
    `/stats/periods?granularity=${granularity}&from=${periodFrom}&to=${today}`,
  );
  const heatmap = useStat<HeatmapDto>(
    `/stats/heatmap?from=${addDays(today, -(HEATMAP_DAYS - 1))}&to=${today}`,
  );

  const [items, setItems] = useState<SessionHistoryItem[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const loadPage = useCallback(async (after: string | null) => {
    setListError(null);
    try {
      const page = await api<SessionHistoryPage>(
        `/sessions?limit=20${after ? `&cursor=${encodeURIComponent(after)}` : ''}`,
      );
      setItems((current) => (after && current ? [...current, ...page.items] : page.items));
      setCursor(page.nextCursor);
    } catch (e) {
      setListError(errorMessage(e));
    }
  }, []);
  useEffect(() => {
    void loadPage(null);
  }, [loadPage]);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">History</h1>

      <Card
        title={`Daily · last ${range} days · ${daily.data?.timezone ?? timezone}`}
        testId="daily-totals"
        action={
          <div className="flex gap-1 text-xs" role="group" aria-label="Days shown">
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={range === r}
                data-testid={`range-${r}`}
                onClick={() => setRange(r)}
                className={`rounded px-2 py-1 ${range === r ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'}`}
              >
                {r} days
              </button>
            ))}
          </div>
        }
      >
        <ErrorNote message={daily.error} onRetry={() => void daily.retry()} />
        {daily.data ? <DailyChart data={daily.data} /> : !daily.error && <Loading />}
      </Card>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card
          title={
            granularity === 'week'
              ? `Weekly · last ${PERIODS} weeks`
              : `Monthly · last ${PERIODS} months`
          }
          testId="period-chart"
          action={
            <div className="flex gap-1 text-xs" role="group" aria-label="Chart period">
              {(['week', 'month'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={granularity === g}
                  data-testid={`granularity-${g}`}
                  onClick={() => setGranularity(g)}
                  className={`rounded px-2 py-1 ${granularity === g ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'}`}
                >
                  {g === 'week' ? 'Weekly' : 'Monthly'}
                </button>
              ))}
            </div>
          }
        >
          <ErrorNote message={periods.error} onRetry={() => void periods.retry()} />
          {periods.data ? <PeriodChart data={periods.data} /> : !periods.error && <Loading />}
        </Card>

        <Card title={`When you study · last ${HEATMAP_DAYS} days`} testId="heatmap-card">
          <ErrorNote message={heatmap.error} onRetry={() => void heatmap.retry()} />
          {heatmap.data ? <Heatmap data={heatmap.data} /> : !heatmap.error && <Loading />}
        </Card>
      </div>

      <Card title="Sessions" testId="session-list">
        <ErrorNote message={listError} onRetry={() => void loadPage(cursor)} />
        {items === null ? (
          !listError && <Loading />
        ) : items.length === 0 ? (
          <p className="text-sm text-slate-500">
            No sessions yet. Start studying on the dashboard.
          </p>
        ) : (
          <ul className="grid lg:grid-cols-2 lg:gap-x-10">
            {items.map((s) => (
              <li key={s.id} data-testid="session-row" className="border-b border-slate-100">
                <Link
                  to={`/sessions/${s.id}`}
                  className="-mx-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded px-2 py-2 text-sm hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
                >
                  <span className="text-slate-800">
                    {sessionWhen(s.startedAt, s.endedAt, timezone, serverClock.now())}
                    {s.endedAt === null && (
                      <span className="ml-2 text-xs font-medium text-emerald-700">in progress</span>
                    )}
                  </span>
                  <span className="flex items-center gap-2">
                    <span
                      className={`rounded px-1.5 py-0.5 text-xs ${
                        s.roomName === null
                          ? 'bg-blue-50 text-blue-800'
                          : 'bg-orange-50 text-orange-800'
                      }`}
                    >
                      {s.roomName ?? 'Solo'}
                    </span>
                    <span className="w-16 text-right font-mono text-slate-700">
                      {formatTotal(s.studiedMs)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {cursor && (
          <button
            type="button"
            className="mt-2 text-sm text-indigo-700 underline"
            onClick={() => void loadPage(cursor)}
          >
            Load more
          </button>
        )}
      </Card>
    </div>
  );
}
