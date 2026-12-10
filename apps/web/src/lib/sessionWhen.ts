/**
 * "Thu, Dec 10 · 6:00 PM – 7:25 PM" for the session list, in the user's timezone. The year is
 * shown only when the session started in another year than `nowMs`; a running session shows
 * its start time only.
 */
export function sessionWhen(
  startedAt: string,
  endedAt: string | null,
  timeZone: string,
  nowMs: number,
): string {
  const start = new Date(startedAt);
  const year = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric' });
  const otherYear = year.format(start) !== year.format(new Date(nowMs));
  const day = new Intl.DateTimeFormat(undefined, {
    timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(otherYear ? { year: 'numeric' } : {}),
  });
  const time = new Intl.DateTimeFormat(undefined, { timeZone, hour: 'numeric', minute: '2-digit' });
  const range =
    endedAt === null
      ? time.format(start)
      : `${time.format(start)} – ${time.format(new Date(endedAt))}`;
  return `${day.format(start)} · ${range}`;
}
