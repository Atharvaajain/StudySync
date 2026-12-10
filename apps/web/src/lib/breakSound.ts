/**
 * Break-end sound (roadmap 4.3, F-48): a short two-note chime when a break ends, with or
 * without the tab in view. It accompanies the notification and the "Break over" screen; like
 * them, it NEVER resumes the timer (R5).
 *
 * Browsers only let a page start audio after a user gesture, so choosing a break length unlocks
 * the audio context. The chime is synthesized (no audio file), plays at most once per break and
 * only close to the break's end — opening the app long after a break never chimes. The on/off
 * choice is a per-browser preference (Settings).
 */
import type { SessionDto } from '@studysync/shared';

const PREF_KEY = 'studysync.breakSound';
/** Later than this after the break's end, a chime would be confusing: stay silent. */
export const CHIME_WINDOW_MS = 60_000;

let audio: AudioContext | null = null;
const chimed = new Set<string>();

export function breakSoundEnabled(): boolean {
  try {
    return window.localStorage.getItem(PREF_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setBreakSoundEnabled(on: boolean): void {
  try {
    window.localStorage.setItem(PREF_KEY, on ? 'on' : 'off');
  } catch {
    // Storage unavailable (private mode): the default (on) applies.
  }
}

/** Call from a click handler: browsers allow audio only after a user gesture. */
export function unlockBreakSound(): void {
  if (!breakSoundEnabled() || typeof window.AudioContext !== 'function') return;
  try {
    audio ??= new window.AudioContext();
    void audio.resume().catch(() => undefined);
  } catch {
    audio = null;
  }
}

/** Pure decision (unit-tested): chime for this break now? */
export function shouldChimeBreakOver(input: {
  endsAtMs: number;
  nowMs: number;
  enabled: boolean;
  alreadyChimed: boolean;
}): boolean {
  return (
    input.enabled &&
    !input.alreadyChimed &&
    input.nowMs >= input.endsAtMs &&
    input.nowMs - input.endsAtMs <= CHIME_WINDOW_MS
  );
}

/** Plays the chime for this session's break if it is due (idempotent per break). */
export function maybeChimeBreakOver(session: SessionDto | null, nowMs: number): void {
  if (!session?.break || !audio) return;
  const key = `${session.id}:${session.break.endsAt}`;
  const due = shouldChimeBreakOver({
    endsAtMs: Date.parse(session.break.endsAt),
    nowMs,
    enabled: breakSoundEnabled(),
    alreadyChimed: chimed.has(key),
  });
  if (!due) return;
  chimed.add(key);
  playChime(audio);
}

/** Two soft sine notes (E5 → A5), about one second. */
function playChime(ctx: AudioContext): void {
  const start = ctx.currentTime + 0.05;
  [659.25, 880].forEach((frequency, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = start + i * 0.28;
    osc.type = 'sine';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.75);
  });
}
