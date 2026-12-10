/** Small shared UI pieces (kept deliberately minimal). */
import { Component, useId, type ErrorInfo, type ReactNode } from 'react';

export const buttonClass =
  'rounded-md px-4 py-2 font-semibold disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2';
export const primaryButton = `${buttonClass} bg-indigo-600 text-white hover:bg-indigo-700 focus:ring-indigo-300`;
export const inputClass =
  'w-full min-w-0 rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200';

/** The StudySync mark (a stopwatch); the same drawing is public/favicon.svg. Decorative. */
export function BrandMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="#4f46e5" />
      <circle cx="16" cy="17.5" r="8.5" fill="none" stroke="#fff" strokeWidth="2.5" />
      <path
        d="M16 13v4.5l3 2"
        fill="none"
        stroke="#fff"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M13.5 6.5h5" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** The card surface every panel shares. */
export const cardClass = 'rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-900/5';

/** A secondary, outlined button (room header actions). */
export const ghostButton =
  'rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-200';

/**
 * A circular progress ring (decorative: every value it shows is also written as text).
 * `fraction` 0…1 fills clockwise from the top; `colorTo` draws it as a gradient.
 */
export function ProgressRing({
  fraction,
  color,
  colorTo,
  track = '#e2e8f0',
  stroke = 7,
  className,
  children,
}: {
  fraction: number;
  color: string;
  colorTo?: string;
  track?: string;
  stroke?: number;
  className: string;
  children?: ReactNode;
}) {
  const gradientId = `ring${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const r = 50 - stroke / 2;
  const length = 2 * Math.PI * r;
  const f = Math.min(1, Math.max(0, fraction));
  return (
    <div className={`relative shrink-0 ${className}`}>
      <svg
        viewBox="0 0 100 100"
        className="absolute inset-0 h-full w-full -rotate-90"
        aria-hidden="true"
        focusable="false"
      >
        {colorTo && (
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor={color} />
              <stop offset="1" stopColor={colorTo} />
            </linearGradient>
          </defs>
        )}
        <circle cx="50" cy="50" r={r} fill="none" stroke={track} strokeWidth={stroke} />
        {f > 0 && (
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke={colorTo ? `url(#${gradientId})` : color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={length}
            strokeDashoffset={length * (1 - f)}
            style={{ transition: 'stroke-dashoffset 0.6s ease' }}
          />
        )}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

/**
 * Identity colours for avatars. Green and amber are left out on purpose: they mean
 * "studying" and "on break" and must never be mistaken for a person's colour.
 */
const AVATAR_COLORS = [
  '#4f46e5', // indigo
  '#db2777', // pink
  '#0369a1', // sky
  '#7e22ce', // purple
  '#b91c1c', // red
  '#155e75', // cyan
  '#57534e', // stone
  '#475569', // slate
] as const;

export function avatarColor(id: string): string {
  // FNV-1a, then a final mix, so similar ids still spread over the palette.
  let hash = 0x811c9dc5;
  for (const ch of id) hash = Math.imul(hash ^ ch.charCodeAt(0), 0x01000193);
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0x2c1b3c6d);
  hash ^= hash >>> 12;
  return AVATAR_COLORS[(hash >>> 0) % AVATAR_COLORS.length] ?? AVATAR_COLORS[0];
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = Array.from(parts[0] ?? '')[0] ?? '?';
  const second = parts.length > 1 ? (Array.from(parts[parts.length - 1] ?? '')[0] ?? '') : '';
  return (first + second).toUpperCase();
}

/** A round avatar with the person's initials (decorative; the name is always shown as text). */
export function Avatar({ id, name, className }: { id: string; name: string; className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full font-bold text-white ${className}`}
      style={{ background: avatarColor(id) }}
    >
      {initials(name)}
    </span>
  );
}

export function Card({
  title,
  children,
  testId,
  action,
}: {
  title: string;
  children: ReactNode;
  testId?: string;
  action?: ReactNode;
}) {
  return (
    <section className={cardClass} data-testid={testId}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h2>
        {action}
      </div>
      <div className="mt-2">{children}</div>
    </section>
  );
}

export function ErrorNote({
  message,
  onDismiss,
  onRetry,
}: {
  message: string | null;
  onDismiss?: () => void;
  onRetry?: () => void;
}) {
  if (!message) return null;
  return (
    <p
      role="alert"
      data-testid="error"
      className="flex flex-wrap justify-between gap-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800"
    >
      <span>{message}</span>
      <span className="flex gap-3">
        {onRetry && (
          <button type="button" onClick={onRetry} className="underline">
            Try again
          </button>
        )}
        {onDismiss && (
          <button type="button" onClick={onDismiss} className="underline">
            Dismiss
          </button>
        )}
      </span>
    </p>
  );
}

/** A consistent, accessible loading indicator. */
export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <p
      role="status"
      aria-busy="true"
      data-testid="loading"
      className="flex items-center gap-2 text-sm text-slate-500"
    >
      <span
        aria-hidden="true"
        className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-indigo-600"
      />
      {label}
    </p>
  );
}

/** Last line of defense for unexpected render errors: a readable message and a reload. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('StudySync UI error', error, info.componentStack);
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="mx-auto max-w-md space-y-3 p-8 text-center">
        <h1 className="text-xl font-bold text-slate-900">Something went wrong</h1>
        <p className="text-sm text-slate-600">
          Your study timer is safe — it runs on the server. Reload the page to continue.
        </p>
        <button type="button" className={primaryButton} onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    );
  }
}

/** "1h 25m" for totals (minutes resolution). */
export function formatTotal(ms: number): string {
  const minutes = Math.floor(Math.max(0, ms) / 60_000);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
