import { useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { canonicalTimeZone } from '@studysync/shared';
import { useAuth } from '../auth/AuthContext';
import { BrandMark, ErrorNote, inputClass, primaryButton } from '../components/ui';
import { errorMessage } from '../lib/api';

/** F-01: the timezone is detected from the browser and editable later in Settings. */
export function detectTimezone(): string {
  try {
    return canonicalTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  } catch {
    return 'UTC';
  }
}

const FEATURES = [
  ['⏱️', 'Your own timer, verified by the server. Breaks never count as study time.'],
  ['👥', 'Rooms show who is studying, on a break or idle, with a shared task list.'],
  ['🔥', 'Daily totals, charts and streaks, counted in your own timezone.'],
] as const;

function AuthLayout({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    // Phones: brand, form, features. Laptops: brand and features on the left, the form on the right.
    <main className="mx-auto grid min-h-screen max-w-sm content-center gap-x-16 px-4 py-12 lg:max-w-5xl lg:grid-cols-2 lg:items-center">
      <div className="lg:col-start-1 lg:row-start-1 lg:self-end">
        <h1 className="flex items-center gap-3 text-3xl font-bold text-slate-900 lg:text-5xl">
          <BrandMark className="h-9 w-9 lg:h-14 lg:w-14" />
          StudySync
        </h1>
        <p className="mt-1 text-slate-600 lg:mt-3 lg:text-xl">
          Study together. Your time is always yours.
        </p>
      </div>
      <section className="mt-8 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-900/5 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:p-8">
        <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
        {children}
      </section>
      <ul
        className="mt-6 space-y-2 text-sm text-slate-600 lg:col-start-1 lg:row-start-2 lg:self-start lg:text-base"
        aria-label="What StudySync does"
      >
        {FEATURES.map(([icon, text]) => (
          <li key={text} className="flex gap-2">
            <span aria-hidden="true">{icon}</span>
            <span>{text}</span>
          </li>
        ))}
      </ul>
    </main>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { search } = useLocation(); // keeps ?next= (e.g. an invite link) across login/register

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Log in">
      <form className="mt-4 space-y-3" onSubmit={(e) => void submit(e)}>
        <ErrorNote message={error} />
        <label className="block text-sm text-slate-700">
          Email
          <input
            className={inputClass}
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="block text-sm text-slate-700">
          Password
          <input
            className={inputClass}
            type="password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <button type="submit" disabled={busy} className={`${primaryButton} w-full`}>
          Log in
        </button>
      </form>
      <p className="mt-4 text-sm text-slate-600">
        New here?{' '}
        <Link to={`/register${search}`} className="text-indigo-700 underline">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [timezone] = useState(detectTimezone);
  const { search } = useLocation();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await register({ name, email, password, timezone });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Create your account">
      <form className="mt-4 space-y-3" onSubmit={(e) => void submit(e)}>
        <ErrorNote message={error} />
        <label className="block text-sm text-slate-700">
          Name
          <input
            className={inputClass}
            name="name"
            autoComplete="name"
            required
            maxLength={50}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="block text-sm text-slate-700">
          Email
          <input
            className={inputClass}
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="block text-sm text-slate-700">
          Password <span className="text-xs text-slate-500">(at least 10 characters)</span>
          <input
            className={inputClass}
            type="password"
            name="password"
            autoComplete="new-password"
            required
            minLength={10}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <p className="text-xs text-slate-500" data-testid="detected-timezone">
          Timezone: {timezone} (change it any time in Settings)
        </p>
        <button type="submit" disabled={busy} className={`${primaryButton} w-full`}>
          Create account
        </button>
      </form>
      <p className="mt-4 text-sm text-slate-600">
        Already have an account?{' '}
        <Link to={`/login${search}`} className="text-indigo-700 underline">
          Log in
        </Link>
      </p>
    </AuthLayout>
  );
}
