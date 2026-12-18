import { useState, type FormEvent } from 'react';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { Logo } from '../components/Logo';
import { Segmented } from '../components/ui';

// Supabase's built-in email only reaches the project team's own addresses, so most sign-ups cannot get their
// confirmation email until the owner adds an email sender. Say what to do instead of a raw server message.
function signUpError(error: { code?: string; message: string }): string {
  if (error.code === 'email_address_not_authorized' || error.code === 'over_email_send_rate_limit' || /confirmation email/i.test(error.message)) {
    return 'This app cannot email new accounts yet. Ask your admin to add you (Supabase: Authentication → Users → Add user).';
  }
  if (error.message === 'Failed to fetch') return 'No internet connection. Create your account once online.';
  return error.message;
}

export default function Login() {
  const { signIn } = useAuth();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    setOk(null);
    setBusy(true);
    try {
      if (mode === 'in') {
        const msg = await signIn(email.trim(), password);
        if (msg) setErr(msg === 'Failed to fetch' ? 'No internet connection. Sign in once online; after that the app works offline.' : msg);
      } else {
        if (!supabase) return;
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: name.trim() || undefined } },
        });
        if (error) setErr(signUpError(error));
        else if (!data.session) setOk('Account created. Check your email to confirm it, then sign in. Your coach sets your role.');
        else setOk('Account created. Your coach or admin sets your role.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <form className="card stack" onSubmit={submit} style={{ gap: 14 }}>
        <div className="logo">
          <Logo size={48} />
          <div>
            <h1 style={{ fontSize: 22 }}>Padel Stats</h1>
            <div className="muted small">by Coach Putra</div>
          </div>
        </div>
        <Segmented
          value={mode}
          options={[
            { id: 'in', label: 'Sign in' },
            { id: 'up', label: 'Create account' },
          ]}
          onChange={(m) => {
            setMode(m);
            setErr(null);
            setOk(null);
          }}
        />
        {mode === 'up' && (
          <label className="field">
            <span>Your name</span>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </label>
        )}
        <label className="field">
          <span>Email</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required inputMode="email" />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
            required
            minLength={mode === 'up' ? 8 : undefined}
          />
        </label>
        {err && <div className="err-msg" role="alert">{err}</div>}
        {ok && <div className="ok-msg" role="status">{ok}</div>}
        <button className="btn primary block" disabled={busy} data-testid="login-submit">
          {busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : 'Create account'}
        </button>
        <p className="small muted" style={{ margin: 0 }}>
          New accounts start as players. An admin makes coaches and links each player account to its player.
        </p>
      </form>
    </div>
  );
}
