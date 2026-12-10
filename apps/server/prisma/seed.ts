/**
 * Development / demo seed (DATABASE_DESIGN §11). Development only: it refuses
 * NODE_ENV=production, and existing demo users are never overwritten (reset the database first
 * for a fresh demo: `npm run db:reset && npm run db:seed`).
 *
 * Creates five demo users in four timezones, two rooms ("DSA Night Study", code DSA7K2, and
 * "Physics Finals Prep", code PHY5X8), personal and shared room tasks, and about ten weeks of
 * study history recorded THROUGH THE REAL SESSION SERVICE with a fake clock — breaks, room and
 * solo sessions, sessions that cross local midnight — so every rule and constraint applies, and
 * the dashboard, charts, heatmap, streaks and room history look like a real study group.
 * Atharva (the main demo account) has an unbroken streak that includes today.
 *
 *   npm run db:seed      (password for every demo user: studysync-demo)
 */
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { addDays, localDateOf, minutesToMs, type BreakMinutes } from '@studysync/shared';
import { loadEnv } from '../src/config/env';
import { ManualClock } from '../src/lib/clock';
import { createLogger } from '../src/lib/logger';
import { createStudySyncServer } from '../src/server';
import type { PresenceContext } from '../src/modules/sessions/sessionService';

const envFile = new URL('../.env', import.meta.url);
try {
  process.loadEnvFile(envFile);
} catch {
  // no .env: rely on the environment
}
const env = loadEnv();
if (env.NODE_ENV === 'production') throw new Error('The demo seed never runs in production.');

const DEMO_PASSWORD = 'studysync-demo';
const HISTORY_DAYS = 70;
const MIN = 60_000;
const DAY = 86_400_000;

const DSA = { id: '5e1f0d5a-0000-4000-8000-000000000001', name: 'DSA Night Study', code: 'DSA7K2' };
const PHYSICS = {
  id: '5e1f0d5a-0000-4000-8000-000000000002',
  name: 'Physics Finals Prep',
  code: 'PHY5X8',
};

/** Study habits: usual local start time, how often they study, how often in a room. */
const USERS = [
  { name: 'Atharva', tz: 'Asia/Kolkata', start: 19 * 60, odds: 0.85, roomOdds: 0.55 },
  { name: 'Maya', tz: 'America/New_York', start: 7 * 60, odds: 0.8, roomOdds: 0.4 },
  { name: 'Leo', tz: 'Australia/Lord_Howe', start: 14 * 60, odds: 0.7, roomOdds: 0.35 },
  { name: 'Priya', tz: 'Asia/Kolkata', start: 22 * 60 + 30, odds: 0.75, roomOdds: 0.6 },
  { name: 'Sam', tz: 'Europe/London', start: 10 * 60, odds: 0.6, roomOdds: 0.3 },
] as const;
type DemoName = (typeof USERS)[number]['name'];
const emailOf = (name: string) => `${name.toLowerCase()}@demo.studysync.local`;
const PHYSICS_MEMBERS: readonly DemoName[] = ['Atharva', 'Priya', 'Sam'];

const now = Date.now();
const clock = new ManualClock(now - (HISTORY_DAYS + 1) * DAY);
const server = createStudySyncServer({ env, clock, logger: createLogger('warn') });
const { db, sessions } = server;

/** Deterministic randomness, so every reseed tells the same story. */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** The UTC instant of a local wall-clock time (`minutes` after local midnight) in `tz`. */
function localToUtc(date: string, minutes: number, tz: string): number {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  const wall = (ms: number) => {
    const p = Object.fromEntries(fmt.formatToParts(ms).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!);
  };
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const target = Date.UTC(y, m - 1, d) + minutes * MIN;
  let guess = target;
  for (let i = 0; i < 3; i++) guess += target - wall(guess);
  return guess;
}

interface Plan {
  blocks: number[]; // study minutes
  breaks: BreakMinutes[]; // one fewer than blocks
  roomId: string | null;
}
const planMs = (p: Plan) =>
  minutesToMs(p.blocks.reduce((a, b) => a + b, 0)) +
  p.breaks.reduce((a, b) => a + minutesToMs(b) + 30_000, 0);

/** One session through the real service: start, study blocks with breaks, resume, end. */
async function study(userId: string, startAt: number, plan: Plan): Promise<void> {
  clock.set(startAt);
  const presence: PresenceContext = {
    userPresenceRoomId: plan.roomId,
    callerRoomId: plan.roomId,
  };
  const started = await sessions.execute(userId, presence, {
    type: 'START',
    commandId: randomUUID(),
    roomId: plan.roomId,
  });
  const sessionId = started.session!.id;
  for (let i = 0; i < plan.blocks.length; i++) {
    clock.advance(minutesToMs(plan.blocks[i]!));
    const brk = plan.breaks[i];
    if (brk === undefined) break;
    await sessions.execute(userId, presence, {
      type: 'TAKE_BREAK',
      commandId: randomUUID(),
      sessionId,
      durationMinutes: brk,
    });
    clock.advance(minutesToMs(brk) + 30_000); // Resume a little after Break Over (R5)
    await sessions.execute(userId, presence, {
      type: 'RESUME',
      commandId: randomUUID(),
      sessionId,
    });
  }
  await sessions.execute(userId, presence, { type: 'END', commandId: randomUUID(), sessionId });
}

function randomPlan(rand: () => number, roomId: string | null, long: boolean): Plan {
  const count = long ? 3 : 1 + Math.floor(rand() * 3);
  const blocks = Array.from({ length: count }, () => 25 + Math.floor(rand() * 7) * 5);
  const choices: BreakMinutes[] = [5, 10, 10, 15, 5, 30];
  const breaks = blocks.slice(1).map(() => choices[Math.floor(rand() * choices.length)]!);
  return { blocks, breaks, roomId };
}

async function main(): Promise<void> {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, env.BCRYPT_COST);
  const since = new Date(clock.now());
  const ids = new Map<DemoName, string>();
  for (const u of USERS) {
    const email = emailOf(u.name);
    if (await db.user.findUnique({ where: { email } })) {
      console.log(`• ${u.name} already exists — nothing changed (the seed never overwrites data)`);
      console.log('  For a fresh demo: npm run db:reset && npm run db:seed');
      return;
    }
    const user = await db.user.create({
      data: { name: u.name, email, timezone: u.tz, passwordHash, createdAt: since },
    });
    ids.set(u.name, user.id);
  }
  const id = (name: DemoName) => ids.get(name)!;

  // Rooms and permanent memberships (D-2).
  for (const [room, owner, members] of [
    [DSA, 'Atharva', USERS.map((u) => u.name)],
    [PHYSICS, 'Priya', PHYSICS_MEMBERS],
  ] as const) {
    await db.room.create({ data: { ...room, createdById: id(owner), createdAt: since } });
    for (const name of members) {
      await db.roomMember.create({ data: { roomId: room.id, userId: id(name), joinedAt: since } });
    }
  }

  // Shared room tasks (some already done by someone) and personal tasks.
  const task = (data: {
    userId: string;
    roomId?: string;
    title: string;
    due?: number;
    doneBy?: string;
  }) =>
    db.task.create({
      data: {
        id: randomUUID(),
        userId: data.userId,
        roomId: data.roomId ?? null,
        title: data.title,
        dueDate:
          data.due === undefined ? null : new Date(Math.floor(now / DAY) * DAY + data.due * DAY),
        createdAt: new Date(now - 6 * DAY),
        ...(data.doneBy
          ? {
              status: 'DONE',
              completedAt: new Date(now - DAY),
              completedById: data.doneBy,
              version: 2,
            }
          : {}),
      },
    });
  await task({
    userId: id('Maya'),
    roomId: DSA.id,
    title: 'Solve 5 graph problems (BFS / DFS)',
    doneBy: id('Maya'),
  });
  await task({
    userId: id('Atharva'),
    roomId: DSA.id,
    title: 'Share the DP cheat sheet',
    doneBy: id('Atharva'),
  });
  await task({ userId: id('Leo'), roomId: DSA.id, title: 'Revise segment trees', due: 2 });
  await task({
    userId: id('Atharva'),
    roomId: DSA.id,
    title: 'Mock contest — Saturday 8 PM IST',
    due: 4,
  });
  await task({
    userId: id('Priya'),
    roomId: PHYSICS.id,
    title: 'Formula sheet: thermodynamics',
    doneBy: id('Priya'),
  });
  await task({
    userId: id('Sam'),
    roomId: PHYSICS.id,
    title: 'Past paper 2023, questions 1–10',
    due: 3,
  });
  for (const u of USERS) {
    await task({ userId: id(u.name), title: 'Revise graphs', due: 1 });
    await task({ userId: id(u.name), title: 'Dynamic programming set', due: 3 });
    await task({ userId: id(u.name), title: 'Read chapter 4 notes', doneBy: id(u.name) });
  }

  // About ten weeks of history, oldest first per user (one session at a time, R6).
  for (const [index, u] of USERS.entries()) {
    const rand = rng(1000 + index);
    const userId = id(u.name);
    const today = localDateOf(now, u.tz);
    let lastEnd = 0;
    const tryStudy = async (startAt: number, plan: Plan) => {
      if (startAt < lastEnd + 10 * MIN || startAt + planMs(plan) > now - 2 * MIN) return;
      await study(userId, startAt, plan);
      lastEnd = startAt + planMs(plan);
    };
    for (let back = HISTORY_DAYS; back >= 1; back--) {
      const date = addDays(today, -back);
      const weekend = [0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay());
      const streakRun = u.name === 'Atharva' && back <= 18;
      if (!streakRun && rand() > u.odds) continue; // a rest day
      const roomId =
        rand() < u.roomOdds
          ? PHYSICS_MEMBERS.includes(u.name) && rand() < 0.4
            ? PHYSICS.id
            : DSA.id
          : null;
      const startMin = u.start + Math.floor(rand() * 7) * 10 - 30;
      await tryStudy(localToUtc(date, startMin, u.tz), randomPlan(rand, roomId, weekend));
      if (weekend || rand() < 0.25) {
        // A second, shorter session later the same day.
        await tryStudy(
          localToUtc(date, startMin + 5 * 60, u.tz),
          randomPlan(rand, rand() < u.roomOdds ? DSA.id : null, false),
        );
      }
    }
    if (u.name === 'Atharva' || u.name === 'Maya') {
      // Something already done today, finished a few minutes ago.
      const plan: Plan = {
        blocks: [45, 40],
        breaks: [10],
        roomId: u.name === 'Atharva' ? DSA.id : null,
      };
      await tryStudy(now - planMs(plan) - (u.name === 'Atharva' ? 8 : 150) * MIN, plan);
    }
    console.log(`• ${u.name} (${u.tz}) — ${HISTORY_DAYS} days of history recorded`);
  }

  console.log(`\nDemo data ready. Password for every account: ${DEMO_PASSWORD}`);
  for (const u of USERS) console.log(`  ${emailOf(u.name)}`);
  console.log(`Rooms: ${DSA.name} (code ${DSA.code}), ${PHYSICS.name} (code ${PHYSICS.code})`);
}

try {
  await main();
} finally {
  await server.close();
  await db.$disconnect();
}
