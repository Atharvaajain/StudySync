# StudySync — Showcase Refinement: Test Report

|             |                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------- |
| Branch      | `claude/exciting-brahmagupta-2cyxve` (from `main`, `1cfbb06`) — **not merged into `main`**        |
| Date        | 2026-12-10                                                                                        |
| Environment | Claude Code cloud container · Node 22 · PostgreSQL 16 · Chromium (Playwright 1.63.0)              |
| Verdict     | **All automated checks pass** (311 Vitest + 29 E2E). **Demo deployment** (Render + Neon); **not launch-ready** (D-4). |

The product owner asked to refine the project for a public event. The work stays inside the
approved scope (DEVELOPMENT_ROADMAP §11): the remaining Phase 4 items that were still open, demo
data, and visual polish, plus one product change the owner decided on 2026-12-10: **leaving a room
(D-8, amends D-2)**. No schema change.

---

## 1. What changed

| Item | Roadmap / spec | Notes |
|---|---|---|
| Room history page | 4.2 · API_DESIGN #24 · DATABASE_DESIGN §6.13 | `GET /rooms/:roomId/history?from&to` (members only, ≤ 366 days). Per day, per member, by each segment's own timezone snapshot (D-6). Ranges 7 / 30 / 90 days, default 7. Opens in a new tab while you study in that room, so the room screen stays open (liveness, §11.3). |
| Break-end sound | 4.3 | A short chime once per break, only within a minute of the break ending; on/off in Settings (stored in the browser). Like the notification, it never resumes the timer. |
| Daily chart | Phase 3 charts | History's daily list became a stacked Solo / Rooms column chart for 7 / 30 / 90 days, with the streak-day line and a table view. |
| Demo data | DATABASE_DESIGN §11 | `npm run db:seed`: 5 users in 4 timezones, 2 rooms, tasks, 70 days of sessions created through the session service. Refuses production; never overwrites. |
| **Leave a room (D-8)** | New decision, ARCHITECTURE §5 | "Leave" in the dashboard's Rooms list, with a confirmation. Removes only the caller's membership; the room, its tasks and all recorded study stay; rejoin by code. Refused while the caller's session lives in that room (`SESSION_IN_THIS_ROOM`). Other members see the change live (`member_removed`). The room screen's presence-only button is now called "Exit room". Audit G now checks ACTIVE room sessions only, since ended sessions may belong to a former member. |
| Laptop and wide-screen layout | 4.5 (responsive) | Pages use up to 1536 px instead of 672 px. From 1024 px: dashboard in two columns (timer and today / tasks and rooms), room screen with your timer and room tasks beside the members and Today in this room, History with weekly chart and heatmap side by side and sessions in two columns, room history and Settings in a grid, and login / register with the form beside the brand. Phones keep the single column (the 360 px no-scroll E2E still passes). |
| Visual polish | 4.5 | Brand mark and favicon, feature list on login/register, readable session list (day, time range, Solo / room badge), chart label fix. |
| Dashboard and room redesign (owner's choice of design ideas 1 and 2, 2026-12-10) | 4.5 | Display only: no API, schema or rule change. **Sidebar** from 1024 px (Dashboard, History, Settings, your rooms with member count and code, where your session lives, your name and connection); phones keep the top bar. **Dashboard:** greeting in your timezone with a 🔥 streak badge, your timer inside a progress ring (today's study toward the streak day, or the break time left during a break), coloured Solo / Rooms / Total tiles and the last 7 days chart. **Room screen ("study hall"):** a header card (code, copy buttons, room history, member avatars, Exit room) and one seat card per member: initials avatar, a status ring (green studying, amber on break, grey idle, faded offline), the status with the break countdown, and that member's time in the room today; an "Invite a friend" seat copies the invite link; Today in this room shows bars. Others' break rings stay full because only their break end is known (no API change); your own break ring shrinks. Every value is also written as text, and avatar colours never use the status green or amber. |
| **Streak day 5 minutes (D-9)** | New decision, ARCHITECTURE §5 | `STREAK_MIN_STUDY_MS` 25 → 5 min. Computed from history, so past days are re-evaluated; no schema or data change. `thresholdMs` in the stats API becomes `300000`; dashboard, chart and timer-ring texts read the constant. INT-STATS streak and periods tests now use 5-minute boundaries (4:59 no, 5:00 yes, 3 + 2 together yes). |

---

## 2. Results

| Suite | Tests | Result |
|---|---:|---|
| Unit: timer core, shared contract (incl. `member_removed` in the event list), web (incl. **break sound, session label — new**), server | 204 | ✅ |
| PostgreSQL integration (incl. **room history** and **leaving a room: live push, no more room pushes, 404s, refusal in every phase while studying there, solo untouched, rejoin — new**) | 56 | ✅ |
| Realtime (real server + sockets) | 51 | ✅ |
| **Total Vitest** | **311** | ✅ **311 / 311** |
| E2E Playwright: Phases 0–3 + readiness, incl. **room history** and **leaving a room (new)** | 29 | ✅ **29 / 29** |
| Invariant audit (DATABASE_DESIGN §8) on the seeded dev database | 8 queries | ✅ no violations |
| Typecheck · ESLint · Prettier | — | ✅ clean |

The new E2E test: two users study in one room; one takes a 5-minute break. Room history shows
each user's own minutes (the break never counts), the range switch keeps the same totals, and
"Back to the room" returns to the room screen.

The redesign kept every test hook (`data-testid`, status texts, link names), so no test changed for
it; all 29 E2E pass, including 360 px with no horizontal scrolling. Screens were also checked at
1024 and 1440 px (no overflow, no page errors).

One existing E2E selector was made exact (`getByRole('link', { name: 'History', exact: true })`)
because the room screen now also has a "Room history" link. The test checks the same thing as
before.

---

## 3. Screenshots (demo data)

| Screen | File |
|---|---|
| Login | [01-login.png](./screenshots/01-login.png) |
| Dashboard: sidebar, timer ring, today tiles, last 7 days (28-day streak) | [02-dashboard.png](./screenshots/02-dashboard.png) |
| History: daily, weekly, heatmap, sessions | [03-history.png](./screenshots/03-history.png) |
| Room "study hall": seats with live statuses (studying, on break, idle, offline) | [04-room.png](./screenshots/04-room.png) |
| Room history (7 days) | [05-room-history.png](./screenshots/05-room-history.png) |
| Mobile dashboard and room | [06-mobile-dashboard.png](./screenshots/06-mobile-dashboard.png) · [07-mobile-room.png](./screenshots/07-mobile-room.png) |

---

## 4. Still open

- **D-4 (launch blockers):** password reset and account deletion. Not built.
- **Demo deployment only** (2026-12-10): Render free plan + Neon, single service; status and
  smoke results in [DEPLOYMENT.md](../DEPLOYMENT.md). Not for public launch (D-4).
